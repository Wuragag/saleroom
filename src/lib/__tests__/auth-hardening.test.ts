import { describe, it, expect } from "vitest";
import { generateToken, hashToken, isWellFormedToken } from "@/lib/auth-tokens";
import { escapeHtml } from "@/lib/email";
import { isPaidSubscription, needsDeletionConsent } from "@/lib/team-membership";
import { isImpersonating, refuseWhileImpersonating } from "@/lib/impersonation-guard";

describe("auth tokens", () => {
  it("generates 256-bit hex tokens and stores only a stable SHA-256", () => {
    const t = generateToken();
    expect(isWellFormedToken(t)).toBe(true);
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t)).not.toBe(t);
    expect(hashToken(t)).toBe(hashToken(t));
    // Matches the digest the migration applied to existing rows in SQL:
    // encode(sha256(convert_to(token, 'UTF8')), 'hex').
    expect(hashToken("abc123")).toBe(
      "6ca13d52ca70c883e0f0bb101e425a89e8624de51db2d2392593af6a84118090"
    );
  });

  it("rejects malformed tokens before any lookup", () => {
    for (const bad of [undefined, null, 42, "", "abc", "G".repeat(64), { not: "" }]) {
      expect(isWellFormedToken(bad)).toBe(false);
    }
  });
});

describe("escapeHtml", () => {
  it("neutralises markup in user-controlled email fields", () => {
    expect(escapeHtml(`<a href="https://evil">Click</a> & 'x'`)).toBe(
      "&lt;a href=&quot;https://evil&quot;&gt;Click&lt;/a&gt; &amp; &#39;x&#39;"
    );
  });
});

describe("invite acceptance safety", () => {
  it("treats only live paid Stripe subscriptions as billable", () => {
    const sub = (plan: string, status: string, id: string | null = "sub_1") => ({
      plan, status, stripeSubscriptionId: id,
    });
    expect(isPaidSubscription(sub("PRO", "ACTIVE"))).toBe(true);
    expect(isPaidSubscription(sub("TEAM", "PAST_DUE"))).toBe(true);
    expect(isPaidSubscription(sub("PRO", "CANCELED"))).toBe(false);
    expect(isPaidSubscription(sub("FREE", "ACTIVE"))).toBe(false);
    expect(isPaidSubscription(sub("PRO", "ACTIVE", null))).toBe(false);
    expect(isPaidSubscription(null)).toBe(false);
  });

  it("asks for consent only when deletion would destroy content", () => {
    expect(needsDeletionConsent({ kind: "delete", teamId: "t", teamName: "n", pages: 0, deals: 0 })).toBe(false);
    expect(needsDeletionConsent({ kind: "delete", teamId: "t", teamName: "n", pages: 2, deals: 0 })).toBe(true);
    expect(needsDeletionConsent({ kind: "leave", teamId: "t", teamName: "n" })).toBe(false);
    expect(needsDeletionConsent({ kind: "none" })).toBe(false);
  });
});

describe("impersonation guard", () => {
  it("refuses sensitive actions only for impersonated sessions", () => {
    expect(isImpersonating({ user: { impersonatedBy: "admin-1" } })).toBe(true);
    expect(isImpersonating({ user: { impersonatedBy: null } })).toBe(false);
    expect(isImpersonating(null)).toBe(false);
    expect(refuseWhileImpersonating({ user: {} })).toBeNull();
    expect(refuseWhileImpersonating({ user: { impersonatedBy: "a" } })?.status).toBe(403);
  });
});
