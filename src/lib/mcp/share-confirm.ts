/**
 * Human-in-the-loop for MCP `share_page` emails.
 *
 * Emailing a tracked link to an address the seller never shared with before
 * is the one MCP action that sends workspace content outside the tenant. A
 * prompt-injected assistant (instructions planted in a visitor-written name,
 * an imported document, a web page the assistant read) could otherwise send
 * a deal room to an attacker in one call. So the first call only previews:
 * it returns the new recipients and a short-lived token bound to the caller,
 * the page and the exact recipient set; emails go out only when a second
 * call echoes that token, which the assistant is told to do after the user
 * confirms. The token is an HMAC (stateless): a different recipient list,
 * page or user, or a token older than CONFIRM_TTL_MS, does not verify.
 */
import { createHmac, timingSafeEqual } from "crypto";

export const SHARE_CONFIRM_TTL_MS = 10 * 60 * 1000;

function canonicalRecipients(emails: readonly string[]): string {
  return [...new Set(emails.map((e) => e.trim().toLowerCase()))].sort().join(",");
}

function mac(secret: string, userId: string, pageId: string, emails: readonly string[], exp: number) {
  return createHmac("sha256", secret)
    .update(`mcp-share-confirm:v1:${userId}:${pageId}:${exp}:${canonicalRecipients(emails)}`)
    .digest("hex");
}

export function signShareConfirm(
  secret: string,
  userId: string,
  pageId: string,
  emails: readonly string[],
  now = Date.now()
): string {
  const exp = now + SHARE_CONFIRM_TTL_MS;
  return `${exp}.${mac(secret, userId, pageId, emails, exp)}`;
}

export function verifyShareConfirm(
  token: string | null | undefined,
  secret: string,
  userId: string,
  pageId: string,
  emails: readonly string[],
  now = Date.now()
): boolean {
  if (!token) return false;
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(token);
  if (!m) return false;
  const exp = Number(m[1]);
  if (!Number.isFinite(exp) || exp < now || exp > now + SHARE_CONFIRM_TTL_MS) return false;
  const expected = Buffer.from(mac(secret, userId, pageId, emails, exp), "hex");
  const given = Buffer.from(m[2], "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
