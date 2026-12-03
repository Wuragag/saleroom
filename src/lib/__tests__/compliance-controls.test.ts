import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { base32Decode, base32Encode, hotp, otpauthUri, totpCode, verifyTotp } from "../totp";
import { openSecret, openSecretRotating, sealSecret, secretBoxKey, secretBoxKeys } from "../secret-box";
import { checkPassword, PASSWORD_MIN_LENGTH } from "../password-policy";
import { retentionCutoffs, RETENTION_DAYS } from "../retention";
import { sessionPastAbsoluteLifetime, SESSION_ABSOLUTE_MAX_MS } from "../session-policy";
import { redactMeta } from "../audit-log";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  isRecoveryCodeShape,
  recoveryCodesLeft,
} from "../mfa";

// RFC 6238 appendix B seed for SHA-1: ASCII "12345678901234567890".
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP (RFC 6238)", () => {
  it("matches the RFC test vectors (last 6 digits)", () => {
    expect(totpCode(RFC_SECRET, 59_000)).toBe("287082");
    expect(totpCode(RFC_SECRET, 1_111_111_109_000)).toBe("081804");
    expect(totpCode(RFC_SECRET, 1_234_567_890_000)).toBe("005924");
    expect(totpCode(RFC_SECRET, 2_000_000_000_000)).toBe("279037");
  });

  it("matches the RFC 4226 HOTP vectors", () => {
    const key = Buffer.from("12345678901234567890");
    expect(hotp(key, 0)).toBe("755224");
    expect(hotp(key, 9)).toBe("520489");
  });

  it("round-trips base32", () => {
    const buf = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base32Decode(base32Encode(buf))).toEqual(buf);
    expect(base32Decode("not base32!")).toBeNull();
  });

  it("accepts ±1 step of drift and refuses replays", () => {
    const now = 1_700_000_000_000;
    const code = totpCode(RFC_SECRET, now);
    const step = verifyTotp(RFC_SECRET, code, now);
    expect(step).not.toBeNull();
    expect(verifyTotp(RFC_SECRET, code, now + 30_000)).toBe(step);
    expect(verifyTotp(RFC_SECRET, code, now + 90_000)).toBeNull();
    // Already used this step → refused.
    expect(verifyTotp(RFC_SECRET, code, now, step)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "12345", now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "abcdef", now)).toBeNull();
  });

  it("builds an otpauth URI", () => {
    const uri = otpauthUri("Dealbeam", "a@b.co", "ABC");
    expect(uri.startsWith("otpauth://totp/Dealbeam%3Aa%40b.co?")).toBe(true);
    expect(uri).toContain("secret=ABC");
  });
});

describe("secret box", () => {
  const key = secretBoxKey({ AUTH_SECRET: "test-secret" } as unknown as NodeJS.ProcessEnv);

  it("round-trips and binds the purpose", () => {
    const box = sealSecret("JBSWY3DPEHPK3PXP", "user.mfaSecret", key);
    expect(box).not.toContain("JBSWY3DPEHPK3PXP");
    expect(openSecret(box, "user.mfaSecret", key)).toBe("JBSWY3DPEHPK3PXP");
    expect(openSecret(box, "other.field", key)).toBeNull();
  });

  it("rejects tampering and the wrong key", () => {
    const box = sealSecret("s", "p", key);
    const parts = box.split(".");
    const flipped = [...parts.slice(0, 3), Buffer.from("x").toString("base64url")].join(".");
    expect(openSecret(flipped, "p", key)).toBeNull();
    const other = secretBoxKey({ AUTH_SECRET: "another" } as unknown as NodeJS.ProcessEnv);
    expect(openSecret(box, "p", other)).toBeNull();
    expect(openSecret("garbage", "p", key)).toBeNull();
  });

  it("still opens seeds after AUTH_SECRET rotation or a new MFA_ENCRYPTION_KEY, flagged stale", () => {
    const env = (v: Record<string, string>) => v as unknown as NodeJS.ProcessEnv;
    const box = sealSecret("seed", "p", key);
    const rotated = secretBoxKeys(env({ AUTH_SECRET: "new-secret", AUTH_SECRET_PREVIOUS: "test-secret" }));
    expect(openSecretRotating(box, "p", rotated)).toEqual({ plaintext: "seed", stale: true });
    const explicit = secretBoxKeys(env({ AUTH_SECRET: "test-secret", MFA_ENCRYPTION_KEY: "ab".repeat(32) }));
    expect(openSecretRotating(box, "p", explicit)).toEqual({ plaintext: "seed", stale: true });
    const fresh = sealSecret("seed", "p", explicit[0]);
    expect(openSecretRotating(fresh, "p", explicit)).toEqual({ plaintext: "seed", stale: false });
    expect(openSecretRotating(box, "p", secretBoxKeys(env({ AUTH_SECRET: "unrelated" })))).toBeNull();
  });

  it("uses MFA_ENCRYPTION_KEY when set and validates its length", () => {
    const hex = "ab".repeat(32);
    expect(secretBoxKey({ MFA_ENCRYPTION_KEY: hex } as unknown as NodeJS.ProcessEnv).toString("hex")).toBe(hex);
    expect(() => secretBoxKey({ MFA_ENCRYPTION_KEY: "short" } as unknown as NodeJS.ProcessEnv)).toThrow();
  });
});

