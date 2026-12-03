import type { Prisma } from "@/generated/prisma";

type Tx = Prisma.TransactionClient;

/**
 * A member is leaving `teamId` (removed by an owner, or joining another team).
 * Their work belongs to the team: hand their pages and deals there to
 * `toUserId` (visibility unchanged) and release any edit locks they hold.
 * Without this the rows stay attributed to someone outside the team —
 * invisible to the team when PRIVATE, and stuck behind their locks.
 */
export async function reassignDepartingMemberWork(
  tx: Tx,
  teamId: string,
  departingUserId: string,
  toUserId: string
): Promise<void> {
  await tx.page.updateMany({
    where: { teamId, lockedById: departingUserId },
    data: { lockedById: null },
  });
  await tx.page.updateMany({
    where: { teamId, userId: departingUserId },
    data: { userId: toUserId },
  });
  await tx.deal.updateMany({
    where: { teamId, ownerId: departingUserId },
    data: { ownerId: toUserId },
  });
}

/** Subscription states in which a team is (or may again be) billed. */
const BILLABLE_STATUSES = new Set(["ACTIVE", "TRIALING", "PAST_DUE", "UNPAID", "INCOMPLETE"]);

export function isPaidSubscription(
  sub: { plan: string; status: string; stripeSubscriptionId: string | null } | null | undefined
): boolean {
  return Boolean(
    sub && sub.plan !== "FREE" && sub.stripeSubscriptionId && BILLABLE_STATUSES.has(sub.status)
  );
}

/**
 * What accepting an invite does to the user's current workspace. The system
 * keeps one team per user, so joining means leaving the current team:
 * - "none":    no other team.
 * - "leave":   they're in a team with other people; their work there is
 *              handed to that team's owner.
 * - "delete":  they're alone in their team (a personal workspace); it is
 *              deleted with its pages and deals.
 * - "blocked": they own a team that has other members — ownership must be
 *              transferred first.
 * - "paid":    the workspace to be deleted has a live paid subscription,
 *              which deletion would orphan in Stripe (still billing) —
 *              cancel it first.
 */
export type WorkspaceExit =
  | { kind: "none" }
  | { kind: "leave"; teamId: string; teamName: string }
  | { kind: "delete"; teamId: string; teamName: string; pages: number; deals: number }
  | { kind: "blocked"; teamName: string }
  | { kind: "paid"; teamName: string };

export async function describeWorkspaceExit(
  tx: Tx,
  userId: string,
  joiningTeamId: string
): Promise<WorkspaceExit> {
  const membership = await tx.teamMember.findFirst({
    where: { userId, teamId: { not: joiningTeamId } },
    orderBy: { createdAt: "asc" },
    include: {
      team: {
        select: {
          name: true,
          subscription: { select: { plan: true, status: true, stripeSubscriptionId: true } },
        },
      },
    },
  });
  if (!membership) return { kind: "none" };

  const others = await tx.teamMember.count({
    where: { teamId: membership.teamId, userId: { not: userId } },
  });
  const teamName = membership.team.name;

  if (others > 0) {
    return membership.role === "OWNER"
      ? { kind: "blocked", teamName }
      : { kind: "leave", teamId: membership.teamId, teamName };
  }
  if (isPaidSubscription(membership.team.subscription)) {
    return { kind: "paid", teamName };
  }
  const [pages, deals] = await Promise.all([
    tx.page.count({ where: { teamId: membership.teamId } }),
    tx.deal.count({ where: { teamId: membership.teamId } }),
  ]);
  return { kind: "delete", teamId: membership.teamId, teamName, pages, deals };
}

/** True when accepting would delete content and needs explicit consent. */
export function needsDeletionConsent(exit: WorkspaceExit): boolean {
  return exit.kind === "delete" && exit.pages + exit.deals > 0;
}
