/**
 * Two-factor authentication (TOTP + single-use recovery codes) on top of
 * lib/totp.ts and lib/secret-box.ts. SOC 2 CC6.1, ISO 27001 A.8.5.
 *
 * - The TOTP seed is sealed at rest (AES-256-GCM); a DB dump alone can't
 *   mint codes.
 * - Enrolment is two-step: "set up" stores a pending seed, the first valid
 *   code turns it on and returns 10 recovery codes (shown once, stored as
 *   SHA-256 hashes).
 * - Every accepted TOTP step is recorded with a compare-and-set, so a code
 *   can't be used twice, even by two concurrent sign-ins.
 * - A recovery code is consumed with a compare-and-set on the stored list.
 */
import { createHash, randomInt } from "crypto";
import { prisma } from "@/lib/prisma";
import { openSecretRotating, sealSecret } from "@/lib/secret-box";
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/lib/totp";
import { APP_NAME } from "@/lib/constants";

const SEED_PURPOSE = "user.mfaSecret";
export const RECOVERY_CODE_COUNT = 10;

const RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i

export function normalizeRecoveryCode(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(`mfa-recovery:v1:${normalizeRecoveryCode(code)}`).digest("hex");
}

/** 10 codes like `k7m2p-x9qr4`, ~50 bits each. */
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    // randomInt is uniform (rejection sampling); byte % 31 would favour some letters.
    const chars = Array.from({ length: 10 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join("");
    return `${chars.slice(0, 5)}-${chars.slice(5)}`;
  });
}

function parseHashes(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function recoveryCodesLeft(raw: string): number {
  return parseHashes(raw).length;
}

/** Looks like a recovery code rather than a 6-digit TOTP. */
export function isRecoveryCodeShape(code: string): boolean {
  return normalizeRecoveryCode(code).length === 10 && !/^\d+$/.test(code.trim());
}

export async function startMfaSetup(
  userId: string,
  email: string
): Promise<{ secret: string; otpauthUri: string }> {
  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: userId },
    data: { mfaPendingSecret: sealSecret(secret, SEED_PURPOSE) },
  });
  return { secret, otpauthUri: otpauthUri(APP_NAME, email, secret) };
}

/** Turn MFA on with the first valid code. Returns the recovery codes, or null. */
export async function confirmMfaSetup(userId: string, code: string): Promise<string[] | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { mfaPendingSecret: true, mfaEnabledAt: true },
  });
  if (!user?.mfaPendingSecret || user.mfaEnabledAt) return null;
  const secret = openSecretRotating(user.mfaPendingSecret, SEED_PURPOSE)?.plaintext;
  if (!secret) return null;
  const step = verifyTotp(secret, code, Date.now());
  if (step === null) return null;

  const codes = generateRecoveryCodes();
  const res = await prisma.user.updateMany({
    // Same pending seed still in place and not enabled meanwhile.
    where: { id: userId, mfaPendingSecret: user.mfaPendingSecret, mfaEnabledAt: null },
    data: {
      mfaSecret: user.mfaPendingSecret,
      mfaPendingSecret: null,
      mfaEnabledAt: new Date(),
      mfaLastStep: step,
      mfaRecoveryCodes: JSON.stringify(codes.map(hashRecoveryCode)),
    },
  });
  return res.count === 1 ? codes : null;
}

export type MfaMethod = "totp" | "recovery";

/**
 * Check a second factor for an enrolled user and consume it: the TOTP step
 * is recorded, a recovery code is removed. Null when it doesn't verify.
 */
export async function verifyAndConsumeMfa(userId: string, code: string): Promise<MfaMethod | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { mfaSecret: true, mfaEnabledAt: true, mfaLastStep: true, mfaRecoveryCodes: true },
  });
  if (!user?.mfaEnabledAt || !user.mfaSecret) return null;

  if (isRecoveryCodeShape(code)) {
    const hash = hashRecoveryCode(code);
    const hashes = parseHashes(user.mfaRecoveryCodes);
    if (!hashes.includes(hash)) return null;
    const res = await prisma.user.updateMany({
      where: { id: userId, mfaRecoveryCodes: user.mfaRecoveryCodes },
      data: { mfaRecoveryCodes: JSON.stringify(hashes.filter((h) => h !== hash)) },
    });
    return res.count === 1 ? "recovery" : null;
  }

  const opened = openSecretRotating(user.mfaSecret, SEED_PURPOSE);
  if (!opened) {
    console.error("[mfa] stored seed could not be opened (key changed?) for user", userId);
    return null;
  }
  const step = verifyTotp(opened.plaintext, code, Date.now(), user.mfaLastStep);
  if (step === null) return null;
  const res = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }],
    },
    data: {
      mfaLastStep: step,
      // Opened with a previous key: move it to the current one.
      ...(opened.stale ? { mfaSecret: sealSecret(opened.plaintext, SEED_PURPOSE) } : {}),
    },
  });
  return res.count === 1 ? "totp" : null;
}

export async function disableMfa(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      mfaSecret: null,
      mfaPendingSecret: null,
      mfaEnabledAt: null,
      mfaLastStep: null,
      mfaRecoveryCodes: "[]",
    },
  });
}

export async function regenerateRecoveryCodes(userId: string): Promise<string[]> {
  const codes = generateRecoveryCodes();
  await prisma.user.update({
    where: { id: userId },
    data: { mfaRecoveryCodes: JSON.stringify(codes.map(hashRecoveryCode)) },
  });
  return codes;
}
