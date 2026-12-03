import { NextResponse } from "next/server";
import { requireTeamOwner } from "@/lib/team-auth";
import { withErrorHandler } from "@/lib/api-error";
import { listAuditLog } from "@/lib/audit-log";

/**
 * GET /api/team/audit-log?cursor=&action= — the team's security audit trail
 * (sign-ins of members are per user and not team-scoped; membership, invites,
 * billing, deletions and API/OAuth changes are). Team owners only.
 */
export const GET = withErrorHandler(async (request: Request) => {
  const { authorized, session, teamId, reason } = await requireTeamOwner();
  if (!authorized || !teamId) {
    return NextResponse.json({ error: reason ?? "Forbidden" }, { status: !session ? 401 : 403 });
  }
  const url = new URL(request.url);
  const result = await listAuditLog({
    teamId,
    action: url.searchParams.get("action") || undefined,
    cursor: url.searchParams.get("cursor"),
  });
  return NextResponse.json(result);
});
