import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { canAddTeamMember, assertCanAddTeamMemberTx } from "@/lib/plan-limits";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { hashToken, isWellFormedToken } from "@/lib/auth-tokens";
import {
  describeWorkspaceExit,
  needsDeletionConsent,
  reassignDepartingMemberWork,
  type WorkspaceExit,
} from "@/lib/team-membership";
import { auditSession } from "@/lib/audit-log";

/** Thrown inside the transaction to abort it with a specific response. */
class ExitRefused extends Error {
  constructor(readonly exit: WorkspaceExit) {
    super("EXIT_REFUSED");
  }
}

function exitRefusal(exit: WorkspaceExit): NextResponse | null {
  switch (exit.kind) {
    case "blocked":
      return NextResponse.json(
        {
          error: `You own ${exit.teamName}, which has other members. Transfer ownership before joining another team.`,
          code: "OWNER_HAS_MEMBERS",
        },
        { status: 409 }
      );
    case "paid":
      return NextResponse.json(
        {
          error: `${exit.teamName} has an active paid plan. Cancel it in Billing before joining another team — otherwise it would keep billing.`,
          code: "ACTIVE_SUBSCRIPTION",
        },
        { status: 409 }
      );
    default:
      return null;
  }
}

// POST /api/team/invite/accept — accept an invite (authenticated user)
// Body: { token, confirmWorkspaceDeletion?: boolean }
export const POST = withErrorHandler(async (request: Request) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = await safeJson<{ token?: unknown; confirmWorkspaceDeletion?: unknown }>(request);
  const token = body?.token;
  if (typeof token !== "string" || !token) {
    return NextResponse.json({ error: "Token is required" }, { status: 400 });
  }
  if (!isWellFormedToken(token)) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }
  const confirmed = body?.confirmWorkspaceDeletion === true;

  const invite = await prisma.teamInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { team: { select: { name: true } } },
  });

  if (!invite) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }

  if (invite.status !== "PENDING") {
    return NextResponse.json(
      { error: "This invite has already been used or expired" },
      { status: 400 }
    );
  }

  if (new Date() > invite.expiresAt) {
    await prisma.teamInvite.update({
      where: { id: invite.id },
      data: { status: "EXPIRED" },
    });
    return NextResponse.json({ error: "This invite has expired" }, { status: 400 });
  }

  // ── Email binding ──
  // The invite is issued to a specific (normalized) email, and only a user
  // who has PROVEN they own that address may accept it — read from the DB,
  // not the session. Without the verification requirement, anyone could sign
  // up as (or change their email to) the invitee's address before they do.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerifiedAt: true },
  });
  if (!user || user.email !== invite.email) {
    return NextResponse.json(
      { error: "This invite was issued to a different email address." },
      { status: 403 }
    );
  }
  if (!user.emailVerifiedAt) {
    return NextResponse.json(
      {
        error: "Confirm your email address before accepting this invite.",
        code: "EMAIL_NOT_VERIFIED",
      },
      { status: 403 }
    );
  }

  // ── Plan limit check ──
  const limitCheck = await canAddTeamMember(invite.teamId);
  if (!limitCheck.allowed) {
    return NextResponse.json(
      { error: limitCheck.reason, code: "PLAN_LIMIT", current: limitCheck.current, limit: limitCheck.limit },
      { status: 403 }
    );
  }

  // Check if already a member
  const existingMembership = await prisma.teamMember.findUnique({
    where: { userId_teamId: { userId, teamId: invite.teamId } },
  });

  if (existingMembership) {
    // Mark invite as accepted anyway
    await prisma.teamInvite.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED" },
    });
    return NextResponse.json({ message: "You are already a member of this team" });
  }

  // Preflight (outside the lock) so the client can show what will happen and
  // ask for consent; re-evaluated authoritatively inside the transaction.
  const preview = await describeWorkspaceExit(prisma, userId, invite.teamId);
  const refusal = exitRefusal(preview);
  if (refusal) return refusal;
  if (needsDeletionConsent(preview) && !confirmed) {
    return NextResponse.json(
      {
        error: `Joining deletes your current workspace "${preview.kind === "delete" ? preview.teamName : ""}" and everything in it.`,
        code: "CONFIRM_WORKSPACE_DELETION",
        workspace: preview,
      },
      { status: 409 }
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Serialize concurrent accepts for this team so the seat cap can't be
      // raced, and re-check the limit authoritatively inside the lock.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`team:${invite.teamId}:members`})::bigint)`;
      await assertCanAddTeamMemberTx(tx, invite.teamId);

      const exit = await describeWorkspaceExit(tx, userId, invite.teamId);
      if (exit.kind === "blocked" || exit.kind === "paid") throw new ExitRefused(exit);
      // Content may have appeared since the preflight the user consented to.
      if (needsDeletionConsent(exit) && !confirmed) throw new ExitRefused(exit);

      if (exit.kind === "leave") {
        // Their work stays with the team they're leaving (its earliest owner).
        const owner = await tx.teamMember.findFirst({
          where: { teamId: exit.teamId, role: "OWNER" },
          orderBy: { createdAt: "asc" },
          select: { userId: true },
        });
        if (owner) await reassignDepartingMemberWork(tx, exit.teamId, userId, owner.userId);
        await tx.teamMember.deleteMany({ where: { teamId: exit.teamId, userId } });
      } else if (exit.kind === "delete") {
        // A personal workspace with nobody else in it: delete it rather than
        // carry its pages across a team boundary. Deals must go before the
        // team: deleting the team cascades its PipelineStage rows, and
        // Deal.stageId is RESTRICT.
        await tx.teamMember.deleteMany({ where: { teamId: exit.teamId, userId } });
        await tx.page.deleteMany({ where: { teamId: exit.teamId } });
        await tx.deal.deleteMany({ where: { teamId: exit.teamId } });
        await tx.team.delete({ where: { id: exit.teamId } });
      }

      await tx.teamMember.create({
        data: { userId, teamId: invite.teamId, role: "MEMBER" },
      });
      await tx.teamInvite.update({
        where: { id: invite.id },
        data: { status: "ACCEPTED" },
      });
    });
  } catch (err) {
    if (err instanceof ExitRefused) {
      return (
        exitRefusal(err.exit) ??
        NextResponse.json(
          {
            error: "Your current workspace changed. Review what will be deleted and try again.",
            code: "CONFIRM_WORKSPACE_DELETION",
            workspace: err.exit,
          },
          { status: 409 }
        )
      );
    }
    throw err;
  }

  await auditSession(session, "team.invite_accepted", request, {
    teamId: invite.teamId,
    meta: { inviteId: invite.id },
  });

  return NextResponse.json({
    message: "Welcome to the team!",
    teamName: invite.team.name,
  });
});
