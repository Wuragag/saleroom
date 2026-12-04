import { createHash, randomBytes } from "crypto";

/**
 * Single-use secrets sent by email (password reset, team invite, email
 * verification). Only `hashToken(token)` is stored, so a database read —
 * a backup, a replica, an admin console — can't be turned into a working
 * link. 256 bits of entropy makes an unsalted SHA-256 safe here (these are
 * not passwords: there is nothing to brute-force).
 */
export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Accept only the shape generateToken() produces before touching the DB. */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}
