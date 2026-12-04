import { describe, it, expect } from "vitest";
import {
  rollupDealEngagement,
  type DealPageEngagement,
} from "@/lib/deal-engagement";

function page(overrides: Partial<DealPageEngagement> = {}): DealPageEngagement {
  return {
    pageId: "page-1",
    lastSeenAt: null,
    topScore: 0,
    visitorCount: 0,
    highIntentCount: 0,
    ...overrides,
  };
}

describe("rollupDealEngagement", () => {
  it("returns an empty pulse for a deal with no linked rooms", () => {
    expect(rollupDealEngagement([])).toEqual({
      lastActivityAt: null,
      intent: null,
      topScore: 0,
    });
  });

  it("returns a null intent when linked rooms have no visitors", () => {
    const res = rollupDealEngagement([page(), page({ pageId: "page-2" })]);
    expect(res.intent).toBeNull();
    expect(res.lastActivityAt).toBeNull();
  });

  it("picks the most recent activity across rooms", () => {
    const older = new Date("2026-07-01T10:00:00Z");
    const newer = new Date("2026-07-20T10:00:00Z");
    const res = rollupDealEngagement([
      page({ lastSeenAt: older, visitorCount: 1 }),
      page({ pageId: "page-2", lastSeenAt: newer, visitorCount: 1 }),
    ]);
    expect(res.lastActivityAt).toEqual(newer);
  });

  it("takes the best stored score across rooms", () => {
    const res = rollupDealEngagement([
      page({ visitorCount: 1, topScore: 25 }),
      page({ pageId: "page-2", visitorCount: 1, topScore: 45 }),
    ]);
    expect(res.topScore).toBe(45);
    expect(res.intent).toBe("Warm");
  });

  it("labels Cold below the warm threshold", () => {
    const res = rollupDealEngagement([page({ visitorCount: 1, topScore: 20 })]);
    expect(res.intent).toBe("Cold");
  });

  it("a 70+ score alone isn't High Intent unless that visitor is currently counted", () => {
    // highIntentCount = 0 means the 70+ visitor isn't active any more; the
    // deal-wide recency must not promote their stale score.
    const res = rollupDealEngagement([page({ visitorCount: 2, topScore: 75 })]);
    expect(res.intent).toBe("Warm");
    expect(
      rollupDealEngagement([page({ visitorCount: 2, topScore: 75, highIntentCount: 1 })]).intent
    ).toBe("High Intent");
  });

  it("forces High Intent when any room has a high-intent visitor, regardless of score", () => {
    const res = rollupDealEngagement([
      page({ visitorCount: 1, topScore: 15 }),
      page({ pageId: "page-2", visitorCount: 1, topScore: 10, highIntentCount: 1 }),
    ]);
    expect(res.intent).toBe("High Intent");
  });

  it("tolerates a room reporting activity without a lastSeenAt", () => {
    // Defensive: a grouped query can surface a visitor row with a null max.
    const res = rollupDealEngagement([
      page({ visitorCount: 1, topScore: 40, lastSeenAt: null }),
    ]);
    expect(res.lastActivityAt).toBeNull();
    expect(res.intent).toBe("Warm");
  });
});

describe("rollupDealEngagement decay", () => {
  const NOW = new Date("2026-12-03T12:00:00Z");
  const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

  it("an engaged deal that went quiet for 2+ weeks reads Cooling", () => {
    const res = rollupDealEngagement(
      [page({ visitorCount: 1, topScore: 80, lastSeenAt: daysAgo(20) })],
      NOW
    );
    expect(res.intent).toBe("Cooling");
  });

  it("a deal quiet for a month reads Cold, whatever the score", () => {
    const res = rollupDealEngagement(
      [page({ visitorCount: 1, topScore: 95, lastSeenAt: daysAgo(45) })],
      NOW
    );
    expect(res.intent).toBe("Cold");
  });

  it("a currently high-intent visitor still wins", () => {
    const res = rollupDealEngagement(
      [page({ visitorCount: 1, topScore: 20, lastSeenAt: daysAgo(2), highIntentCount: 1 })],
      NOW
    );
    expect(res.intent).toBe("High Intent");
  });
});
