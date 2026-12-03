import { describe, expect, it } from "vitest";
import {
  blobStoreHost,
  isSafeLinkUrl,
  isTrustedBlobUrl,
  normalizeLinkUrl,
  normalizePageUpdate,
  validatePageUpdate,
} from "../page-update-input";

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

describe("blob store pinning", () => {
  it("derives our store host from the read-write token", () => {
    expect(blobStoreHost("vercel_blob_rw_AbC123_secretpart")).toBe("abc123.public.blob.vercel-storage.com");
    expect(blobStoreHost(undefined)).toBeNull();
    expect(blobStoreHost("garbage")).toBeNull();
  });

  it("accepts only our store when one is configured", () => {
    const ours = "abc123.public.blob.vercel-storage.com";
    expect(isTrustedBlobUrl(BLOB, ours)).toBe(true);
    expect(isTrustedBlobUrl("https://othertenant.public.blob.vercel-storage.com/x.png", ours)).toBe(false);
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

describe("normalizePageUpdate", () => {
  const links = (arr: unknown[]) => JSON.stringify(arr);

  it("prefixes scheme-less link URLs and keeps real schemes", () => {
    expect(normalizeLinkUrl("acme.com/demo")).toBe("https://acme.com/demo");
    expect(normalizeLinkUrl("  https://a.co ")).toBe("https://a.co");
    expect(normalizeLinkUrl("mailto:a@b.co")).toBe("mailto:a@b.co");
    expect(normalizeLinkUrl("javascript:alert(1)")).toBe("javascript:alert(1)");
    expect(normalizeLinkUrl("")).toBe("");
  });

  it("turns harmless editor values into valid ones", () => {
    const body = normalizePageUpdate({
      title: "x".repeat(500),
      tags: JSON.stringify(["  q3 ", "t".repeat(80), "q3"]),
      links: links([{ id: "l1", label: "L".repeat(200), url: "acme.com" }]),
    });
    expect((body.title as string).length).toBe(200);
    expect(JSON.parse(body.tags as string)).toEqual(["q3", "t".repeat(50)]);
    expect(JSON.parse(body.links as string)[0]).toMatchObject({ label: "L".repeat(80), url: "https://acme.com" });
    expect(validatePageUpdate(body, current).ok).toBe(true);
  });

  it("still refuses unsafe schemes and wrong types after normalising", () => {
    const evil = normalizePageUpdate({ links: links([{ id: "l", label: "x", url: "javascript:alert(1)" }]) });
    expect(validatePageUpdate(evil, current).ok).toBe(false);
    expect(validatePageUpdate(normalizePageUpdate({ title: { $ne: "" } }), current).ok).toBe(false);
  });

  it("lets the stored links value through unchanged", () => {
    const stored = links([{ id: "l", label: "x", url: "javascript:void(0)" }]);
    expect(validatePageUpdate({ links: stored }, { ...current, links: stored }).ok).toBe(true);
  });
});
