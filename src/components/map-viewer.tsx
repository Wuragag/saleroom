"use client";

import { useState, useCallback, useEffect, useRef, type CSSProperties } from "react";
import { Check } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  formatDayLabel,
  relativeDays,
  summarizeMap,
  todayOnTrack,
  type MapStepSummary,
} from "@/lib/map-summary";
import { MAP_CHANGE_EVENT, PLAN_ANCHOR_ID } from "@/components/pub-bento";
import type { MutualActionPlanData, MapItemData } from "@/types";

interface MapViewerProps {
  slug: string;
  /** @deprecated Colours come from the --pub-* theme vars; kept for callers. */
  accentColor?: string;
  isDark: boolean;
  /**
   * Server-fetched map (preview uses this — the public /p/[slug]/map
   * endpoint only serves published pages). When provided, the client fetch is
   * skipped entirely.
   */
  initialMap?: MutualActionPlanData | null;
  /** Render toggles as local-only (no server writes) — used by the preview. */
  readOnly?: boolean;
  /** Server render time (ISO). The same instant the bento / next-step bar
   *  use, so all three agree and hydration matches near midnight. */
  nowIso?: string;
}

/**
 * Buyer-facing Mutual Action Plan, drawn as a dated track (one segment per
 * step, a "today" marker) over the step list. States — done / current (the
 * first open step) / upcoming, plus overdue and due-soon — come from
 * summarizeMap (lib/map-summary.ts), the same derivation as the bento and
 * the phone next-step bar. Buyers can toggle their own steps; every change
 * is broadcast (MAP_CHANGE_EVENT) so the bento updates with it.
 */
export function MapViewer({ slug, isDark, initialMap, readOnly = false, nowIso }: MapViewerProps) {
  const hasInitial = initialMap !== undefined;
  const [map, setMap] = useState<MutualActionPlanData | null>(initialMap ?? null);
  const [loading, setLoading] = useState(!hasInitial);
  const [justToggled, setJustToggled] = useState<string | null>(null);
  const firstMap = useRef(true);
  // Fixed for the life of the page (like the bento) — not re-read per render.
  const [now] = useState(() => (nowIso ? new Date(nowIso) : new Date()));

  const fetchMap = useCallback(async () => {
    try {
      const data = await apiClient.get<{ map?: MutualActionPlanData | null }>(`/p/${slug}/map`);
      setMap(data.map ?? null);
    } catch {
      // silent — map is optional
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (hasInitial) return;
    fetchMap();
  }, [fetchMap, hasInitial]);

  // Tell the bento / next-step bar whenever the plan changes after mount.
  useEffect(() => {
    if (firstMap.current) {
      firstMap.current = false;
      return;
    }
    if (!map) return;
    window.dispatchEvent(
      new CustomEvent(MAP_CHANGE_EVENT, { detail: { closeDate: map.closeDate, items: map.items } })
    );
  }, [map]);

  // Show a lightweight skeleton while the map loads so the section does not
  // pop in abruptly. Once loaded, the map is optional — render nothing if empty.
  if (loading) return <MapViewerSkeleton isDark={isDark} />;
  if (!map || map.items.length === 0) return null;

  const todayKey = now.toISOString().slice(0, 10);
  const summary = summarizeMap(map, now)!;
  const todayPos = todayOnTrack(summary, now);
  const dated = summary.steps.filter((s) => s.dueKey);
  const itemsById = new Map(map.items.map((i) => [i.id, i]));

  const toggleItem = async (itemId: string, completed: boolean) => {
    setJustToggled(completed ? itemId : null);
    // Optimistic update
    setMap((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === itemId ? { ...item, completed } : item
        ),
      };
    });

    if (readOnly) return; // preview: local-only toggle, no server write

    try {
      await apiClient.post(`/p/${slug}/map/toggle`, { itemId, completed });
    } catch {
      fetchMap(); // Revert on error
    }
  };

  return (
    <section id={PLAN_ANCHOR_ID} className="pub-plan" aria-labelledby="pub-plan-title">
      <div className="pub-plan-head">
        <div className="min-w-0">
          <p className="pub-plan-kicker">Mutual action plan</p>
          <h2 id="pub-plan-title" className="pub-plan-title" tabIndex={-1} data-plan-focus="">
            {map.title}
          </h2>
        </div>
        <p className="pub-plan-meta">
          <span>
            <b className="pub-num">
              {summary.done} of {summary.total}
            </b>{" "}
            steps done
          </span>
          {summary.target && (
            <span>
              {summary.target.source === "close" ? "Target close" : "Final milestone"}{" "}
              <b className="pub-num">{formatDayLabel(summary.target.dateKey, todayKey, true)}</b>
            </span>
          )}
          {summary.overdueCount > 0 && (
            <span className="pub-chip" data-tone="bad">
              {summary.overdueCount} overdue
            </span>
          )}
        </p>
      </div>

      {/* Dated track: one segment per step; decorative (the list carries it all) */}
      <div className="pub-track" aria-hidden="true" data-now={todayPos !== null ? "" : undefined}>
        {todayPos !== null && (
          <span
            className="pub-track-now"
            data-flip={todayPos > 0.82 ? "" : undefined}
            style={{ left: `${(todayPos * 100).toFixed(2)}%` } as CSSProperties}
          >
            <b>Today</b>
          </span>
        )}
        <div className="pub-lane">
          {summary.steps.map((s) => (
            <span key={s.index} data-state={s.state} data-overdue={s.overdue ? "" : undefined} />
          ))}
        </div>
        {dated.length > 0 && (
          <div className="pub-track-ends">
            <span>{formatDayLabel(dated[0].dueKey!, todayKey)}</span>
            {dated.length > 1 && <span>{formatDayLabel(dated[dated.length - 1].dueKey!, todayKey)}</span>}
          </div>
        )}
      </div>

      <ol className="pub-steps">
        {summary.steps.map((step) => {
          const item = step.id ? itemsById.get(step.id) : undefined;
          if (!item) return null;
          return (
            <MapViewerItem
              key={item.id}
              item={item}
              step={step}
              todayKey={todayKey}
              just={justToggled === item.id}
              onToggle={(completed) => toggleItem(item.id, completed)}
            />
          );
        })}
      </ol>
    </section>
  );
}

