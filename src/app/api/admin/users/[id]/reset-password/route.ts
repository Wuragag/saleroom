import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit-log";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { checkPassword, passwordProblemMessage } from "@/lib/password-policy";
import { sendPasswordChangedEmail } from "@/lib/email";

export const POST = withErrorHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const auth = await requireAdmin();
  if (!auth.authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const body = (await safeJson<{ password?: unknown }>(request)) ?? {};
  const password = typeof body.password === "string" ? body.password : "";

  if (id === auth.session?.user?.id) {
    return NextResponse.json({ error: "Change your own password in Settings" }, { status: 400 });
  }

  const problem = checkPassword(password);
  if (problem) {
    return NextResponse.json({ error: passwordProblemMessage(problem) }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, isAdmin: true },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  // An admin account is reset only through its own email (forgot password):
  // otherwise one admin could take over another.
  if (user.isAdmin) {
    return NextResponse.json(
      { error: "An admin's password can't be reset from the console; use the forgot-password email" },
      { status: 403 }
    );
  }
  const emailProblem = checkPassword(password, user.email);
  if (emailProblem) {
    return NextResponse.json({ error: passwordProblemMessage(emailProblem) }, { status: 400 });
  }

  const hashed = await bcrypt.hash(password, 12);
  // Same effect as a self-service reset: every existing session and OAuth
  // grant of the account stops working.
  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { password: hashed, sessionVersion: { increment: 1 } },
    }),
    prisma.oAuthToken.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAudit({
    actorId: auth.session!.user.id,
    actorEmail: auth.session!.user.email,
    action: "admin.password_reset",
    targetUserId: id,
    request: request,
  });
  try {
    await sendPasswordChangedEmail(user.email);
  } catch (err) {
    console.error("[admin/reset-password] notice email failed", err);
  }

  return NextResponse.json({ ok: true });
});