describe("password policy", () => {
  it("enforces length, the blocklist and email containment", () => {
    expect(checkPassword("a".repeat(PASSWORD_MIN_LENGTH - 1))).toBe("too_short");
    expect(checkPassword("x".repeat(201))).toBe("too_long");
    expect(checkPassword("Password123")).toBe("common");
    expect(checkPassword("zzzzzzzzzzzz")).toBe("common");
    expect(checkPassword("johnsmith-2026!", "JohnSmith@acme.com")).toBe("contains_email");
    expect(checkPassword("correct horse battery", "john@acme.com")).toBeNull();
  });
});

describe("retention schedule", () => {
  it("computes cutoffs from the documented periods", () => {
    const now = new Date("2026-12-03T00:00:00Z");
    const c = retentionCutoffs(now);
    const days = (d: Date) => Math.round((now.getTime() - d.getTime()) / 86_400_000);
    expect(days(c.sessionRecordings)).toBe(RETENTION_DAYS.sessionRecordings);
    expect(days(c.buyerAnalytics)).toBe(730);
    expect(days(c.auditLog)).toBeGreaterThanOrEqual(365);
    expect(c.expiredTokens).toEqual(now);
  });
});

describe("session policy", () => {
  it("ends sessions past the absolute lifetime only", () => {
    const now = 10 * SESSION_ABSOLUTE_MAX_MS;
    expect(sessionPastAbsoluteLifetime(now - SESSION_ABSOLUTE_MAX_MS - 1, now)).toBe(true);
    expect(sessionPastAbsoluteLifetime(now - 1000, now)).toBe(false);
    expect(sessionPastAbsoluteLifetime(undefined, now)).toBe(false);
  });
});

describe("audit meta redaction", () => {
  it("never stores secrets", () => {
    expect(redactMeta({ password: "x", newPassword: "y", token: "t", keyId: "k1", name: "n" })).toEqual({
      password: "[redacted]",
      newPassword: "[redacted]",
      token: "[redacted]",
      keyId: "k1",
      name: "n",
    });
  });
});

describe("MFA recovery codes", () => {
  it("are unique, readable and hash case/format-insensitively", () => {
    const codes = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) {
      expect(c).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
      expect(isRecoveryCodeShape(c)).toBe(true);
    }
    expect(hashRecoveryCode(codes[0])).toBe(hashRecoveryCode(codes[0].toUpperCase().replace("-", " ")));
    expect(isRecoveryCodeShape("123456")).toBe(false);
    expect(recoveryCodesLeft(JSON.stringify(["a", "b"]))).toBe(2);
    expect(recoveryCodesLeft("bad")).toBe(0);
  });
});
