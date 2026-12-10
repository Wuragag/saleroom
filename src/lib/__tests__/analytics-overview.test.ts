import { describe, it, expect } from "vitest";
import {
  buildDailySeries,
  DEFAULT_SORT,
  filterByStatus,
  niceAxisMax,
  parseRange,
  parseSort,
  parseStatus,
  periodChange,
  rangeWindow,
  rankFollowUps,
  sortPageRows,
  type PageRow,
} from "@/lib/analytics-overview";

const NOW = new Date("2026-12-10T15:30:00Z");

describe("parseRange", () => {
  it("accepts known ranges and falls back to 30d", () => {
    expect(parseRange("7d")).toBe("7d");
    expect(parseRange("90d")).toBe("90d");
    expect(parseRange("365d")).toBe("30d");
    expect(parseRange(undefined)).toBe("30d");
  });
});

describe("rangeWindow", () => {
  it("covers whole UTC days ending today", () => {
    const w = rangeWindow("7d", NOW);
    expect(w.days).toBe(7);
    expect(w.start.toISOString()).toBe("2026-12-04T00:00:00.000Z");
    expect(w.prevStart.toISOString()).toBe("2026-11-27T00:00:00.000Z");
    expect(w.end).toBe(NOW);
  });
});

describe("periodChange", () => {
  it("reports direction and rounded percentage", () => {
    expect(periodChange(120, 100)).toEqual({ kind: "up", pct: 20 });
    expect(periodChange(50, 100)).toEqual({ kind: "down", pct: 50 });
    expect(periodChange(100, 100)).toEqual({ kind: "flat", pct: 0 });
  });

  it("never divides by zero", () => {
    expect(periodChange(5, 0)).toEqual({ kind: "new" });
    expect(periodChange(0, 0)).toEqual({ kind: "none" });
  });
});

describe("buildDailySeries", () => {
  it("zero-fills every day of the window and ignores rows outside it", () => {
    const { start } = rangeWindow("7d", NOW);
    const series = buildDailySeries(
      [
        { day: "2026-12-04", count: 3 },
        { day: "2026-12-10", count: 1 },
        { day: "2026-11-01", count: 99 },
      ],
      start,
      7
    );
    expect(series).toHaveLength(7);
    expect(series[0]).toEqual({ date: "2026-12-04", count: 3 });
    expect(series[3]).toEqual({ date: "2026-12-07", count: 0 });
    expect(series[6]).toEqual({ date: "2026-12-10", count: 1 });
    expect(series.reduce((s, p) => s + p.count, 0)).toBe(4);
  });
});

describe("niceAxisMax", () => {
  it("rounds up to a readable maximum with a whole-number midpoint", () => {
    expect(niceAxisMax(0)).toBe(4);
    expect(niceAxisMax(3)).toBe(4);
    expect(niceAxisMax(5)).toBe(6);
    expect(niceAxisMax(7)).toBe(8);
    expect(niceAxisMax(13)).toBe(20);
    expect(niceAxisMax(25)).toBe(30);
    expect(niceAxisMax(37)).toBe(40);
    expect(niceAxisMax(240)).toBe(250);
    expect(niceAxisMax(1000)).toBe(1000);
    for (let m = 1; m < 5000; m += 7) {
      const top = niceAxisMax(m);
      expect(top).toBeGreaterThanOrEqual(m);
      expect(Number.isInteger(top / 2)).toBe(true);
    }
  });
});

describe("parseSort / parseStatus", () => {
  it("defaults to most recently viewed first", () => {
    expect(parseSort(undefined, undefined)).toEqual(DEFAULT_SORT);
    expect(parseSort("bogus", "asc")).toEqual(DEFAULT_SORT);
  });

  it("uses the column's natural direction when none is given", () => {
    expect(parseSort("title", null)).toEqual({ key: "title", dir: "asc" });
    expect(parseSort("views", null)).toEqual({ key: "views", dir: "desc" });
    expect(parseSort("views", "asc")).toEqual({ key: "views", dir: "asc" });
  });

  it("parses the status filter", () => {
    expect(parseStatus("draft")).toBe("draft");
    expect(parseStatus("x")).toBe("all");
  });
});

function row(p: Partial<PageRow> & { id: string }): PageRow {
  return {
    title: p.id,
    published: true,
    views: 0,
    visitors: 0,
    avgDuration: 0,
    hot: 0,
    lastViewedAt: null,
    ...p,
  };
}

describe("sortPageRows", () => {
  const rows = [
    row({ id: "a", title: "Acme", views: 5, lastViewedAt: "2026-12-01T00:00:00Z" }),
    row({ id: "b", title: "beta", views: 20, lastViewedAt: null }),
    row({ id: "c", title: "Cobalt", views: 5, lastViewedAt: "2026-12-09T00:00:00Z" }),
  ];

  it("sorts numbers with a title tiebreak", () => {
    expect(sortPageRows(rows, { key: "views", dir: "desc" }).map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(sortPageRows(rows, { key: "views", dir: "asc" }).map((r) => r.id)).toEqual(["a", "c", "b"]);
  });

  it("sorts titles case-insensitively", () => {
    expect(sortPageRows(rows, { key: "title", dir: "asc" }).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps never-viewed pages last in either direction", () => {
    expect(sortPageRows(rows, { key: "lastViewedAt", dir: "desc" }).map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(sortPageRows(rows, { key: "lastViewedAt", dir: "asc" }).map((r) => r.id)).toEqual(["a", "c", "b"]);
  });

  it("does not mutate its input", () => {
    const copy = [...rows];
    sortPageRows(rows, { key: "views", dir: "desc" });
    expect(rows).toEqual(copy);
  });
});

describe("filterByStatus", () => {
  it("filters published and draft pages", () => {
    const rows = [row({ id: "a" }), row({ id: "b", published: false })];
    expect(filterByStatus(rows, "all")).toHaveLength(2);
    expect(filterByStatus(rows, "published").map((r) => r.id)).toEqual(["a"]);
    expect(filterByStatus(rows, "draft").map((r) => r.id)).toEqual(["b"]);
  });
});

describe("rankFollowUps", () => {
  const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000);
  const v = (id: string, o: Partial<{ score: number; cta: boolean; pricing: boolean; seen: number }>) => ({
    id,
    engagementScore: o.score ?? 0,
    ctaClicked: o.cta ?? false,
    pricingTabViewed: o.pricing ?? false,
    lastSeenAt: daysAgo(o.seen ?? 0),
  });

  it("keeps only High Intent and Warm buyers, hottest then most recent first", () => {
    const ranked = rankFollowUps(
      [
        v("warm-recent", { score: 40, seen: 0 }),
        v("hot-older", { cta: true, seen: 3 }),
        v("hot-recent", { pricing: true, seen: 1 }),
        v("cold", { score: 10, seen: 0 }),
        v("cooling", { cta: true, seen: 20 }),
      ],
      10,
      NOW
    );
    expect(ranked.map((r) => r.id)).toEqual(["hot-recent", "hot-older", "warm-recent"]);
    expect(ranked[0].intent).toBe("High Intent");
    expect(ranked[2].intent).toBe("Warm");
  });

  it("applies the limit", () => {
    const many = Array.from({ length: 5 }, (_, i) => v(`h${i}`, { cta: true, seen: i }));
    expect(rankFollowUps(many, 3, NOW)).toHaveLength(3);
  });
});
