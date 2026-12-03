import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit-log";
import { withErrorHandler } from "@/lib/api-error";
import { disableMfa } from "@/lib/mfa";

/**
 * DELETE /api/admin/users/[id]/mfa — support path for a user who lost both
 * their authenticator and their recovery codes. Turns two-factor off and
 * signs every session out; the user re-enrols after signing in. Verify the
 * requester's identity out of band before using it (access-control policy).
 * An admin can't reset their own MFA here (that would let a stolen admin
 * session strip the factor that protects it).
 */
export const DELETE = withErrorHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const auth = await requireAdmin();
  if (!auth.authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  if (id === auth.session?.user?.id) {
    return NextResponse.json({ error: "Manage your own two-factor settings in Settings" }, { status: 400 });
  }
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, mfaEnabledAt: true } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!user.mfaEnabledAt) return NextResponse.json({ ok: true });

  await disableMfa(id);
  await prisma.user.update({ where: { id }, data: { sessionVersion: { increment: 1 } } });
  await recordAudit({
    actorId: auth.session!.user.id,
    actorEmail: auth.session!.user.email,
    action: "admin.mfa_reset",
    targetUserId: id,
    request,
  });
  return NextResponse.json({ ok: true });
});
