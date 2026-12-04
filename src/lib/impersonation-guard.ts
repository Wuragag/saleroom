import { NextResponse } from "next/server";

/** How long an impersonated session lasts, regardless of the JWT's lifetime. */
export const IMPERSONATION_SESSION_TTL_MS = 60 * 60 * 1000;

interface MaybeImpersonatedSession {
  user?: { impersonatedBy?: string | null } | null;
}

export function isImpersonating(session: MaybeImpersonatedSession | null | undefined): boolean {
  return Boolean(session?.user?.impersonatedBy);
}

/**
 * Actions that would give an impersonating admin access that outlives the
 * impersonation (or take over the account) are refused: changing the email
 * or password, minting API keys, approving OAuth connectors, deleting the
 * account. Returns the 403 to send, or null when the action may proceed.
 */
export function refuseWhileImpersonating(
  session: MaybeImpersonatedSession | null | undefined
): NextResponse | null {
  if (!isImpersonating(session)) return null;
  return NextResponse.json(
    {
      error: "Not available while impersonating a user.",
      code: "IMPERSONATION_FORBIDDEN",
    },
    { status: 403 }
  );
}
