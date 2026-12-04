import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit-log";
import { withErrorHandler } from "@/lib/api-error";
import { disableMfa } from "@/lib/mfa";
import { sendMfaDisabledEmail } from "@/lib/email";

/**
 * DELETE /api/admin/users/[id]/mfa — support path for a user who lost both
 * their authenticator and their recovery codes. Turns two-factor off and
 * signs every session out; the user re-enrols after signing in. Verify the
 * requester's identity out of band before using it (access-control policy).
 * Never for an admin account, the requester's own included: together with an
 * admin password reset it would let one admin (or a stolen admin session)
 * sign in as another admin without their second factor. The user is told by
 * email.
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
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, isAdmin: true, mfaEnabledAt: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (user.isAdmin) {
    return NextResponse.json(
      { error: "Two-factor authentication on an admin account can't be reset from the console" },
      { status: 403 }
    );
  }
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
  try {
    await sendMfaDisabledEmail(user.email);
  } catch (err) {
    console.error("[admin/mfa] notice email failed", err);
  }
  return NextResponse.json({ ok: true });
});
