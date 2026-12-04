"use client"

import Image from "next/image"
import { useId, useState } from "react"
import { HERO_COPIES } from "@/data/marketing/landing"

type CopyId = (typeof HERO_COPIES)[number]["id"]

/**
 * The hero's two sheets: copy 1 (what the buyer opens) over copy 2 (the
 * seller's canary copy, printed in carbon blue). The tabs on the left, or a
 * click on the sheet peeking out behind, bring the other copy to the front.
 * WAI-ARIA tabs; both panels stay in the DOM, the back one is aria-hidden.
 */
export default function CopySheets() {
  const [front, setFront] = useState<CopyId>("buyer")
  const base = useId()

  return (
    <div className="mk-sheets">
      <div className="mk-copy-tabs" role="tablist" aria-label="Which copy">
        {HERO_COPIES.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            id={`${base}-tab-${c.id}`}
            aria-controls={`${base}-panel-${c.id}`}
            aria-selected={front === c.id}
            tabIndex={front === c.id ? 0 : -1}
            data-copy={c.id}
            className="mk-copy-tab"
            onClick={() => setFront(c.id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault()
                const next = front === "buyer" ? "seller" : "buyer"
                setFront(next)
                document.getElementById(`${base}-tab-${next}`)?.focus()
              }
            }}
          >
            <span className="swatch" aria-hidden />
            <strong>{c.label}</strong>
            <span className="who">{c.who}</span>
          </button>
        ))}
      </div>

      <div className="mk-stack">
        {HERO_COPIES.map((c, i) => {
          const isFront = front === c.id
          return (
            <div
              key={c.id}
              id={`${base}-panel-${c.id}`}
              role="tabpanel"
              aria-labelledby={`${base}-tab-${c.id}`}
              aria-hidden={!isFront}
              className={`mk-sheet${c.id === "seller" ? " canary" : ""}`}
              data-front={isFront ? "true" : "false"}
              onClick={() => !isFront && setFront(c.id)}
            >
              <div className="mk-sheet-head">
                <span><strong>{c.label}</strong> · {c.who}</span>
                <span>{c.caption}</span>
              </div>
              <div className="mk-perf" aria-hidden />
              <div className="mk-sheet-body">
                {c.id === "seller" ? (
                  <div className="mk-carbon">
                    <Image src={c.src} width={c.width} height={c.height} alt={c.alt} sizes="(max-width: 900px) 100vw, 1000px" />
                  </div>
                ) : (
                  <Image src={c.src} width={c.width} height={c.height} alt={c.alt} sizes="(max-width: 900px) 100vw, 1000px" priority={i === 0} />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
