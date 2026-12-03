import { describe, it, expect } from "vitest";
import {
  validateRegistration,
  presentClient,
  impersonatesKnownApp,
  redirectKind,
} from "@/lib/oauth";
import { nonceKey } from "@/lib/single-use";

// Pins the fixes from the second attack simulation (docs/reviews/2026-12-03-code-review.md).

describe("OAuth client identity (consent phishing)", () => {
  it("refuses a self-registered client that borrows a known name for a foreign web host", () => {
    const r = validateRegistration({
      client_name: "Claude",
      redirect_uris: ["https://evil.test/callback"],
    });
    expect(r.ok).toBe(false);
    expect(
      validateRegistration({ client_name: "ChatGPT Plus", redirect_uris: ["https://x.test/cb"] }).ok
    ).toBe(false);
    expect(
      validateRegistration({ client_name: "Dealbeam Sync", redirect_uris: ["https://x.test/cb"] }).ok
    ).toBe(false);
  });

  it("still lets the real hosts and local apps use those names", () => {
    expect(
      validateRegistration({
        client_name: "Claude",
        redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
      }).ok
    ).toBe(true);
    expect(
      validateRegistration({
        client_name: "Claude Code",
        redirect_uris: ["http://localhost:33418/callback"],
      }).ok
    ).toBe(true);
    expect(
      validateRegistration({ client_name: "Acme CRM", redirect_uris: ["https://acme.test/cb"] }).ok
    ).toBe(true);
  });

  it("names the app after its redirect host, not its self-declared name", () => {
    expect(presentClient("Totally Legit", "https://claude.ai/api/mcp/auth_callback")).toMatchObject({
      displayName: "Claude",
      verified: true,
    });
    expect(presentClient("Claude", "https://evil.test/cb")).toMatchObject({
      displayName: "Unverified app",
      verified: false,
      kind: "web",
      host: "evil.test",
    });
    expect(presentClient("Acme CRM", "https://acme.test/cb")).toMatchObject({
      displayName: "Acme CRM",
      verified: false,
    });
    expect(redirectKind("http://127.0.0.1:5000/cb").kind).toBe("local");
    expect(redirectKind("https://claude.ai.evil.test/cb").kind).toBe("web");
    expect(impersonatesKnownApp("anthropic helper", ["https://claude.ai/x", "https://evil.test/x"])).toBe(true);
  });
});

describe("single-use markers", () => {
  it("hash the raw value and keep kinds apart", () => {
    const a = nonceKey("share", "tok");
    expect(a).toMatch(/^share:[0-9a-f]{64}$/);
    expect(a).not.toContain("tok");
    expect(nonceKey("signout", "tok")).not.toBe(a);
  });
});