// ── Loading skeleton — mirrors the plan layout while data is fetched ──

function MapViewerSkeleton({ isDark }: { isDark: boolean }) {
  const block = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";
  const bar = (w: string, h: number, extra?: CSSProperties) => (
    <div className="rounded-md animate-pulse" style={{ width: w, height: h, background: block, ...extra }} />
  );
  return (
    <div className="pub-plan" aria-hidden="true">
      <div className="pub-plan-head">
        <div className="space-y-2">
          {bar("8rem", 16)}
          {bar("14rem", 28)}
        </div>
      </div>
      <div className="pub-track">{bar("100%", 8)}</div>
      <div className="pub-steps">
        {[0, 1, 2].map((i) => (
          <div key={i} className="pub-step">
            {bar("20px", 20)}
            <div className="space-y-2">
              {bar("70%", 16)}
              {bar("6rem", 16)}
            </div>
            {bar("3rem", 16)}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Single step in the buyer view ──

function MapViewerItem({
  item,
  step,
  todayKey,
  just,
  onToggle,
}: {
  item: MapItemData;
  step: MapStepSummary;
  todayKey: string;
  just: boolean;
  onToggle: (completed: boolean) => void;
}) {
  // Buyers can only check off their own steps — the public toggle endpoint
  // rejects seller items, so don't offer a control that would just snap back.
  const buyerOwned = item.ownerType === "buyer";
  const tone = step.overdue ? "late" : step.dueSoon ? "soon" : undefined;
  const check = <Check aria-hidden="true" strokeWidth={3} />;

  return (
    <li
      className="pub-step"
      data-state={step.state}
      data-overdue={step.overdue ? "" : undefined}
      data-just={just ? "" : undefined}
    >
      {/* Checkbox (buyer steps) / status indicator (seller steps) */}
      {buyerOwned ? (
        <button
          type="button"
          onClick={() => onToggle(!item.completed)}
          className="pub-step-box"
          data-checked={item.completed ? "" : undefined}
          aria-label={item.completed ? "Mark incomplete" : "Mark complete"}
        >
          {check}
        </button>
      ) : (
        <span
          role="img"
          aria-label={item.completed ? "Completed by the seller" : "Seller step, not yet complete"}
          title={item.completed ? "Completed by the seller" : "Your seller completes this step"}
          className="pub-step-box"
          data-checked={item.completed ? "" : undefined}
          data-seller=""
        >
          {check}
        </span>
      )}

      <div className="pub-step-main">
        {step.state === "current" && <span className="pub-step-flag">Up next</span>}
        <p className="pub-step-title">{item.title}</p>
        <div className="pub-step-meta">
          <span className="pub-owner" data-side={buyerOwned ? "buyer" : "seller"}>
            {buyerOwned ? "Buyer" : "Seller"}
          </span>
          {step.ownerName && <span className="pub-step-owner">{step.ownerName}</span>}
        </div>
      </div>

      <div className="pub-step-due pub-num" data-tone={tone}>
        {step.dueKey ? (
          <>
            <span>{formatDayLabel(step.dueKey, todayKey)}</span>
            {step.state !== "done" && step.daysUntilDue !== null && (
              <small>{step.overdue ? "Overdue" : relativeDays(step.daysUntilDue)}</small>
            )}
          </>
        ) : (
          <small>No date</small>
        )}
      </div>
    </li>
  );
}
