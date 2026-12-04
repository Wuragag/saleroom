/**
 * Engagement scoring + intent — pure functions, no DB access.
 *
 * Session score weights (max 100):
 *  Arrived (session started)            +10
 *  Per unique non-pricing tab viewed     +5  (up to 4 tabs = +20)
 *  Pricing tab viewed                   +15
 *  CTA clicked                          +20
 *  File downloaded                      +15
 *  Visible time ≥ 1 min / ≥ 3 min    +5 / +10
 *  Return visit                         +10
 *
 * Visitor score = best session score + 5 per extra session (bonus ≤ 10).
 *
 * Calibration: "came back" used to be paid three times (isReturn +10,
 * totalSessions ≥ 2 +15, and a +5/session visitor bonus up to 15), so three
 * passive reads of four tabs reached 70+ = High Intent with no action at all.
 * Return visits now count once per session plus the small visitor bonus;
 * passive reading tops out in Warm, and High Intent needs an action (CTA,
 * pricing, download) or a lot of depth.
 */

export interface SessionScoreInput {
  uniqueTabsViewed: number;
  pricingTabViewed: boolean;
  ctaClicked: boolean;
  fileDownloaded: boolean;
  isReturn: boolean;
  durationSeconds: number;
  /** Total sessions for this visitor (including this one). Not scored per session. */
  totalSessions?: number;
}

export function computeSessionScore(input: SessionScoreInput): number {
  let score = 10; // arrived

  const nonPricingTabs = input.pricingTabViewed
    ? Math.max(0, input.uniqueTabsViewed - 1)
    : input.uniqueTabsViewed;
  score += Math.min(nonPricingTabs, 4) * 5;
  if (input.pricingTabViewed) score += 15;

  if (input.ctaClicked) score += 20;
  if (input.fileDownloaded) score += 15;

  if (input.durationSeconds >= 180) score += 10;
  else if (input.durationSeconds >= 60) score += 5;

  if (input.isReturn) score += 10;

  return Math.min(score, 100);
}

/** Visitor-level score from the best session plus a small repeat bonus. */
export function visitorScoreFrom(bestSessionScore: number, totalSessions: number): number {
  const bonus = Math.min(Math.max(totalSessions - 1, 0) * 5, 10);
  return Math.min(Math.max(bestSessionScore, 0) + bonus, 100);
}

/** Aggregate visitor-level score from all their session scores. */
export function aggregateVisitorScore(sessionScores: number[]): number {
  if (sessionScores.length === 0) return 0;
  return visitorScoreFrom(Math.max(...sessionScores), sessionScores.length);
}

// ── Pricing tabs ─────────────────────────────────────────────────────────────

/**
 * Name-based fallback for "is this the pricing tab?" when the seller hasn't
 * marked one explicitly (Tab.isPricing). Multilingual on purpose — the old
 * English-only `includes("pric")` missed every "Fiyatlandırma" / "Preise" /
 * "Investment" tab. Deliberately excludes over-broad words: "cost" hits
 * "Cost savings", "plan" hits the action-plan tab, "quote" hits customer
 * quotes, and "teklif"/"proposal" is often the whole room.
 */
export const PRICING_NAME_PATTERN =
  /(pric|fiyat|ücret|ucret|invest|yatırım|yatirim|preis|prix|tarif|precio|prezz|preço|preco|kosten|paket)/i;

export function isPricingTabName(name: string): boolean {
  return PRICING_NAME_PATTERN.test(name);
}

/** Postgres regex mirror of PRICING_NAME_PATTERN (used by backfills / SQL). */
export const PRICING_NAME_SQL_REGEX =
  "(pric|fiyat|ücret|ucret|invest|yatırım|yatirim|preis|prix|tarif|precio|prezz|preço|preco|kosten|paket)";

/** A seller's explicit choice wins; otherwise fall back to the tab name. */
export function tabIsPricing(tab: { name: string; isPricing?: boolean | null }): boolean {
  return typeof tab.isPricing === "boolean" ? tab.isPricing : isPricingTabName(tab.name);
}

// ── Session signals (server-derived) ─────────────────────────────────────────

/**
 * A tab counts toward the score only after this much visible dwell. The
 * tracker registers the landing tab at 0s and every click-through tab
 * instantly, so counting bare tab rows paid +20 for flicking through four
 * tabs in two seconds (and a 1s glance at pricing read High Intent).
 */
export const MIN_SCORED_TAB_SECONDS = 3;

export interface StoredTabView {
  tabId: string;
  tabName: string;
  duration: number;
}

export interface PageTabInfo {
  id: string;
  name: string;
  isPricing?: boolean | null;
}

/**
 * Tab-based score inputs from what the server stored — never from the
 * browser's own booleans. Pricing follows the seller's explicit flag on the
 * current tab, else the tab-name heuristic (also for rows whose tab has since
 * been deleted, via the stored name).
 */
