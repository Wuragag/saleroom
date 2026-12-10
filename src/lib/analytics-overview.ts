/**
 * Pure rules behind the Analytics screens: the reporting window, period-over-
 * period change, the daily series, table sorting and the "follow up" list.
 * Kept free of Prisma/React so every rule is unit-tested
 * (src/lib/__tests__/analytics-overview.test.ts).
 */
import { getIntentLabel, type IntentLabel } from "@/lib/engagement-score";

const DAY_MS = 24 * 60 * 60 * 1000;

// ── Reporting window ────────────────────────────────────────────────────────

export const ANALYTICS_RANGES = ["7d", "30d", "90d"] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];
export const DEFAULT_RANGE: AnalyticsRange = "30d";

export const RANGE_DAYS: Record<AnalyticsRange, number> = { "7d": 7, "30d": 30, "90d": 90 };
export const RANGE_LABEL: Record<AnalyticsRange, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
};

export function parseRange(raw: string | null | undefined): AnalyticsRange {
  return (ANALYTICS_RANGES as readonly string[]).includes(raw ?? "")
    ? (raw as AnalyticsRange)
    : DEFAULT_RANGE;
}

export interface RangeWindow {
  /** Number of whole UTC days in the window (today included). */
  days: number;
  /** Inclusive start of the window: 00:00 UTC, `days - 1` days before today. */
  start: Date;
  /** Exclusive end: `now`. */
  end: Date;
  /** Start of the equally long window immediately before `start`. */
  prevStart: Date;
}

/**
 * The window covers whole UTC days ending today, so the chart's buckets and
 * the KPI totals count exactly the same rows. The comparison window is the
 * same number of whole days right before it.
 */
export function rangeWindow(range: AnalyticsRange, now: Date = new Date()): RangeWindow {
  const days = RANGE_DAYS[range];
  const todayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = new Date(todayStart - (days - 1) * DAY_MS);
  const prevStart = new Date(start.getTime() - days * DAY_MS);
  return { days, start, end: now, prevStart };
}

// ── Period-over-period change ───────────────────────────────────────────────

export type Change =
  | { kind: "up" | "down" | "flat"; pct: number }
  /** Nothing in the previous period, something now: a percentage would be ∞. */
  | { kind: "new" }
  /** Nothing in either period. */
  | { kind: "none" };

export function periodChange(current: number, previous: number): Change {
  if (previous <= 0) return current > 0 ? { kind: "new" } : { kind: "none" };
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { kind: "flat", pct: 0 };
  return { kind: pct > 0 ? "up" : "down", pct: Math.abs(pct) };
}

// ── Daily series ────────────────────────────────────────────────────────────

export interface DailyPoint {
  /** "YYYY-MM-DD" (UTC day). */
  date: string;
  count: number;
}

/** UTC day key of a date: "YYYY-MM-DD". */
export function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * One point per UTC day from `start`, zero-filled, so a quiet day still shows
 * on the axis. Rows outside the window are ignored.
 */
export function buildDailySeries(
  rows: { day: string; count: number }[],
  start: Date,
  days: number
): DailyPoint[] {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.day, (counts.get(r.day) ?? 0) + r.count);
  const out: DailyPoint[] = [];
  for (let i = 0; i < days; i++) {
    const date = dayKey(new Date(start.getTime() + i * DAY_MS));
    out.push({ date, count: counts.get(date) ?? 0 });
  }
  return out;
}

/**
 * A round axis maximum ≥ `max` whose half is a whole number too, so the
 * three gridline labels read 0 / 15 / 30 rather than 0 / 12.5 / 25 or 37.
 */
export function niceAxisMax(max: number): number {
  if (max <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    const candidate = step * pow;
    if (candidate >= max && Number.isInteger(candidate / 2)) return candidate;
  }
  return 10 * pow;
}

// ── Pages table ─────────────────────────────────────────────────────────────

