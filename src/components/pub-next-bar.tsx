"use client";

import type { MapSummaryInput } from "@/lib/map-summary";
import { PLAN_ANCHOR_ID, dueLine, scrollToPlan, useLiveMapSummary } from "@/components/pub-bento";

/**
 * Phone-only (≤ 768px, see globals.css) sticky bar with the plan's next
 * step and a jump to the plan. Buyer-facing routes only — never the editor.
 * A spacer after the footer reserves its height so it never covers content.
 */
export function PubNextBar({ map, nowIso }: { map: MapSummaryInput | null; nowIso: string }) {
  const summary = useLiveMapSummary(map, nowIso);
  const next = summary?.next;
  if (!next) return null;
  const who = next.ownerName ?? (next.ownerType === "buyer" ? "Your team" : "Our team");
  return (
    <>
      <div className="pub-nextbar-spacer" aria-hidden="true" />
      <div className="pub-nextbar" role="region" aria-label="Next step">
        <div className="pub-nextbar-text">
          <b>{next.title}</b>
          <span>
            Up next · {who}, <span className={next.overdue ? "pub-tile-late" : undefined}>{dueLine(next, nowIso.slice(0, 10))}</span>
          </span>
        </div>
        <a className="pub-btn pub-btn-primary" href={`#${PLAN_ANCHOR_ID}`} onClick={scrollToPlan}>
          View plan
        </a>
      </div>
    </>
  );
}
