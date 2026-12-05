import { describe, expect, it } from "vitest";
import {
  dateKey,
  daysBetween,
  formatDayLabel,
  relativeDays,
  summarizeMap,
  todayOnTrack,
  type MapSummaryInputItem,
} from "../map-summary";

const NOW = new Date("2026-12-05T15:30:00.000Z");

const item = (over: Partial<MapSummaryInputItem> & { title: string }): MapSummaryInputItem => ({
  ownerType: "seller",
  ownerName: null,
  dueDate: null,
  completed: false,
  ...over,
});

const PLAN = {
  closeDate: "2027-01-29T00:00:00.000Z",
  items: [
    item({ title: "Discovery call", ownerName: "Maya", dueDate: "2026-11-18T00:00:00.000Z", completed: true, order: 0 }),
    item({ title: "Deep-dive", ownerType: "buyer", ownerName: "Sam", dueDate: "2026-11-27T00:00:00.000Z", completed: true, order: 1 }),
    item({ title: "Security questionnaire", ownerType: "buyer", ownerName: " Sam (IT) ", dueDate: "2026-12-10T00:00:00.000Z", order: 2 }),
    item({ title: "Business case", ownerType: "buyer", ownerName: "Daniel", dueDate: "2026-12-17T00:00:00.000Z", order: 3 }),
    item({ title: "Order form", ownerName: "Maya", dueDate: "2027-01-15T00:00:00.000Z", order: 4 }),
    item({ title: "Kickoff", ownerName: "Leo", dueDate: "2027-01-29T00:00:00.000Z", order: 5 }),
  ],
};

describe("summarizeMap", () => {
  it("returns null without a plan or items", () => {
    expect(summarizeMap(null, NOW)).toBeNull();
    expect(summarizeMap(undefined, NOW)).toBeNull();
    expect(summarizeMap({ closeDate: null, items: [] }, NOW)).toBeNull();
  });

  it("derives progress, next step and target", () => {
    const s = summarizeMap(PLAN, NOW)!;
    expect(s.total).toBe(6);
    expect(s.done).toBe(2);
    expect(s.percent).toBe(33);
    expect(s.allDone).toBe(false);
    expect(s.next).toMatchObject({
      index: 2,
      title: "Security questionnaire",
      ownerType: "buyer",
      ownerName: "Sam (IT)",
      dueKey: "2026-12-10",
      state: "current",
      overdue: false,
      dueSoon: true,
      daysUntilDue: 5,
    });
    expect(s.steps.map((x) => x.state)).toEqual(["done", "done", "current", "upcoming", "upcoming", "upcoming"]);
    expect(s.target).toEqual({ dateKey: "2027-01-29", source: "close", daysAway: 55 });
    expect(s.overdueCount).toBe(0);
  });

  it("counts overdue open steps only", () => {
    const s = summarizeMap(
      {
        items: [
          item({ title: "a", dueDate: "2026-11-01", completed: true }),
          item({ title: "b", dueDate: "2026-12-04" }),
          item({ title: "c", dueDate: "2026-12-05" }),
          item({ title: "d", dueDate: "2026-11-20" }),
        ],
      },
      NOW
    )!;
    expect(s.overdueCount).toBe(2);
    expect(s.steps[1].overdue).toBe(true);
    expect(s.steps[2]).toMatchObject({ overdue: false, dueSoon: true, daysUntilDue: 0 });
    expect(s.next?.title).toBe("b");
  });

  it("falls back to the last due date when there is no close date", () => {
    const s = summarizeMap(
      { closeDate: null, items: [item({ title: "a", dueDate: "2027-02-01" }), item({ title: "b", dueDate: "2027-01-10" })] },
      NOW
    )!;
    expect(s.target).toMatchObject({ dateKey: "2027-02-01", source: "lastDue" });
  });

  it("has no target when nothing is dated", () => {
    expect(summarizeMap({ items: [item({ title: "a" })] }, NOW)!.target).toBeNull();
  });

  it("reports an all-done plan", () => {
    const s = summarizeMap({ items: [item({ title: "a", completed: true })] }, NOW)!;
    expect(s.allDone).toBe(true);
    expect(s.next).toBeNull();
    expect(s.percent).toBe(100);
  });

  it("orders by the order field, not array position", () => {
    const s = summarizeMap(
      { items: [item({ title: "second", order: 1 }), item({ title: "first", order: 0, completed: true })] },
      NOW
    )!;
    expect(s.steps.map((x) => x.title)).toEqual(["first", "second"]);
    expect(s.next?.index).toBe(1);
  });

  it("treats unknown owner types as seller", () => {
    const s = summarizeMap({ items: [item({ title: "a", ownerType: "partner" })] }, NOW)!;
    expect(s.steps[0].ownerType).toBe("seller");
  });
});

describe("date helpers", () => {
  it("dateKey reads UTC calendar days", () => {
    expect(dateKey("2026-12-10T00:00:00.000Z")).toBe("2026-12-10");
    expect(dateKey("2026-12-10")).toBe("2026-12-10");
    expect(dateKey(new Date("2026-12-10T23:59:00.000Z"))).toBe("2026-12-10");
    expect(dateKey(null)).toBeNull();
    expect(dateKey("garbage")).toBeNull();
  });

  it("daysBetween counts calendar days", () => {
    expect(daysBetween("2026-12-05", "2026-12-10")).toBe(5);
    expect(daysBetween("2026-12-05", "2026-12-01")).toBe(-4);
  });

  it("formatDayLabel adds the year only when it differs", () => {
    expect(formatDayLabel("2026-12-10", "2026-12-05")).toBe("Dec 10");
    expect(formatDayLabel("2027-01-29", "2026-12-05")).toBe("Jan 29, 2027");
    expect(formatDayLabel("2026-12-10", "2026-12-05", true)).toBe("Dec 10, 2026");
  });

  it("relativeDays phrases distances", () => {
    expect(relativeDays(0)).toBe("today");
    expect(relativeDays(1)).toBe("tomorrow");
    expect(relativeDays(-1)).toBe("yesterday");
    expect(relativeDays(5)).toBe("in 5 days");
    expect(relativeDays(-9)).toBe("9 days ago");
    expect(relativeDays(21)).toBe("in 3 weeks");
    expect(relativeDays(90)).toBe("in 3 months");
  });
});

describe("todayOnTrack", () => {
  it("places today between the surrounding due dates", () => {
    const s = summarizeMap(PLAN, NOW)!;
    const pos = todayOnTrack(s, NOW)!;
    // Between step 1 (Nov 27, end of segment 2 → 2/6) and step 2 (Dec 10 → 3/6)
    expect(pos).toBeGreaterThan(2 / 6);
    expect(pos).toBeLessThan(3 / 6);
  });

  it("is null outside the dated range or with too few dates", () => {
    const s = summarizeMap(PLAN, NOW)!;
    expect(todayOnTrack(s, new Date("2026-10-01T00:00:00Z"))).toBeNull();
    expect(todayOnTrack(s, new Date("2027-03-01T00:00:00Z"))).toBeNull();
    const one = summarizeMap({ items: [item({ title: "a", dueDate: "2026-12-10" }), item({ title: "b" })] }, NOW)!;
    expect(todayOnTrack(one, NOW)).toBeNull();
  });
});
