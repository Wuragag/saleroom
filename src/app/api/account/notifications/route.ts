/**
 * GET/PUT /api/account/notifications — the signed-in user's own email
 * preferences (Settings → Notifications). Per-page alert emails stay on the
 * page (Share dialog → "Email me when someone views this page"); this holds account-wide ones.
 */

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { withErrorHandler, safeJson } from "@/lib/api-error";

export const GET = withErrorHandler(async () => {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { digestEmails: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json(user);
});

export const PUT = withErrorHandler(async (request: Request) => {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await safeJson<{ digestEmails?: unknown }>(request);
  if (!body || typeof body.digestEmails !== "boolean") {
    return NextResponse.json({ error: "digestEmails must be a boolean" }, { status: 400 });
  }
  const user = await prisma.user.update({
    where: { id: session.user.id },
    data: { digestEmails: body.digestEmails },
    select: { digestEmails: true },
  });
  return NextResponse.json(user);
});
