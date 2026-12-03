import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTeamOwner } from "@/lib/team-auth";
import { withErrorHandler } from "@/lib/api-error";

// DELETE /api/team/members/[id] — remove a member (owner only)
export const DELETE = withErrorHandler(async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id: memberId } = await params;
  const { authorized, session, teamId, reason } = await requireTeamOwner();

  if (!authorized) {
    const status = !session ? 401 : 403;
    return NextResponse.json({ error: reason }, { status });
  }

  // Find the member
  const member = await prisma.teamMember.findUnique({
    where: { id: memberId },
  });

  if (!member || member.teamId !== teamId) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  // Cannot remove yourself (the owner)
  if (member.userId === session!.user.id) {
    return NextResponse.json(
      { error: "You cannot remove yourself from the team" },
      { status: 400 }
    );
  }

  // The member's work belongs to the team: hand their pages and deals in this
  // team to the removing owner (visibility unchanged, so their PRIVATE pages
  // become the owner's PRIVATE pages) and release any edit locks they hold.
  // Without this, those rows stayed attributed to someone outside the team —
  // invisible to the team on PRIVATE pages, and stuck behind their locks.
  const ownerId = session!.user.id as string;
  await prisma.$transaction([
    prisma.page.updateMany({
      where: { teamId, lockedById: member.userId },
      data: { lockedById: null },
    }),
    prisma.page.updateMany({
      where: { teamId, userId: member.userId },
      data: { userId: ownerId },
    }),
    prisma.deal.updateMany({
      where: { teamId, ownerId: member.userId },
      data: { ownerId },
    }),
    prisma.teamMember.delete({ where: { id: memberId } }),
  ]);

  return new NextResponse(null, { status: 204 });
});
