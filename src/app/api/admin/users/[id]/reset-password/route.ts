import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit-log";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { checkPassword, passwordProblemMessage } from "@/lib/password-policy";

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

  const problem = checkPassword(password);
  if (problem) {
    return NextResponse.json({ error: passwordProblemMessage(problem) }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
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

  return NextResponse.json({ ok: true });
});
