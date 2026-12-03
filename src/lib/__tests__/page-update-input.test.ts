import { describe, expect, it } from "vitest";
import { isSafeLinkUrl, isTrustedBlobUrl, validatePageUpdate } from "../page-update-input";

const BLOB = "https://abc123.public.blob.vercel-storage.com/logos/p1-x.png";
const current = { logoUrl: "data:image/png;base64,AAAA", coverImage: "" };
const ok = (body: Record<string, unknown>) => validatePageUpdate(body, current).ok;

describe("isTrustedBlobUrl", () => {
  it("accepts https URLs on the Blob store only", () => {
    expect(isTrustedBlobUrl(BLOB)).toBe(true);
    expect(isTrustedBlobUrl("http://abc.public.blob.vercel-storage.com/x.png")).toBe(false);
    expect(isTrustedBlobUrl("https://evil.example/x.png")).toBe(false);
    expect(isTrustedBlobUrl("https://public.blob.vercel-storage.com.evil.example/x.png")).toBe(false);
    expect(isTrustedBlobUrl("https://u:p@abc.public.blob.vercel-storage.com/x.png")).toBe(false);
    expect(isTrustedBlobUrl("javascript:alert(1)")).toBe(false);
    expect(isTrustedBlobUrl(42)).toBe(false);
  });
});

describe("isSafeLinkUrl", () => {
  it("allows web, mail and phone links only", () => {
    expect(isSafeLinkUrl("https://calendly.com/x")).toBe(true);
    expect(isSafeLinkUrl("mailto:a@b.co")).toBe(true);
    expect(isSafeLinkUrl("tel:+15551234")).toBe(true);
    expect(isSafeLinkUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLinkUrl("data:text/html,<script>")).toBe(false);
    expect(isSafeLinkUrl("not a url")).toBe(false);
  });
});

describe("validatePageUpdate", () => {
  it("accepts what the editor sends", () => {
    expect(ok({ title: "Q3 proposal", published: true, requireEmail: false })).toBe(true);
    expect(ok({ links: JSON.stringify([{ id: "l1", label: "Book", url: "https://cal.com/x" }]) })).toBe(true);
    expect(ok({ links: JSON.stringify([{ id: "l1", label: "", url: "" }]) })).toBe(true);
    expect(ok({ tags: JSON.stringify(["enterprise", "q3"]) })).toBe(true);
    expect(ok({ logoUrl: BLOB, coverImage: "" })).toBe(true);
    expect(ok({ password: "hunter22" })).toBe(true);
    expect(ok({ password: null })).toBe(true);
    expect(ok({ visibility: "PRIVATE" })).toBe(true);
  });

  it("lets an unchanged legacy image value through", () => {
    expect(ok({ logoUrl: current.logoUrl })).toBe(true);
  });

  it("rejects foreign image hosts", () => {
    expect(validatePageUpdate({ coverImage: "https://tracker.example/p.gif" }, current)).toMatchObject({
      ok: false,
      field: "coverImage",
    });
    expect(ok({ logoUrl: "data:image/svg+xml,<svg/>" })).toBe(false);
  });

  it("rejects unsafe or malformed links and tags", () => {
    expect(ok({ links: JSON.stringify([{ id: "l", label: "x", url: "javascript:alert(1)" }]) })).toBe(false);
    expect(ok({ links: [{ id: "l", label: "x", url: "https://a.co" }] })).toBe(false);
    expect(ok({ links: "{oops" })).toBe(false);
    expect(ok({ links: JSON.stringify(Array.from({ length: 21 }, (_, i) => ({ id: `${i}`, label: "", url: "" }))) })).toBe(false);
    expect(ok({ tags: JSON.stringify([{ evil: true }]) })).toBe(false);
  });

  it("rejects wrong types and bad slugs", () => {
    expect(ok({ title: { $ne: "" } })).toBe(false);
    expect(ok({ published: "yes" })).toBe(false);
    expect(ok({ visibility: "PUBLIC" })).toBe(false);
    expect(ok({ password: 12345678 })).toBe(false);
    expect(ok({ slug: "../admin" })).toBe(false);
    expect(ok({ slug: "Has Spaces" })).toBe(false);
    expect(ok({ slug: "ab" })).toBe(false);
    expect(ok({ slug: "q3-proposal-ab12" })).toBe(true);
  });
});
