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
 *
 * Rotation: rotating AUTH_SECRET (the usual "sign everyone out" move) would
 * otherwise orphan every enrolled authenticator. openSecret also tries the
 * previous keys — MFA_ENCRYPTION_KEY_PREVIOUS, a key derived from
 * AUTH_SECRET_PREVIOUS, and, once MFA_ENCRYPTION_KEY is introduced, the key
 * derived from AUTH_SECRET — and callers re-seal under the current key.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";

const VERSION = "v1";

function explicitKey(raw: string | undefined, name: string): Buffer | null {
  const v = raw?.trim();
  if (!v) return null;
  const key = /^[0-9a-f]{64}$/i.test(v) ? Buffer.from(v, "hex") : Buffer.from(v, "base64");
  if (key.length !== 32) throw new Error(`${name} must be 32 bytes (64 hex chars or base64)`);
  return key;
}

function derivedKey(secret: string | undefined): Buffer | null {
  return secret ? Buffer.from(hkdfSync("sha256", secret, "dealbeam-secret-box", "secret-box:v1", 32)) : null;
}

export function secretBoxKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const key = explicitKey(env.MFA_ENCRYPTION_KEY, "MFA_ENCRYPTION_KEY") ?? derivedKey(env.AUTH_SECRET || env.NEXTAUTH_SECRET);
  if (!key) throw new Error("AUTH_SECRET or NEXTAUTH_SECRET must be set");
  return key;
}

/** The current key first, then every previous key still configured. */
export function secretBoxKeys(env: NodeJS.ProcessEnv = process.env): Buffer[] {
  const keys = [
    secretBoxKey(env),
    explicitKey(env.MFA_ENCRYPTION_KEY_PREVIOUS, "MFA_ENCRYPTION_KEY_PREVIOUS"),
    env.MFA_ENCRYPTION_KEY?.trim() ? derivedKey(env.AUTH_SECRET || env.NEXTAUTH_SECRET) : null,
    derivedKey(env.AUTH_SECRET_PREVIOUS),
  ].filter((k): k is Buffer => !!k);
  return keys.filter((k, i) => keys.findIndex((o) => o.equals(k)) === i);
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
  return openWith(box, purpose, key);
}

/**
 * Open with the current key or any previous one. `stale` means a previous
 * key opened it: re-seal with sealSecret so the old key can be retired.
 */
export function openSecretRotating(
  box: string,
  purpose: string,
  keys: Buffer[] = secretBoxKeys()
): { plaintext: string; stale: boolean } | null {
  for (let i = 0; i < keys.length; i++) {
    const plaintext = openWith(box, purpose, keys[i]);
    if (plaintext !== null) return { plaintext, stale: i > 0 };
  }
  return null;
}

function openWith(box: string, purpose: string, key: Buffer): string | null {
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
