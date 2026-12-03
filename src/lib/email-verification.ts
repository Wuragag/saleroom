import { prisma } from "@/lib/prisma";
import { generateToken, hashToken } from "@/lib/auth-tokens";
import { sendEmailVerificationEmail } from "@/lib/email";

export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Issue a verification link for `email` on behalf of `userId` and mail it.
 * Used at signup ("signup") and for email changes ("change", where `email`
 * is the requested NEW address — it only becomes the account email when the
 * link is clicked). Replaces any earlier outstanding link for the user.
 */
export async function issueEmailVerification(
  userId: string,
  email: string,
  kind: "signup" | "change"
): Promise<void> {
  const token = generateToken();
  await prisma.$transaction([
    prisma.emailVerificationToken.deleteMany({ where: { userId } }),
    prisma.emailVerificationToken.create({
      data: {
        userId,
        email,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
      },
    }),
  ]);
  await sendEmailVerificationEmail(email, token, kind);
}

/** The address a user has asked to change to and not yet confirmed. */
export async function pendingEmailChange(
  userId: string,
  currentEmail: string
): Promise<string | null> {
  const pending = await prisma.emailVerificationToken.findFirst({
    where: { userId, email: { not: currentEmail }, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { email: true },
  });
  return pending?.email ?? null;
}
