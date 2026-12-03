import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendPasswordResetEmail } from "@/lib/email";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { generateToken, hashToken } from "@/lib/auth-tokens";
import { withErrorHandler, safeJson } from "@/lib/api-error";

const limiter = rateLimit({ limit: 3, window: "60s", prefix: "forgot-password" });

export const POST = withErrorHandler(async (request: Request) => {
  // Rate limit: 3 password-reset requests per minute per IP
  const ip = getClientIp(request);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429 }
    );
  }

  const body = await safeJson<{ email?: unknown }>(request);
  if (typeof body?.email !== "string" || !body.email.trim()) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }
  // Normalize email to match how signup stores it
  const email = body.email.toLowerCase().trim();

  // The response is identical, and returned in the same time, whether or not
  // the account exists: all the work happens after the response is sent, so
  // neither the body nor the latency reveals which emails are registered.
  after(async () => {
    try {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (!user) return;

      // Only the hash is stored; the token itself exists only in the email.
      const token = generateToken();
      await prisma.$transaction([
        prisma.passwordResetToken.deleteMany({ where: { email } }),
        prisma.passwordResetToken.create({
          data: {
            email,
            tokenHash: hashToken(token),
            expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
          },
        }),
      ]);
      await sendPasswordResetEmail(email, token);
    } catch (err) {
      console.error("[forgot-password]", err);
    }
  });

  return NextResponse.json({ ok: true });
});
