"use client";

import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { ArrowRight } from "lucide-react";
import {
  formatDayLabel,
  relativeDays,
  summarizeMap,
  type MapStepSummary,
  type MapSummary,
  type MapSummaryInput,
} from "@/lib/map-summary";

/** Element id of the plan section the bento / next-step bar link to. */
export const PLAN_ANCHOR_ID = "pub-plan";
/** Fired by MapViewer when the buyer toggles a step (detail: the plan). */
export const MAP_CHANGE_EVENT = "sr:map_change";

/** Smooth-scroll to the plan (instant under reduced motion) and focus it. */
export function scrollToPlan(e: MouseEvent<HTMLAnchorElement>) {
  const el = document.getElementById(PLAN_ANCHOR_ID);
  e.preventDefault();
  // No plan on screen (the editor keeps it in its own panel): stay put
  // rather than writing a dead #hash, which the tab deep-link reads.
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const heading = el.querySelector<HTMLElement>("[data-plan-focus]");
  heading?.focus({ preventScroll: true });
}

/**
 * Live plan summary: starts from the server-rendered plan (deterministic
 * `nowIso`, so hydration matches) and re-derives when MapViewer reports a
 * buyer toggle, so the tiles never contradict the plan below them.
 */
export function useLiveMapSummary(initialMap: MapSummaryInput | null, nowIso: string): MapSummary | null {
  const [live, setLive] = useState<{ map: MapSummaryInput; at: string } | null>(null);
  useEffect(() => setLive(null), [initialMap]);
  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<MapSummaryInput>).detail;
      if (detail && Array.isArray(detail.items)) setLive({ map: detail, at: new Date().toISOString() });
    };
    window.addEventListener(MAP_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(MAP_CHANGE_EVENT, onChange);
  }, []);
  return useMemo(
    () => summarizeMap(live?.map ?? initialMap, new Date(live?.at ?? nowIso)),
    [live, initialMap, nowIso]
  );
}

function ownerLabel(step: MapStepSummary): string {
  return step.ownerName ?? (step.ownerType === "buyer" ? "Your team" : "Our team");
}

/** "due Dec 10, in 5 days" / "was due Dec 1" / "no due date". */
export function dueLine(step: MapStepSummary, todayKey: string): string {
  if (!step.dueKey || step.daysUntilDue === null) return "no due date";
  const day = formatDayLabel(step.dueKey, todayKey);
  if (step.overdue) return `was due ${day}`;
  return `due ${day}, ${relativeDays(step.daysUntilDue)}`;
}

interface PubBentoProps {
  /** Serialized plan (MutualActionPlanData or any compatible shape). */
  map: MapSummaryInput | null;
  /** Server "now" (ISO) so server and client derive the same tiles. */
  nowIso: string;
}

/**
 * "Deal at a glance" bento that overlaps the bottom of the hero band:
 * next step (highlighted), plan progress (+ overdue count) and the target
 * date. Derived from the Mutual Action Plan; renders nothing without one.
 */
export function PubBento({ map, nowIso }: PubBentoProps) {
  const summary = useLiveMapSummary(map, nowIso);
  if (!summary) return null;
  const todayKey = nowIso.slice(0, 10);
  const { next, target } = summary;

  return (
    <section className="pub-bento" aria-label="Deal at a glance" data-target={target ? "" : undefined}>
      <div className="pub-tile pub-tile-hl" data-kind="next">
        <span className="pub-tile-k">
          {next ? (
            <>
              Next step
              <span className="pub-tile-side">{next.ownerType === "buyer" ? "Buyer" : "Seller"}</span>
            </>
          ) : (
            "Mutual plan"
          )}
        </span>
        <span className="pub-tile-v pub-tile-title">{next ? next.title : "Every step is done"}</span>
        <span className="pub-tile-sub">
          {next ? (
            <>
              {ownerLabel(next)}, <span className={next.overdue ? "pub-tile-late" : undefined}>{dueLine(next, todayKey)}</span>
            </>
          ) : (
            "Both teams finished the plan."
          )}
        </span>
        <span className="pub-steps-mini" aria-hidden="true" data-dense={summary.total > 12 ? "" : undefined}>
          {summary.steps.map((s) => (
            <i key={s.index} data-state={s.state} />
          ))}
        </span>
        <span className="pub-tile-foot">
          <span className="pub-num">{next ? `Step ${next.index + 1} of ${summary.total}` : `${summary.total} of ${summary.total} done`}</span>
          <a className="pub-btn pub-tile-btn" href={`#${PLAN_ANCHOR_ID}`} onClick={scrollToPlan}>
            {next ? "See the plan" : "Review the plan"}
            <ArrowRight aria-hidden="true" />
          </a>
        </span>
      </div>

      <div className="pub-tile" data-kind="progress">
        <span className="pub-tile-k">Plan progress</span>
        <span className="pub-tile-figrow">
          <span className="pub-tile-fig pub-num">{summary.percent}%</span>
          <svg className="pub-ring" viewBox="0 0 36 36" aria-hidden="true">
            <circle className="pub-ring-bg" cx="18" cy="18" r="14" fill="none" strokeWidth="5" />
            <circle
              className="pub-ring-fg"
              cx="18"
              cy="18"
              r="14"
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              pathLength={100}
              transform="rotate(-90 18 18)"
              style={{ strokeDasharray: `${summary.percent} 100` }}
            />
          </svg>
        </span>
        <span className="pub-tile-s">
          <span>
            {summary.done} of {summary.total} steps done
          </span>
          {summary.overdueCount > 0 && (
            <span className="pub-chip" data-tone="bad">
              {summary.overdueCount} overdue
            </span>
          )}
        </span>
      </div>

      {target && (
        <div className="pub-tile" data-kind="target">
          <span className="pub-tile-k">{target.source === "close" ? "Target close" : "Final milestone"}</span>
          <span className="pub-tile-v pub-num">{formatDayLabel(target.dateKey, todayKey, true)}</span>
          <span className="pub-tile-s">
            <span>{relativeDays(target.daysAway).replace(/^./, (c) => c.toUpperCase())}</span>
          </span>
        </div>
      )}
    </section>
  );
}
