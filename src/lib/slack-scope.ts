/**
 * Who a Slack integration belongs to for the signed-in user: their team
 * (editable by a team OWNER, visible to every member), or the user themself
 * when teamless — the same scoping as the AI-credit pool.
 */

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getUserTeamId } from "@/lib/team-auth";

export interface SlackScope {
  userId: string;
  teamId: string | null;
  canEdit: boolean;
}

export async function resolveSlackScope(): Promise<SlackScope | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const teamId = await getUserTeamId(userId);
  if (!teamId) return { userId, teamId: null, canEdit: true };
  const membership = await prisma.teamMember.findFirst({
    where: { userId, teamId },
    select: { role: true },
  });
  return { userId, teamId, canEdit: membership?.role === "OWNER" };
}

export function slackWhere(scope: SlackScope) {
  return scope.teamId ? { teamId: scope.teamId } : { userId: scope.userId };
}

