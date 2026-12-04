import { describe, it, expect } from "vitest";
import { safeCallbackPath } from "@/lib/safe-redirect";

describe("safeCallbackPath", () => {
  it("keeps same-site paths, with query and hash", () => {
    expect(safeCallbackPath("/dashboard")).toBe("/dashboard");
    expect(safeCallbackPath("/invite/abc?x=1#y")).toBe("/invite/abc?x=1#y");
    expect(safeCallbackPath("/oauth/authorize?client_id=c&redirect_uri=https%3A%2F%2Fa.b")).toBe(
      "/oauth/authorize?client_id=c&redirect_uri=https%3A%2F%2Fa.b"
    );
  });

  it("rejects anything that resolves off-site", () => {
    for (const bad of [
      "//evil.com",
      "/\\evil.com",
      "/\\/evil.com",
      "\\\\evil.com",
      "/\t/evil.com",
      "/\n/evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "evil.com",
      "",
    ]) {
      expect(safeCallbackPath(bad), JSON.stringify(bad)).toBe("/");
    }
  });

  it("falls back for missing input", () => {
    expect(safeCallbackPath(null)).toBe("/");
    expect(safeCallbackPath(undefined, "/dashboard")).toBe("/dashboard");
  });
});
