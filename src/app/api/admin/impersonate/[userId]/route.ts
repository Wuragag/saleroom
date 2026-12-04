import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { createImpersonateToken } from "@/lib/impersonation";
import { withErrorHandler } from "@/lib/api-error";
import { recordAudit } from "@/lib/audit-log";

export const POST = withErrorHandler(async (
  req: Request,
  { params }: { params: Promise<{ userId: string }> }
) => {
  const auth = await requireAdmin();
  if (!auth.authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId } = await params;

  // Prevent impersonating yourself
  if (userId === auth.session?.user?.id) {
    return NextResponse.json(
      { error: "Cannot impersonate yourself" },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, isAdmin: true },
  });

  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // One admin must never be able to act as another (with the other's admin
  // rights, and with actions attributed to them). Re-checked at consume time.
  if (target.isAdmin) {
    return NextResponse.json(
      { error: "Admin accounts cannot be impersonated" },
      { status: 403 }
    );
  }

  await recordAudit({
    actorId: auth.session!.user.id,
    actorEmail: auth.session!.user.email,
    action: "impersonation.token_issued",
    targetUserId: target.id,
    request: req,
  });

  const token = createImpersonateToken(auth.session!.user.id, userId);
  return NextResponse.json({ token });
});
