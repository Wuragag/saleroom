import { describe, expect, it } from "vitest";
import { MAX_TAB_NAME_LENGTH, parseTabContent, parseTabName } from "../tab-input";

describe("parseTabName", () => {
  it("trims and collapses whitespace", () => {
    expect(parseTabName("  Pricing \n Plan ")).toEqual({ ok: true, value: "Pricing Plan" });
  });

  it("rejects non-strings, empty and overlong names", () => {
    expect(parseTabName(42).ok).toBe(false);
    expect(parseTabName({}).ok).toBe(false);
    expect(parseTabName("   ").ok).toBe(false);
    expect(parseTabName("x".repeat(MAX_TAB_NAME_LENGTH + 1)).ok).toBe(false);
    expect(parseTabName("x".repeat(MAX_TAB_NAME_LENGTH)).ok).toBe(true);
  });
});

describe("parseTabContent", () => {
  const doc = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] });

  it("accepts a serialized Tiptap document unchanged", () => {
    expect(parseTabContent(doc)).toEqual({ ok: true, value: doc });
  });

  it("rejects non-strings, invalid JSON and non-documents", () => {
    expect(parseTabContent({ type: "doc" }).ok).toBe(false);
    expect(parseTabContent("{not json").ok).toBe(false);
    expect(parseTabContent("null").ok).toBe(false);
    expect(parseTabContent("[]").ok).toBe(false);
    expect(parseTabContent(JSON.stringify({ type: "paragraph" })).ok).toBe(false);
  });

  it("rejects oversized content", () => {
    const big = JSON.stringify({ type: "doc", content: [{ type: "text", text: "a".repeat(4 * 1024 * 1024) }] });
    expect(parseTabContent(big).ok).toBe(false);
  });
});
