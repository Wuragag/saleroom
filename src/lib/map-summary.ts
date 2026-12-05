/**
 * Deal-at-a-glance summary of a Mutual Action Plan, derived from the plan's
 * items. Feeds the published page's bento tiles, the phone "next step" bar
 * and the plan timeline's row states, so all three agree on what is next,
 * what is overdue and when the deal lands.
 *
 * Due/close dates are stored date-only (YYYY-MM-DD → midnight UTC, see
 * map-panel.tsx), so every comparison and label here works on UTC calendar
 * days: server and browser render the same text and nothing shifts a day for
 * buyers west of UTC. Pure; tested in src/lib/__tests__/map-summary.test.ts.
 */

export type MapOwnerType = "seller" | "buyer";
export type MapStepState = "done" | "current" | "upcoming";

export interface MapSummaryInputItem {
  id?: string;
  title: string;
  ownerType: string;
  ownerName?: string | null;
  dueDate: string | Date | null;
  completed: boolean;
  order?: number;
}

export interface MapSummaryInput {
  closeDate?: string | Date | null;
  items: MapSummaryInputItem[];
}

export interface MapStepSummary {
  /** Position in plan order (0-based). */
  index: number;
  id?: string;
  title: string;
  ownerType: MapOwnerType;
  ownerName: string | null;
  /** UTC calendar day, YYYY-MM-DD, or null when undated. */
  dueKey: string | null;
  state: MapStepState;
  overdue: boolean;
  /** Not done and due within the next 7 days (today included). */
  dueSoon: boolean;
  /** Whole days from today to the due date (negative = past), or null. */
  daysUntilDue: number | null;
}

export interface MapSummary {
  total: number;
  done: number;
  /** 0–100, rounded. */
  percent: number;
  allDone: boolean;
  steps: MapStepSummary[];
  /** First incomplete step in plan order, or null when every step is done. */
  next: MapStepSummary | null;
  overdueCount: number;
  /** Close date when set, else the latest due date in the plan. */
  target: { dateKey: string; source: "close" | "lastDue"; daysAway: number } | null;
}

const DAY_MS = 86_400_000;

/** UTC calendar day (YYYY-MM-DD) of a date or ISO string; null if invalid. */
export function dateKey(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/** Whole calendar days from `fromKey` to `toKey` (both YYYY-MM-DD). */
export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / DAY_MS);
}

/**
 * Short date label: "Dec 10", or "Jan 29, 2027" when the year differs from
 * the reference day's (or always, with `withYear`).
 */
export function formatDayLabel(key: string, todayKey: string, withYear = false): string {
  const d = new Date(`${key}T00:00:00Z`);
  const showYear = withYear || key.slice(0, 4) !== todayKey.slice(0, 4);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(showYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/** Human distance for a day offset: "today", "in 5 days", "3 weeks ago". */
export function relativeDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const abs = Math.abs(days);
  let phrase: string;
  if (abs < 14) phrase = `${abs} days`;
  else if (abs < 60) phrase = `${Math.round(abs / 7)} weeks`;
  else phrase = `${Math.round(abs / 30)} months`;
  return days > 0 ? `in ${phrase}` : `${phrase} ago`;
}

/**
 * Summarize a plan for the deal-room UI. Returns null when there is no plan
 * or it has no items (the page then shows no bento / next-step bar).
 */
export function summarizeMap(
  map: MapSummaryInput | null | undefined,
  now: Date = new Date()
): MapSummary | null {
  if (!map || !Array.isArray(map.items) || map.items.length === 0) return null;
  const todayKey = now.toISOString().slice(0, 10);

  const ordered = map.items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => (a.item.order ?? a.i) - (b.item.order ?? b.i) || a.i - b.i)
    .map(({ item }) => item);

  const nextIndex = ordered.findIndex((it) => !it.completed);

  const steps: MapStepSummary[] = ordered.map((it, index) => {
    const dueKey = dateKey(it.dueDate);
    const daysUntilDue = dueKey ? daysBetween(todayKey, dueKey) : null;
    const open = !it.completed;
    return {
      index,
      id: it.id,
      title: it.title,
      ownerType: it.ownerType === "buyer" ? "buyer" : "seller",
      ownerName: it.ownerName?.trim() ? it.ownerName.trim() : null,
      dueKey,
      state: it.completed ? "done" : index === nextIndex ? "current" : "upcoming",
      overdue: open && daysUntilDue !== null && daysUntilDue < 0,
      dueSoon: open && daysUntilDue !== null && daysUntilDue >= 0 && daysUntilDue <= 7,
      daysUntilDue,
    };
  });

  const total = steps.length;
  const done = steps.filter((s) => s.state === "done").length;

  const closeKey = dateKey(map.closeDate ?? null);
  const lastDueKey = steps.reduce<string | null>(
    (max, s) => (s.dueKey && (!max || s.dueKey > max) ? s.dueKey : max),
    null
  );
  const targetKey = closeKey ?? lastDueKey;

  return {
    total,
    done,
    percent: Math.round((done / total) * 100),
    allDone: done === total,
    steps,
    next: nextIndex === -1 ? null : steps[nextIndex],
    overdueCount: steps.filter((s) => s.overdue).length,
    target: targetKey
      ? {
          dateKey: targetKey,
          source: closeKey ? "close" : "lastDue",
          daysAway: daysBetween(todayKey, targetKey),
        }
      : null,
  };
}

/**
 * Where "today" falls on the plan's step track, as a 0–1 fraction across
 * equal-width step segments (segment i spans [i/n, (i+1)/n] and ends on step
 * i's due date). Null when fewer than two steps are dated or today is outside
 * the dated range.
 */
export function todayOnTrack(summary: MapSummary, now: Date = new Date()): number | null {
  const todayKey = now.toISOString().slice(0, 10);
  const dated = summary.steps.filter((s) => s.dueKey !== null);
  if (dated.length < 2) return null;
  const n = summary.steps.length;
  const first = dated[0];
  const last = dated[dated.length - 1];
  if (todayKey < first.dueKey! || todayKey > last.dueKey!) return null;
  for (let k = 0; k < dated.length - 1; k++) {
    const a = dated[k];
    const b = dated[k + 1];
    if (todayKey >= a.dueKey! && todayKey <= b.dueKey!) {
      const span = Math.max(1, daysBetween(a.dueKey!, b.dueKey!));
      const t = Math.min(1, Math.max(0, daysBetween(a.dueKey!, todayKey) / span));
      // A dated step's due date sits at the END of its segment.
      const posA = (a.index + 1) / n;
      const posB = (b.index + 1) / n;
      return posA + (posB - posA) * t;
    }
  }
  return null;
}