export interface PageRow {
  id: string;
  title: string;
  published: boolean;
  /** Views in the reporting window. */
  views: number;
  /** Distinct visitors with a session in the window. */
  visitors: number;
  /** Average visible time per view in the window, seconds. */
  avgDuration: number;
  /** Buyers who are high intent right now (independent of the window). */
  hot: number;
  /** Most recent view ever, ISO string, or null if never opened. */
  lastViewedAt: string | null;
}

export const SORT_KEYS = ["title", "views", "visitors", "avgDuration", "hot", "lastViewedAt"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";
export interface PageSort {
  key: SortKey;
  dir: SortDir;
}

/** Most recent activity first: the page a rep should look at is the one a buyer just opened. */
export const DEFAULT_SORT: PageSort = { key: "lastViewedAt", dir: "desc" };

/** The direction a column sorts in on its first click: A→Z for names, biggest/newest first otherwise. */
export function defaultDirFor(key: SortKey): SortDir {
  return key === "title" ? "asc" : "desc";
}

export function parseSort(rawKey: string | null | undefined, rawDir: string | null | undefined): PageSort {
  if (!(SORT_KEYS as readonly string[]).includes(rawKey ?? "")) return DEFAULT_SORT;
  const key = rawKey as SortKey;
  const dir: SortDir = rawDir === "asc" || rawDir === "desc" ? rawDir : defaultDirFor(key);
  return { key, dir };
}

export const STATUS_FILTERS = ["all", "published", "draft"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export function parseStatus(raw: string | null | undefined): StatusFilter {
  return (STATUS_FILTERS as readonly string[]).includes(raw ?? "") ? (raw as StatusFilter) : "all";
}

export function filterByStatus<T extends { published: boolean }>(rows: T[], status: StatusFilter): T[] {
  if (status === "all") return rows;
  return rows.filter((r) => r.published === (status === "published"));
}

/**
 * Sorts the full set of rows (not a page of them), so "most viewed" really is
 * the most viewed. Pages never opened always sink to the bottom of a
 * last-viewed sort, whichever the direction; ties fall back to the title.
 */
export function sortPageRows(rows: PageRow[], sort: PageSort): PageRow[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const byTitle = (a: PageRow, b: PageRow) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  return [...rows].sort((a, b) => {
    let cmp: number;
    switch (sort.key) {
      case "title":
        return sign * byTitle(a, b) || a.id.localeCompare(b.id);
      case "lastViewedAt": {
        if (!a.lastViewedAt || !b.lastViewedAt) {
          if (a.lastViewedAt === b.lastViewedAt) return byTitle(a, b);
          return a.lastViewedAt ? -1 : 1;
        }
        cmp = Date.parse(a.lastViewedAt) - Date.parse(b.lastViewedAt);
        break;
      }
      default:
        cmp = a[sort.key] - b[sort.key];
    }
    return sign * cmp || byTitle(a, b);
  });
}

// ── Follow-up list ──────────────────────────────────────────────────────────

export interface FollowUpCandidate {
  id: string;
  engagementScore: number;
  ctaClicked: boolean;
  pricingTabViewed: boolean;
  lastSeenAt: Date;
}

const FOLLOW_UP_RANK: Partial<Record<IntentLabel, number>> = { "High Intent": 2, Warm: 1 };

/**
 * Buyers worth a call right now: currently High Intent or Warm (same labels
 * as every other surface, via getIntentLabel), hottest first, then most
 * recently active, then highest score.
 */
export function rankFollowUps<T extends FollowUpCandidate>(
  visitors: T[],
  limit: number,
  now: Date = new Date()
): (T & { intent: IntentLabel })[] {
  return visitors
    .map((v) => ({
      ...v,
      intent: getIntentLabel(v.engagementScore, v.ctaClicked, v.pricingTabViewed, v.lastSeenAt, now),
    }))
    .filter((v) => FOLLOW_UP_RANK[v.intent] !== undefined)
    .sort(
      (a, b) =>
        (FOLLOW_UP_RANK[b.intent] ?? 0) - (FOLLOW_UP_RANK[a.intent] ?? 0) ||
        b.lastSeenAt.getTime() - a.lastSeenAt.getTime() ||
        b.engagementScore - a.engagementScore
    )
    .slice(0, limit);
}
