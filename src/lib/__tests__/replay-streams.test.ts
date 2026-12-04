import { describe, expect, it } from "vitest";
import { isValidStreamId, planReplayGroups } from "@/lib/replay-streams";

const t = (min: number) => new Date(Date.UTC(2026, 0, 1, 10, min));
const span = (streamId: string, from: number, to: number, eventCount = 10) => ({
  streamId,
  firstAt: t(from),
  lastAt: t(to),
  eventCount,
});

describe("planReplayGroups", () => {
  it("concatenates sequential streams (reload / resumed visit) into one replay", () => {
    const groups = planReplayGroups([span("b", 10, 15), span("a", 0, 5)]);
    expect(groups).toHaveLength(1);
    expect(groups[0].streamIds).toEqual(["a", "b"]);
    expect(groups[0].eventCount).toBe(20);
  });

  it("splits streams that overlap in time (two tabs at once) into separate replays", () => {
    const groups = planReplayGroups([span("tab1", 0, 10), span("tab2", 3, 8), span("later", 12, 14)]);
    expect(groups.map((g) => g.streamIds)).toEqual([["tab1", "later"], ["tab2"]]);
  });

  it("handles the legacy single stream and no streams", () => {
    expect(planReplayGroups([span("", 0, 40)])[0].streamIds).toEqual([""]);
    expect(planReplayGroups([])).toEqual([]);
  });
});

describe("isValidStreamId", () => {
  it("accepts short opaque tokens only", () => {
    expect(isValidStreamId("a1b2c3d4e5f6a1b2c3d4e5f6")).toBe(true);
    expect(isValidStreamId("")).toBe(false);
    expect(isValidStreamId("../../etc")).toBe(false);
    expect(isValidStreamId("x".repeat(41))).toBe(false);
  });
});
