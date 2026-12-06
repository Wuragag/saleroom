"use client"

import { useId, useState } from "react"
import { BarChart3, Eye } from "lucide-react"
import ArtImage from "./ArtImage"
import { WindowBar } from "./shared"
import { HERO_VIEWS } from "@/data/marketing/landing"

type ViewId = (typeof HERO_VIEWS)[number]["id"]

const ICONS = { buyer: Eye, seller: BarChart3 } as const

/**
 * The hero's product window: one frame, two views of the same deal page.
 * "What your buyer opens" is the published page; "What you see" is its
 * analytics. WAI-ARIA tabs; both panels stay in the DOM so the switch is a
 * cross-fade; the hidden one is aria-hidden and holds nothing focusable.
 */
export default function HeroStage() {
  const [front, setFront] = useState<ViewId>("buyer")
  const base = useId()
  const current = HERO_VIEWS.find((v) => v.id === front) ?? HERO_VIEWS[0]

  return (
    <div className="mk-stage">
      <div className="mk-switch" role="tablist" aria-label="Which side of the page">
        {HERO_VIEWS.map((v) => {
          const Icon = ICONS[v.id]
          return (
            <button
              key={v.id}
              type="button"
              role="tab"
              id={`${base}-tab-${v.id}`}
              aria-controls={`${base}-panel-${v.id}`}
              aria-selected={front === v.id}
              tabIndex={front === v.id ? 0 : -1}
              onClick={() => setFront(v.id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault()
                  const next = front === "buyer" ? "seller" : "buyer"
                  setFront(next)
                  document.getElementById(`${base}-tab-${next}`)?.focus()
                }
              }}
            >
              <Icon aria-hidden />
              {v.tab}
            </button>
          )
        })}
      </div>

      <div className="mk-window">
        <WindowBar title={current.bar} secure={current.id === "buyer"} />
        <div className="mk-window-view">
          {HERO_VIEWS.map((v, i) => {
            const isFront = front === v.id
            return (
              <div
                key={v.id}
                id={`${base}-panel-${v.id}`}
                role="tabpanel"
                aria-labelledby={`${base}-tab-${v.id}`}
                aria-hidden={!isFront}
                data-front={isFront ? "true" : "false"}
              >
                <ArtImage image={v.image} alt={v.alt} sizes="(max-width: 900px) 100vw, 1120px" priority={i === 0} />
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
