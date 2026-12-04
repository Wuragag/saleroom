/**
 * Deal-level engagement rollup — pure function, no DB access.
 *
 * Folds per-room buyer aggregates (from the stored BuyerVisitor columns) into
 * one "deal pulse": when was the buyer last active anywhere on this deal, and
 * how warm are they. Reuses the existing intent taxonomy from
 * engagement-score.ts — no new scoring system.
 *
 * Deliberately no deal-level visitor counts: the same human is a separate
 * BuyerVisitor row on every room (unique per [visitorHash, pageId]), so a
 * cross-room count would double-count people.
 */

import { getIntentLabel, HIGH_INTENT_SCORE, type IntentLabel } from "@/lib/engagement-score";

/** Per-linked-room aggregates, straight from grouped BuyerVisitor queries. */
export interface DealPageEngagement {
  pageId: string;
  /** max BuyerVisitor.lastSeenAt for the page; null when it has no visitors */
  lastSeenAt: Date | null;
  /** max stored BuyerVisitor.engagementScore for the page */
  topScore: number;
  /** BuyerVisitor rows on the page */
  visitorCount: number;
  /** BuyerVisitor rows matching highIntentVisitorWhere() (active + engaged) */
  highIntentCount: number;
}

export interface DealEngagementRollup {
  /** Most recent buyer activity across every linked room; null = none yet */
  lastActivityAt: Date | null;
  /** Warmth via the shared IntentLabel; null = no buyer activity yet */
  intent: IntentLabel | null;
  /** Best stored visitor score across linked rooms */
  topScore: number;
}

export function rollupDealEngagement(
  pages: DealPageEngagement[],
  now: Date = new Date()
): DealEngagementRollup {
  let lastActivityAt: Date | null = null;
  let topScore = 0;
  let visitorCount = 0;
  let highIntentCount = 0;

  for (const page of pages) {
    if (page.lastSeenAt && (!lastActivityAt || page.lastSeenAt > lastActivityAt)) {
      lastActivityAt = page.lastSeenAt;
    }
    if (page.topScore > topScore) topScore = page.topScore;
    visitorCount += page.visitorCount;
    highIntentCount += page.highIntentCount;
  }

  if (visitorCount === 0) {
    return { lastActivityAt: null, intent: null, topScore: 0 };
  }

  // highIntentCount mirrors highIntentVisitorWhere() (CTA click, pricing-tab
  // view, or 70+ stored score, active in the last 14 days) — the DB-side
  // version of getIntentLabel's "High Intent", which the grouped query can't
  // surface per visitor. Otherwise the best score decays with the most recent
  // activity: an engaged deal that went quiet reads Cooling, then Cold.
  // Recency is deal-wide, so with no currently high-intent visitor the score
  // is capped below the High Intent threshold: a 75-scorer quiet for three
  // weeks must not borrow a colleague's visit from yesterday and read High
  // Intent while every per-page count says 0.
  const intent: IntentLabel =
    highIntentCount > 0
      ? "High Intent"
      : getIntentLabel(Math.min(topScore, HIGH_INTENT_SCORE - 1), false, false, lastActivityAt, now);

  return { lastActivityAt, intent, topScore };
}