export function sessionTabSignals(
  tabViews: StoredTabView[],
  pageTabs: PageTabInfo[]
): { uniqueTabsViewed: number; pricingTabViewed: boolean } {
  const byId = new Map(pageTabs.map((t) => [t.id, t]));
  let uniqueTabsViewed = 0;
  let pricingTabViewed = false;
  const seen = new Set<string>();
  for (const tv of tabViews) {
    if (tv.duration < MIN_SCORED_TAB_SECONDS || seen.has(tv.tabId)) continue;
    seen.add(tv.tabId);
    uniqueTabsViewed++;
    const tab = byId.get(tv.tabId);
    if (tab ? tabIsPricing(tab) : isPricingTabName(tv.tabName)) pricingTabViewed = true;
  }
  return { uniqueTabsViewed, pricingTabViewed };
}

// ── Intent ───────────────────────────────────────────────────────────────────

export type IntentLabel = "High Intent" | "Warm" | "Cooling" | "Cold";

/** Score at which engagement alone reads High Intent. */
export const HIGH_INTENT_SCORE = 70;
/** Score at which engagement reads Warm. */
export const WARM_SCORE = 30;

/** Activity within this window keeps a hot/warm buyer at their label. */
export const INTENT_ACTIVE_DAYS = 14;
/** After this long without activity every buyer reads Cold (dormant). */
export const INTENT_DORMANT_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Intent from engagement plus recency. Engagement alone never decays (scores
 * and the CTA flag only grow), so a buyer who clicked "Book a call" four
 * months ago and went silent used to read High Intent forever — on the page,
 * the contact, the company and the deal pulse.
 *
 * - active (≤ 14 days): High Intent (CTA / pricing / 70+), Warm (30+), Cold
 * - quiet 14–30 days: a High Intent or Warm buyer becomes "Cooling"
 * - quiet > 30 days: Cold
 *
 * `lastSeenAt` omitted/null = recency unknown → engagement-only label.
 */
export function getIntentLabel(
  score: number,
  ctaClicked: boolean,
  pricingTabViewed: boolean,
  lastSeenAt?: Date | null,
  now: Date = new Date()
): IntentLabel {
  const engaged: IntentLabel =
    ctaClicked || pricingTabViewed || score >= HIGH_INTENT_SCORE
      ? "High Intent"
      : score >= WARM_SCORE
        ? "Warm"
        : "Cold";
  if (!lastSeenAt) return engaged;
  const quietDays = (now.getTime() - lastSeenAt.getTime()) / DAY_MS;
  if (quietDays > INTENT_DORMANT_DAYS) return "Cold";
  if (quietDays > INTENT_ACTIVE_DAYS && engaged !== "Cold") return "Cooling";
  return engaged;
}

/**
 * Prisma `where` fragment selecting *currently* high-intent BuyerVisitor rows
 * — the DB-side mirror of getIntentLabel's "High Intent" (CTA click, pricing
 * view or 70+ score, active within INTENT_ACTIVE_DAYS). Every surface that
 * counts high-intent visitors spreads this in so the numbers agree.
 *
 * Wrapped in AND so spreading it next to a caller's own `lastSeenAt` range
 * filter never overwrites either condition.
 */
export function highIntentVisitorWhere(now: Date = new Date()) {
  return {
    AND: [
      { lastSeenAt: { gte: new Date(now.getTime() - INTENT_ACTIVE_DAYS * DAY_MS) } },
      {
        OR: [
          { ctaClicked: true },
          { pricingTabViewed: true },
          { engagementScore: { gte: HIGH_INTENT_SCORE } },
        ],
      },
    ],
  };
}

/** Strength order of intent labels (higher = hotter). */
const INTENT_RANK: Record<IntentLabel, number> = {
  "High Intent": 3,
  Warm: 2,
  Cooling: 1,
  Cold: 0,
};

export interface VisitorIntentInput {
  engagementScore: number;
  ctaClicked: boolean;
  pricingTabViewed: boolean;
  lastSeenAt: Date | null;
}

/**
 * Intent for a person who maps to several visitor rows (one per room, plus
 * extra devices / a forwarded link): each row is labelled on its own and the
 * hottest wins. Folding the flags first would let a CTA clicked months ago on
 * one room borrow the recency of a passive visit to another and read High
 * Intent. Null when there are no rows.
 */
export function strongestIntent(
  visitors: VisitorIntentInput[],
  now: Date = new Date()
): IntentLabel | null {
  let best: IntentLabel | null = null;
  for (const v of visitors) {
    const label = getIntentLabel(
      v.engagementScore,
      v.ctaClicked,
      v.pricingTabViewed,
      v.lastSeenAt,
      now
    );
    if (best === null || INTENT_RANK[label] > INTENT_RANK[best]) best = label;
  }
  return best;
}
