import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { rateLimit } from "@/lib/rate-limit";
import { refuseWhileImpersonating } from "@/lib/impersonation-guard";
import { issueEmailVerification, pendingEmailChange } from "@/lib/email-verification";
import { sendEmailChangeNoticeEmail } from "@/lib/email";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Email changes check the current password: same budget as a password change.
const passwordCheckLimiter = rateLimit({ limit: 5, window: "15m", prefix: "account-password-check" });

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, lastName: true, email: true, avatarUrl: true, emailVerifiedAt: true },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const { emailVerifiedAt, ...rest } = user;
  return NextResponse.json({
    ...rest,
    emailVerified: Boolean(emailVerifiedAt),
    pendingEmail: await pendingEmailChange(session.user.id, user.email),
  });
}

/**
 * PUT /api/account/profile — { name?, lastName?, email?, currentPassword? }
 *
 * Name fields update immediately. An email change does NOT: it needs the
 * current password, and takes effect only when the new address clicks the
 * confirmation link (see /api/auth/verify-email). The old address is told.
 * Otherwise anyone holding a session could point the account at their own
 * inbox and take it over for good through "forgot password".
 */
export const PUT = withErrorHandler(async (request: Request) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = (await safeJson<Record<string, unknown>>(request)) ?? {};
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const name = str(body.name);
  const lastName = str(body.lastName);
  const email = str(body.email);
  const currentPassword = str(body.currentPassword);

  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, password: true },
  });
  if (!current) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const updateData: { name?: string; lastName?: string } = {};
  if (name !== undefined) updateData.name = name.trim().slice(0, 120);
  if (lastName !== undefined) updateData.lastName = lastName.trim().slice(0, 120);

  let pendingEmail: string | null = null;
  const requested = email?.trim().toLowerCase();
  if (email !== undefined && requested !== current.email) {
    const refused = refuseWhileImpersonating(session);
    if (refused) return refused;

    if (!requested) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }
    if (requested.length > 254 || !EMAIL_REGEX.test(requested)) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 }
      );
    }
    if (!current.password) {
      return NextResponse.json(
        { error: "Set a password before changing your email" },
        { status: 400 }
      );
    }
    const { success } = await passwordCheckLimiter.check(userId);
    if (!success) {
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 }
      );
    }
    if (!currentPassword || !(await bcrypt.compare(currentPassword, current.password))) {
      await passwordCheckLimiter.limit(userId);
      return NextResponse.json(
        { error: "Enter your current password to change your email", code: "PASSWORD_REQUIRED" },
        { status: 400 }
      );
    }
    const existing = await prisma.user.findUnique({
      where: { email: requested },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    await issueEmailVerification(userId, requested, "change");
    try {
      await sendEmailChangeNoticeEmail(current.email, requested);
    } catch (err) {
      console.error("[profile] email-change notice failed", err);
    }
    pendingEmail = requested;
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: updateData,
    select: { name: true, lastName: true, email: true, avatarUrl: true },
  });

  return NextResponse.json({ ...user, pendingEmail });
});
