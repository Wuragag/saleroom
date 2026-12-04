import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { withErrorHandler } from "@/lib/api-error";
import { listAuditLog } from "@/lib/audit-log";

/** GET /api/admin/audit-log?cursor=&action=&actorId=&teamId= — the full trail (admins). */
export const GET = withErrorHandler(async (request: Request) => {
  const auth = await requireAdmin();
  if (!auth.authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const url = new URL(request.url);
  const result = await listAuditLog({
    teamId: url.searchParams.get("teamId") || undefined,
    action: url.searchParams.get("action") || undefined,
    actorId: url.searchParams.get("actorId") || undefined,
    cursor: url.searchParams.get("cursor"),
    limit: 100,
  });
  return NextResponse.json(result);
});
