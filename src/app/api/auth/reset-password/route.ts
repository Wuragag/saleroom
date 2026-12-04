import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { hashToken, isWellFormedToken } from "@/lib/auth-tokens";
import { sendPasswordChangedEmail } from "@/lib/email";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { checkPassword, passwordProblemMessage } from "@/lib/password-policy";
import { revokeDelegatedAccessOps } from "@/lib/credential-revocation";
import { recordAudit } from "@/lib/audit-log";

const limiter = rateLimit({ limit: 5, window: "60s", prefix: "reset-password" });

const INVALID = "Invalid or expired reset link. Please request a new one.";

export const POST = withErrorHandler(async (request: Request) => {
  // Rate limit: 5 reset attempts per minute per IP
  const ip = getClientIp(request);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429 }
    );
  }

  const body = await safeJson<{ token?: unknown; password?: unknown }>(request);
  const token = body?.token;
  const password = body?.password;

  if (typeof token !== "string" || typeof password !== "string" || !token || !password) {
    return NextResponse.json(
      { error: "Token and password are required" },
      { status: 400 }
    );
  }
  // Email-containment is checked below once the token names the account.
  const lengthProblem = checkPassword(password);
  if (lengthProblem) {
    return NextResponse.json({ error: passwordProblemMessage(lengthProblem) }, { status: 400 });
  }
  if (!isWellFormedToken(token)) {
    return NextResponse.json({ error: INVALID }, { status: 400 });
  }

  const tokenHash = hashToken(token);
  const resetToken = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!resetToken) {
    return NextResponse.json({ error: INVALID }, { status: 400 });
  }
  if (resetToken.expiresAt < new Date()) {
    await prisma.passwordResetToken.delete({ where: { tokenHash } });
    return NextResponse.json(
      { error: "This reset link has expired. Please request a new one." },
      { status: 400 }
    );
  }

  const emailProblem = checkPassword(password, resetToken.email);
  if (emailProblem) {
    return NextResponse.json({ error: passwordProblemMessage(emailProblem) }, { status: 400 });
  }

  const hashed = await bcrypt.hash(password, 12);
  const user = await prisma.user.findUnique({
    where: { email: resetToken.email },
    select: { id: true, emailVerifiedAt: true },
  });
  if (!user) {
    await prisma.passwordResetToken.delete({ where: { tokenHash } });
    return NextResponse.json({ error: INVALID }, { status: 400 });
  }

  // A reset is the "I may be compromised" path, so it ends everything the
  // old password let anyone hold: bumping sessionVersion invalidates every
  // signed-in session (within the recheck window), and the account's OAuth
  // grants (claude.ai / ChatGPT connectors) and personal API keys are revoked. Using the emailed
  // link also proves the user controls the address.
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashed,
        sessionVersion: { increment: 1 },
        ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }),
      },
    }),
    ...revokeDelegatedAccessOps(user.id),
    // Single-use: the token goes with the change.
    prisma.passwordResetToken.delete({ where: { tokenHash } }),
  ]);

  await recordAudit({
    actorId: user.id,
    actorEmail: resetToken.email,
    action: "auth.password_reset",
    request,
  });

  try {
    await sendPasswordChangedEmail(resetToken.email);
  } catch (err) {
    console.error("[reset-password] notice email failed", err);
  }

  return NextResponse.json({ ok: true });
});
