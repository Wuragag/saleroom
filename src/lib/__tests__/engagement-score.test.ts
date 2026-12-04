import { describe, it, expect } from "vitest";
import {
  computeSessionScore,
  aggregateVisitorScore,
  visitorScoreFrom,
  getIntentLabel,
  highIntentVisitorWhere,
  isPricingTabName,
  tabIsPricing,
  sessionTabSignals,
  strongestIntent,
  PRICING_NAME_PATTERN,
  PRICING_NAME_SQL_REGEX,
  MIN_SCORED_TAB_SECONDS,
  type SessionScoreInput,
} from "@/lib/engagement-score";

function input(overrides: Partial<SessionScoreInput> = {}): SessionScoreInput {
  return {
    uniqueTabsViewed: 0,
    pricingTabViewed: false,
    ctaClicked: false,
    fileDownloaded: false,
    isReturn: false,
    durationSeconds: 0,
    ...overrides,
  };
}

const NOW = new Date("2026-12-03T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

describe("computeSessionScore", () => {
  it("gives the base 10 for just arriving", () => {
    expect(computeSessionScore(input())).toBe(10);
  });

  it("adds 5 per unique tab, capped at 4 tabs", () => {
    expect(computeSessionScore(input({ uniqueTabsViewed: 2 }))).toBe(20);
    expect(computeSessionScore(input({ uniqueTabsViewed: 4 }))).toBe(30);
    expect(computeSessionScore(input({ uniqueTabsViewed: 9 }))).toBe(30);
  });

  it("replaces the pricing tab's flat +5 with +15", () => {
    expect(computeSessionScore(input({ uniqueTabsViewed: 1, pricingTabViewed: true }))).toBe(25);
    expect(computeSessionScore(input({ uniqueTabsViewed: 3, pricingTabViewed: true }))).toBe(35);
  });

  it("scores actions and loyalty signals", () => {
    expect(computeSessionScore(input({ ctaClicked: true }))).toBe(30);
    expect(computeSessionScore(input({ fileDownloaded: true }))).toBe(25);
    expect(computeSessionScore(input({ isReturn: true }))).toBe(20);
  });

  it("rewards visible time at 1 and 3 minutes", () => {
    expect(computeSessionScore(input({ durationSeconds: 59 }))).toBe(10);
    expect(computeSessionScore(input({ durationSeconds: 60 }))).toBe(15);
    expect(computeSessionScore(input({ durationSeconds: 179 }))).toBe(15);
    expect(computeSessionScore(input({ durationSeconds: 180 }))).toBe(20);
  });

  it("no longer pays for being a repeat visitor inside the session score", () => {
    expect(computeSessionScore(input({ totalSessions: 5 }))).toBe(10);
  });

  it("caps at 100", () => {
    const maxed = computeSessionScore(
      input({
        uniqueTabsViewed: 5,
        pricingTabViewed: true,
        ctaClicked: true,
        fileDownloaded: true,
        isReturn: true,
        durationSeconds: 600,
      })
    );
    expect(maxed).toBe(100);
  });
});

describe("visitor score", () => {
  it("returns 0 for no sessions", () => {
    expect(aggregateVisitorScore([])).toBe(0);
  });

  it("uses the best session plus 5 per extra session, bonus capped at 10", () => {
    expect(aggregateVisitorScore([40])).toBe(40);
    expect(aggregateVisitorScore([40, 20])).toBe(45);
    expect(aggregateVisitorScore([40, 20, 10, 10, 10])).toBe(50);
    expect(visitorScoreFrom(40, 5)).toBe(50);
    expect(visitorScoreFrom(40, 0)).toBe(40);
  });

  it("caps the total at 100", () => {
    expect(aggregateVisitorScore([98, 90, 90, 90])).toBe(100);
  });

  it("calibration: passive repeat reading stays below High Intent", () => {
    // Three visits, four non-pricing tabs each, 3+ minutes, no action.
    const first = computeSessionScore(input({ uniqueTabsViewed: 4, durationSeconds: 200 }));
    const later = computeSessionScore(
      input({ uniqueTabsViewed: 4, durationSeconds: 200, isReturn: true })
    );
    const visitor = aggregateVisitorScore([first, later, later]);
    expect(visitor).toBeLessThan(70);
    expect(getIntentLabel(visitor, false, false, daysAgo(1), NOW)).toBe("Warm");
  });

  it("calibration: one real action on a return visit reads High Intent", () => {
    const s = computeSessionScore(
      input({ uniqueTabsViewed: 3, pricingTabViewed: true, durationSeconds: 90, isReturn: true })
    );
    expect(getIntentLabel(visitorScoreFrom(s, 2), false, true, daysAgo(1), NOW)).toBe(
      "High Intent"
    );
  });
});

describe("getIntentLabel", () => {
  it("labels by score thresholds when recency is unknown", () => {
    expect(getIntentLabel(70, false, false)).toBe("High Intent");
    expect(getIntentLabel(69, false, false)).toBe("Warm");
    expect(getIntentLabel(30, false, false)).toBe("Warm");
    expect(getIntentLabel(29, false, false)).toBe("Cold");
  });

  it("CTA click or pricing view overrides a low score", () => {
    expect(getIntentLabel(0, true, false)).toBe("High Intent");
    expect(getIntentLabel(0, false, true)).toBe("High Intent");
  });

  it("keeps the label while the buyer is active (≤ 14 days)", () => {
    expect(getIntentLabel(0, true, false, daysAgo(14), NOW)).toBe("High Intent");
    expect(getIntentLabel(40, false, false, daysAgo(3), NOW)).toBe("Warm");
  });

  it("decays engaged buyers to Cooling after 14 quiet days", () => {
    expect(getIntentLabel(0, true, false, daysAgo(15), NOW)).toBe("Cooling");
    expect(getIntentLabel(40, false, false, daysAgo(29), NOW)).toBe("Cooling");
  });

  it("a cold buyer stays Cold rather than Cooling", () => {
    expect(getIntentLabel(10, false, false, daysAgo(20), NOW)).toBe("Cold");
  });

  it("everyone is Cold after 30 quiet days", () => {
    expect(getIntentLabel(100, true, true, daysAgo(31), NOW)).toBe("Cold");
  });
});

describe("highIntentVisitorWhere", () => {
  it("requires recent activity AND an engagement signal", () => {
    const where = highIntentVisitorWhere(NOW);
    expect(where.AND[0]).toEqual({ lastSeenAt: { gte: daysAgo(14) } });
    expect(where.AND[1]).toEqual({
      OR: [{ ctaClicked: true }, { pricingTabViewed: true }, { engagementScore: { gte: 70 } }],
    });
  });

  it("composes with a caller's own lastSeenAt filter", () => {
    const merged = { pageId: "p", lastSeenAt: { gte: daysAgo(7) }, ...highIntentVisitorWhere(NOW) };
    expect(merged.lastSeenAt).toEqual({ gte: daysAgo(7) });
    expect(merged.AND).toHaveLength(2);
  });
});

describe("strongestIntent", () => {
  const v = (o: Partial<Parameters<typeof strongestIntent>[0][number]> = {}) => ({
    engagementScore: 0,
    ctaClicked: false,
    pricingTabViewed: false,
    lastSeenAt: daysAgo(1),
    ...o,
  });

  it("is null with no visitor rows", () => {
    expect(strongestIntent([], NOW)).toBeNull();
  });

  it("labels each row on its own and takes the hottest", () => {
    expect(strongestIntent([v({ engagementScore: 40 }), v({ ctaClicked: true })], NOW)).toBe(
      "High Intent"
    );
  });

  it("an old CTA doesn't borrow a recent passive visit's recency", () => {
    expect(
      strongestIntent(
        [v({ ctaClicked: true, lastSeenAt: daysAgo(60) }), v({ engagementScore: 15 })],
        NOW
      )
    ).toBe("Cold");
    expect(
      strongestIntent(
        [v({ ctaClicked: true, lastSeenAt: daysAgo(20) }), v({ engagementScore: 15 })],
        NOW
      )
    ).toBe("Cooling");
  });
});

describe("pricing tab detection", () => {
  it("matches pricing names across languages, case-insensitively", () => {
    for (const name of [
      "Pricing",
      "Our prices",
      "PRICING & PLANS",
      "Fiyatlandırma",
      "Fiyat Teklifi",
      "Ücretlendirme",
      "Yatırım",
      "Investment",
      "Preise",
      "Prix",
      "Tarifs",
      "Precios",
      "Prezzi",
      "Preços",
      "Kosten",
      "Paketler",
    ]) {
      expect(isPricingTabName(name), name).toBe(true);
    }
  });

  it("rejects look-alikes that aren't the pricing tab", () => {
    for (const name of ["Overview", "", "Action Plan", "Cost savings", "Customer quotes", "Proposal", "Teklif", "Team"]) {
      expect(isPricingTabName(name), name).toBe(false);
    }
  });

  it("keeps the SQL regex in sync with the JS pattern", () => {
    expect(PRICING_NAME_PATTERN.source).toBe(PRICING_NAME_SQL_REGEX);
  });

  it("a seller's explicit choice beats the name", () => {
    expect(tabIsPricing({ name: "Investment", isPricing: false })).toBe(false);
    expect(tabIsPricing({ name: "Packages & Terms", isPricing: true })).toBe(true);
    expect(tabIsPricing({ name: "Pricing", isPricing: null })).toBe(true);
  });
});

describe("sessionTabSignals", () => {
  const tabs = [
    { id: "t1", name: "Overview" },
    { id: "t2", name: "Fiyatlandırma" },
    { id: "t3", name: "Investment", isPricing: false },
    { id: "t4", name: "Terms", isPricing: true },
  ];
  const tv = (tabId: string, duration: number, tabName = "") => ({ tabId, tabName, duration });

  it("only counts tabs with real dwell", () => {
    const short = MIN_SCORED_TAB_SECONDS - 1;
    expect(sessionTabSignals([tv("t1", 30), tv("t2", short)], tabs)).toEqual({
      uniqueTabsViewed: 1,
      pricingTabViewed: false,
    });
  });

  it("detects pricing by name or explicit flag, honouring an explicit 'no'", () => {
    expect(sessionTabSignals([tv("t2", 10)], tabs).pricingTabViewed).toBe(true);
    expect(sessionTabSignals([tv("t3", 10)], tabs).pricingTabViewed).toBe(false);
    expect(sessionTabSignals([tv("t4", 10)], tabs).pricingTabViewed).toBe(true);
  });

  it("falls back to the stored name for a deleted tab and de-dupes ids", () => {
    expect(sessionTabSignals([tv("gone", 10, "Pricing"), tv("gone", 20, "Pricing")], tabs)).toEqual({
      uniqueTabsViewed: 1,
      pricingTabViewed: true,
    });
  });
});
