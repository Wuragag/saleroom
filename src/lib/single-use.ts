/**
 * Single-use markers, kept in the `UsedImpersonationToken` table (a generic
 * nonce store despite its name: impersonation was its first user). Each
 * marker is a primary key, so a second insert of the same value collides
 * and the caller learns the token was already spent. The retention job
 * deletes rows whose `expiresAt` has passed (`api/cron/retention`), so
 * `expiresAt` must be at least the lifetime of whatever the marker guards.
 *
 * Markers are namespaced ("share:", "signout:") so one kind can never be
 * mistaken for another.
 */
import { createHash } from "crypto";
import { prisma } from "@/lib/prisma";

export type NonceKind = "share" | "signout";

/** Stored key for a marker: kind + SHA-256 of the raw value (never the value itself). */
export function nonceKey(kind: NonceKind, raw: string): string {
  return `${kind}:${createHash("sha256").update(raw).digest("hex")}`;
}

/**
 * Spend a marker. True the first time, false when it was already spent
 * (or the write failed, which callers treat the same way: fail closed).
 */
export async function consumeOnce(kind: NonceKind, raw: string, expiresAt: Date): Promise<boolean> {
  try {
    await prisma.usedImpersonationToken.create({
      data: { nonce: nonceKey(kind, raw), expiresAt },
    });
    return true;
  } catch {
    return false;
  }
}

/** Record a marker, ignoring an existing one (idempotent revocation). */
export async function markUsed(kind: NonceKind, raw: string, expiresAt: Date): Promise<void> {
  const nonce = nonceKey(kind, raw);
  await prisma.usedImpersonationToken.upsert({
    where: { nonce },
    create: { nonce, expiresAt },
    update: {},
  });
}

/** True when the marker has been recorded. */
export async function isUsed(kind: NonceKind, raw: string): Promise<boolean> {
  const row = await prisma.usedImpersonationToken.findUnique({
    where: { nonce: nonceKey(kind, raw) },
    select: { nonce: true },
  });
  return row !== null;
}
