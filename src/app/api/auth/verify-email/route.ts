import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { hashToken, isWellFormedToken } from "@/lib/auth-tokens";
import { withErrorHandler } from "@/lib/api-error";
import { recordAudit } from "@/lib/audit-log";

const limiter = rateLimit({ limit: 20, window: "60s", prefix: "verify-email" });

/**
 * GET /api/auth/verify-email?token=… — the link in a verification email.
 *
 * - Token for the account's current address: marks it verified.
 * - Token for a different address (an email change): this is the moment the
 *   change takes effect — only someone who can read the new inbox can make
 *   it. The change also bumps sessionVersion, signing out every session, and
 *   drops reset links issued to the old address.
 */
export const GET = withErrorHandler(async (req: NextRequest) => {
  const to = (path: string) => NextResponse.redirect(new URL(path, req.url));

  const { success } = await limiter.limit(getClientIp(req));
  if (!success) return to("/settings?verify=rate-limited");

  const token = req.nextUrl.searchParams.get("token");
  if (!isWellFormedToken(token)) return to("/settings?verify=invalid");

  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, email: true, emailVerifiedAt: true } } },
  });
  if (!record || record.expiresAt < new Date()) {
    if (record) await prisma.emailVerificationToken.delete({ where: { id: record.id } });
    return to("/settings?verify=invalid");
  }

  const { user } = record;

  if (record.email === user.email) {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
      }),
      prisma.emailVerificationToken.deleteMany({ where: { userId: user.id } }),
    ]);
    return to("/settings?verify=ok");
  }

  // Email change. The address may have been registered since the request.
  const taken = await prisma.user.findUnique({
    where: { email: record.email },
    select: { id: true },
  });
  if (taken) {
    await prisma.emailVerificationToken.delete({ where: { id: record.id } });
    return to("/settings?verify=taken");
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        email: record.email,
        emailVerifiedAt: new Date(),
        sessionVersion: { increment: 1 },
      },
    }),
    prisma.emailVerificationToken.deleteMany({ where: { userId: user.id } }),
    prisma.passwordResetToken.deleteMany({ where: { email: user.email } }),
  ]);
  await recordAudit({
    actorId: user.id,
    actorEmail: record.email,
    action: "auth.email_changed",
    request: req,
    meta: { from: user.email, to: record.email },
  });
  return to("/auth/signin?emailChanged=1");
});
