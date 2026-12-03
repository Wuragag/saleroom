import { createHmac, timingSafeEqual } from "crypto";

/**
 * Write capability for a buyer analytics session.
 *
 * The buyer write endpoints (heartbeat PATCH, event batches, replay chunks)
 * are public, so knowing a session id used to be enough to write to it. Ids
 * are cuids, not secrets: they appear in the seller's analytics UI and in
 * URLs. Anyone holding one could inflate a session's duration/score or write
 * replay chunks into someone else's session.
 *
 * POST /api/buyer/session now returns a token bound to the session id (an
 * HMAC under the server secret, so it is stateless), and every write must
 * present it in the `x-buyer-token` header.
 */

export const BUYER_WRITE_TOKEN_HEADER = "x-buyer-token";

/**
 * What a token may write to. The scope is part of the MAC, so a token for a
 * buyer session can't be replayed against a page view with the same id.
 * The same scheme covers the lightweight page-view layer
 * (PATCH /api/analytics/view/[viewId]).
 */
export type WriteTokenScope = "buyer-session" | "page-view";

const LABELS: Record<WriteTokenScope, string> = {
  "buyer-session": "buyer-session-write:v1",
  "page-view": "page-view-write:v1",
};

export function signWriteToken(scope: WriteTokenScope, id: string, secret: string): string {
  return createHmac("sha256", secret).update(`${LABELS[scope]}:${id}`).digest("hex");
}

export function verifyWriteToken(
  scope: WriteTokenScope,
  id: string,
  token: string | null | undefined,
  secret: string
): boolean {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return false;
  const expected = Buffer.from(signWriteToken(scope, id, secret), "hex");
  const given = Buffer.from(token, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function signBuyerWriteToken(sessionId: string, secret: string): string {
  return signWriteToken("buyer-session", sessionId, secret);
}

export function verifyBuyerWriteToken(
  sessionId: string,
  token: string | null | undefined,
  secret: string
): boolean {
  return verifyWriteToken("buyer-session", sessionId, token, secret);
}
