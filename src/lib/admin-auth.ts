import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

interface AdminAuthResult {
  authorized: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  session?: any;
  reason?: string;
}

/**
 * Verify that the current user is an admin.
 * Always re-reads isAdmin from DB (not JWT) so the check can't be spoofed
 * by a stale token. Admins must have two-factor authentication on: the
 * console can reset passwords and impersonate users, so a phished admin
 * password alone must not open it (SOC 2 CC6.1, ISO 27001 A.8.2 / A.8.5).
 * reason "mfa_required" tells the layout to send them to enrol.
 */
export async function requireAdmin(): Promise<AdminAuthResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { authorized: false, reason: "unauthenticated" };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isAdmin: true, mfaEnabledAt: true },
  });

  // An impersonated session never acts as an admin, whoever it belongs to.
  if (!user?.isAdmin || session.user.impersonatedBy) {
    return { authorized: false, reason: "forbidden" };
  }
  if (!user.mfaEnabledAt) {
    return { authorized: false, reason: "mfa_required" };
  }

  return { authorized: true, session };
}
