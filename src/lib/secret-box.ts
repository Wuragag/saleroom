/**
 * Authenticated encryption for small secrets stored in the database (TOTP
 * seeds). AES-256-GCM with a random 96-bit IV; the stored form is
 * `v1.<iv>.<tag>.<ciphertext>` (base64url). A database dump alone doesn't
 * reveal the seeds: the key lives in the environment.
 *
 * Key: MFA_ENCRYPTION_KEY (32 bytes as 64 hex chars or base64) when set,
 * otherwise HKDF-SHA256 over AUTH_SECRET with a fixed purpose label, so a
 * deployment works without new configuration and the derived key is never
 * the auth secret itself. `purpose` is bound as additional authenticated
 * data, so a ciphertext can't be moved to another field.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";

const VERSION = "v1";

export function secretBoxKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const explicit = env.MFA_ENCRYPTION_KEY?.trim();
  if (explicit) {
    const key = /^[0-9a-f]{64}$/i.test(explicit)
      ? Buffer.from(explicit, "hex")
      : Buffer.from(explicit, "base64");
    if (key.length !== 32) throw new Error("MFA_ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64)");
    return key;
  }
  const secret = env.AUTH_SECRET || env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET or NEXTAUTH_SECRET must be set");
  return Buffer.from(hkdfSync("sha256", secret, "dealbeam-secret-box", "secret-box:v1", 32));
}

export function sealSecret(plaintext: string, purpose: string, key: Buffer = secretBoxKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(purpose));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

/** The plaintext, or null if the box is malformed, tampered or for another purpose/key. */
export function openSecret(box: string, purpose: string, key: Buffer = secretBoxKey()): string | null {
  const parts = box.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) return null;
  try {
    const [, iv, tag, ct] = parts;
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
