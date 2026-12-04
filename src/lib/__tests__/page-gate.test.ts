import { describe, it, expect, vi, beforeEach } from "vitest";

// The buyer gates decide who sees a password- or email-protected page. A bug
// here leaks a seller's proposal, so the cookie format and the "cookie must
// be a real contact token" rule are pinned down.

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { pageContact: { findUnique: vi.fn() } },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import {
  PAGE_AUTH_TTL_MS,
  buyerGateState,
  signGatePass,
  verifyGatePass,
  signPageAuthToken,
  verifyPageAuthToken,
  validRefToken,
} from "@/lib/page-gate";

const SECRET = "test-secret";
const HASH = "$2b$10$abcdefghijklmnopqrstuv";
const NOW = 1_700_000_000_000;

function jar(values: Record<string, string>) {
  return { get: (name: string) => (name in values ? { value: values[name] } : undefined) };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.AUTH_SECRET = SECRET;
});

describe("page password token", () => {
  it("round-trips for the same page and password", () => {
    const t = signPageAuthToken("p1", HASH, SECRET, NOW);
    expect(verifyPageAuthToken(t, "p1", HASH, SECRET, NOW + 1000)).toBe(true);
  });

  it("expires server-side after the TTL, whatever the cookie lifetime", () => {
    const t = signPageAuthToken("p1", HASH, SECRET, NOW);
    expect(verifyPageAuthToken(t, "p1", HASH, SECRET, NOW + PAGE_AUTH_TTL_MS + 1)).toBe(false);
  });

  it("rejects another page, a changed password, or a forged expiry", () => {
    const t = signPageAuthToken("p1", HASH, SECRET, NOW);
    expect(verifyPageAuthToken(t, "p2", HASH, SECRET, NOW)).toBe(false);
    expect(verifyPageAuthToken(t, "p1", HASH + "x", SECRET, NOW)).toBe(false);
    const [, sig] = t.split(".");
    expect(verifyPageAuthToken(`${NOW + 10 * PAGE_AUTH_TTL_MS}.${sig}`, "p1", HASH, SECRET, NOW)).toBe(false);
  });

  it("rejects malformed and legacy (no-expiry) tokens", () => {
    for (const bad of [undefined, "", "abc", ".abc", "12.", "x.y", "a".repeat(64)]) {
      expect(verifyPageAuthToken(bad, "p1", HASH, SECRET, NOW)).toBe(false);
    }
  });
});

describe("validRefToken", () => {
  it("accepts only a contact token that belongs to this page", async () => {
    prismaMock.pageContact.findUnique.mockResolvedValue({ pageId: "p1" });
    expect(await validRefToken("p1", jar({ db_ref_p1: "tok" }))).toBe("tok");

    prismaMock.pageContact.findUnique.mockResolvedValue({ pageId: "other" });
    expect(await validRefToken("p1", jar({ db_ref_p1: "tok" }))).toBeNull();

    prismaMock.pageContact.findUnique.mockResolvedValue(null);
    expect(await validRefToken("p1", jar({ db_ref_p1: "made-up" }))).toBeNull();
  });

  it("honours the legacy sr_ cookie name", async () => {
    prismaMock.pageContact.findUnique.mockResolvedValue({ pageId: "p1" });
    expect(await validRefToken("p1", jar({ sr_ref_p1: "old" }))).toBe("old");
  });

  it("does not hit the DB without a cookie", async () => {
    expect(await validRefToken("p1", jar({}))).toBeNull();
    expect(prismaMock.pageContact.findUnique).not.toHaveBeenCalled();
  });
});

describe("buyerGateState", () => {
  it("an arbitrary ref cookie does not pass the email gate", async () => {
    prismaMock.pageContact.findUnique.mockResolvedValue(null);
    const s = await buyerGateState(
      { id: "p1", password: null, requireEmail: true },
      jar({ db_ref_p1: "anything" })
    );
    expect(s.emailOk).toBe(false);
  });

  it("an ungated page passes with no cookies", async () => {
    const s = await buyerGateState({ id: "p1", password: null, requireEmail: false }, jar({}));
    expect(s).toEqual({ emailOk: true, passwordOk: true, refToken: null });
  });

  it("password gate needs a valid signed cookie", async () => {
    const page = { id: "p1", password: HASH, requireEmail: false };
    expect((await buyerGateState(page, jar({}))).passwordOk).toBe(false);
    const ok = signPageAuthToken("p1", HASH, SECRET);
    expect((await buyerGateState(page, jar({ page_auth_p1: ok }))).passwordOk).toBe(true);
  });
});

describe("email gate pass", () => {
  it("passes the email gate without exposing any contact token", async () => {
    prismaMock.pageContact.findUnique.mockResolvedValue(null);
    const page = { id: "p1", password: null, requireEmail: true };
    const s = await buyerGateState(page, jar({ db_gate_p1: signGatePass("p1", SECRET) }));
    expect(s).toEqual({ emailOk: true, passwordOk: true, refToken: null });
  });

  it("is bound to the page, the secret and its expiry", () => {
    const token = signGatePass("p1", SECRET, NOW);
    expect(verifyGatePass(token, "p1", SECRET, NOW + 1000)).toBe(true);
    expect(verifyGatePass(token, "p2", SECRET, NOW + 1000)).toBe(false);
    expect(verifyGatePass(token, "p1", "other", NOW + 1000)).toBe(false);
    expect(verifyGatePass(token, "p1", SECRET, NOW + 31 * 24 * 3600 * 1000)).toBe(false);
    expect(verifyGatePass("1.abc", "p1", SECRET, 0)).toBe(false);
  });

  it("can't be swapped with a page-password cookie", () => {
    const pw = signPageAuthToken("p1", HASH, SECRET, NOW);
    expect(verifyGatePass(pw, "p1", SECRET, NOW + 1000)).toBe(false);
  });
});
