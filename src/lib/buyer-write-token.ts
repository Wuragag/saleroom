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

const LABEL = "buyer-session-write:v1";

export function signBuyerWriteToken(sessionId: string, secret: string): string {
  return createHmac("sha256", secret).update(`${LABEL}:${sessionId}`).digest("hex");
}

export function verifyBuyerWriteToken(
  sessionId: string,
  token: string | null | undefined,
  secret: string
): boolean {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return false;
  const expected = Buffer.from(signBuyerWriteToken(sessionId, secret), "hex");
  const given = Buffer.from(token, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
