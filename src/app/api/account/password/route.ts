import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { rateLimit } from "@/lib/rate-limit";
import { refuseWhileImpersonating } from "@/lib/impersonation-guard";
import { sendPasswordChangedEmail } from "@/lib/email";
import { checkPassword, passwordProblemMessage } from "@/lib/password-policy";
import { auditSession } from "@/lib/audit-log";
import { revokeDelegatedAccessOps } from "@/lib/credential-revocation";

// Failed current-password checks per user: a stolen session must not be a
// free oracle for guessing the account password.
const passwordCheckLimiter = rateLimit({ limit: 5, window: "15m", prefix: "account-password-check" });

/**
 * PUT /api/account/password — { currentPassword, newPassword }
 *
 * Bumps sessionVersion, which signs out every other session of the account,
 * and revokes the account's API keys and OAuth grants.
 * The client re-signs-in with the new password to keep its own session.
 */
export const PUT = withErrorHandler(async (request: Request) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const refused = refuseWhileImpersonating(session);
  if (refused) return refused;
  const userId = session.user.id;

  const body = await safeJson<{ currentPassword?: unknown; newPassword?: unknown }>(request);
  const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: "Current and new password are required" },
      { status: 400 }
    );
  }

  const problem = checkPassword(newPassword, session.user.email);
  if (problem) {
    return NextResponse.json({ error: passwordProblemMessage(problem) }, { status: 400 });
  }

  const { success } = await passwordCheckLimiter.check(userId);
  if (!success) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true, email: true },
  });

  if (!user?.password) {
    return NextResponse.json(
      { error: "No password set for this account" },
      { status: 400 }
    );
  }

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) {
    await passwordCheckLimiter.limit(userId);
    return NextResponse.json(
      { error: "Current password is incorrect" },
      { status: 400 }
    );
  }

  const hashed = await bcrypt.hash(newPassword, 12);
  // Also ends API keys and OAuth grants: a key minted from a stolen session
  // must not outlive the password change (lib/credential-revocation.ts).
  const [, keys, tokens] = await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { password: hashed, sessionVersion: { increment: 1 } },
    }),
    ...revokeDelegatedAccessOps(userId),
  ]);

  await auditSession(session, "auth.password_changed", request, {
    meta: { revokedApiKeys: keys.count, revokedOAuthTokens: tokens.count },
  });

  try {
    await sendPasswordChangedEmail(user.email);
  } catch (err) {
    console.error("[account/password] notice email failed", err);
  }

  return NextResponse.json({ ok: true, reauthenticate: true });
});
