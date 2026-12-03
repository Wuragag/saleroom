/**
 * Ending the access a password let anyone set up.
 *
 * Personal API keys and OAuth grants (the claude.ai / ChatGPT connectors)
 * outlive a session: someone who held a stolen session for a minute could
 * mint a key and keep reading the workspace after the owner changed their
 * password. So every password change or reset revokes both, and the user
 * reconnects the integrations they still want. Returns the operations to run
 * inside the caller's transaction, plus a counter for the audit trail.
 */
import { prisma } from "@/lib/prisma";

export function revokeDelegatedAccessOps(userId: string, now: Date = new Date()) {
  return [
    prisma.apiKey.deleteMany({ where: { userId } }),
    prisma.oAuthToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ] as const;
}

/** Revoke every API key and OAuth grant of the user; counts for the audit log. */
export async function revokeDelegatedAccess(
  userId: string
): Promise<{ apiKeys: number; oauthTokens: number }> {
  const [keys, tokens] = await prisma.$transaction([...revokeDelegatedAccessOps(userId)]);
  return { apiKeys: keys.count, oauthTokens: tokens.count };
}
