import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { withErrorHandler } from "@/lib/api-error";
import { issueEmailVerification } from "@/lib/email-verification";

const limiter = rateLimit({ limit: 3, window: "1h", prefix: "verify-email-send" });

/** POST /api/auth/verify-email/send — (re)send the link for the current email. */
export const POST = withErrorHandler(async () => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, emailVerifiedAt: true },
  });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.emailVerifiedAt) return NextResponse.json({ ok: true, alreadyVerified: true });

  const { success } = await limiter.limit(user.id);
  if (!success) {
    return NextResponse.json(
      { error: "Too many confirmation emails. Try again in an hour." },
      { status: 429 }
    );
  }

  await issueEmailVerification(user.id, user.email, "signup");
  return NextResponse.json({ ok: true });
});
