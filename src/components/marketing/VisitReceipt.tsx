"use client"

import { useEffect, useState } from "react"
import { computeSessionScore, getIntentLabel, MIN_SCORED_TAB_SECONDS } from "@/lib/engagement-score"
import { createVisibleTimeTracker } from "@/lib/visible-time"

interface PartTime {
  id: string
  name: string
  pricing: boolean
  seconds: number
}

function fmt(s: number): string {
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`
}

/**
 * "Your copy of this visit": the landing page read the way Dealbeam reads a
 * deal page. Each `[data-part]` section is a tab; time accrues only while
 * this browser tab is visible, to whichever part crosses the middle of the
 * viewport; a part counts after MIN_SCORED_TAB_SECONDS; the score and label
 * come from the product's own pure functions (src/lib/engagement-score.ts).
 *
 * Nothing is stored or sent: there is no request, cookie or storage here.
 */
export default function VisitReceipt() {
  const [parts, setParts] = useState<PartTime[]>([])
  const [total, setTotal] = useState(0)

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-part]"))
    const times = new Map<string, PartTime>(
      sections.map((el) => [el.id, { id: el.id, name: el.dataset.part ?? el.id, pricing: el.dataset.pricing === "true", seconds: 0 }]),
    )
    const tracker = createVisibleTimeTracker({ initiallyVisible: document.visibilityState === "visible" })
    const onVis = () => tracker.setVisible(document.visibilityState === "visible")
    document.addEventListener("visibilitychange", onVis)

    const tick = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      const mid = window.innerHeight / 2
      const current = sections.find((el) => {
        const r = el.getBoundingClientRect()
        return r.top <= mid && r.bottom >= mid
      })
      if (current) {
        const t = times.get(current.id)
        if (t) t.seconds += 1
      }
      setParts(Array.from(times.values()).map((t) => ({ ...t })))
      setTotal(tracker.getSeconds())
    }, 1000)

    return () => {
      window.clearInterval(tick)
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [])

  const read = parts.filter((p) => p.seconds >= MIN_SCORED_TAB_SECONDS)
  const pricingRead = read.some((p) => p.pricing)
  const score = computeSessionScore({
    uniqueTabsViewed: read.length,
    pricingTabViewed: pricingRead,
    ctaClicked: false,
    fileDownloaded: false,
    isReturn: false,
    durationSeconds: total,
  })
  const label = getIntentLabel(score, false, pricingRead)

  return (
    <aside className="mk-receipt" aria-labelledby="receipt-title">
      <h3 id="receipt-title">Your copy of this visit</h3>
      <p className="sub">This page, read the way Dealbeam reads a deal page.</p>
      <dl aria-live="off">
        {parts.length === 0 ? (
          <div><dt>Visible time</dt><dd>counting…</dd></div>
        ) : (
          parts.map((p) => (
            <div key={p.id}>
              <dt>{p.name}</dt>
              <dd className="mk-tnum">{p.seconds >= MIN_SCORED_TAB_SECONDS ? fmt(p.seconds) : "–"}</dd>
            </div>
          ))
        )}
        <div className="total"><dt>Visible time</dt><dd className="mk-tnum">{fmt(total)}</dd></div>
        <div><dt>Score</dt><dd className="mk-tnum">{score} / 100</dd></div>
        <div><dt>Intent</dt><dd>{label}</dd></div>
      </dl>
      {read.length >= 3 && <span className="mk-stamp" aria-hidden>Read</span>}
      <p className="note">
        Worked out in this browser with the product&apos;s own scoring code. Nothing here is stored or sent.
        {!pricingRead && " Reading Part 5 counts as reading pricing."}
      </p>
    </aside>
  )
}
