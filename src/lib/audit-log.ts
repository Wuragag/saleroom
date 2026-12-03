import { prisma } from "@/lib/prisma";

export type AuditAction =
  | "impersonation.token_issued"
  | "impersonation.session_started"
  | "admin.password_reset"
  | "admin.role_changed";

/**
 * Append an audit entry for a privileged action. Fire-safe: an audit write
 * failure is logged but never fails the action itself (the action already
 * passed its authorization checks).
 */
export async function recordAudit(entry: {
  actorId: string;
  actorEmail?: string | null;
  action: AuditAction;
  targetUserId?: string | null;
  meta?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId,
        actorEmail: entry.actorEmail ?? "",
        action: entry.action,
        targetUserId: entry.targetUserId ?? null,
        meta: JSON.stringify(entry.meta ?? {}),
      },
    });
  } catch (err) {
    console.error("[audit] failed to record", entry.action, err);
  }
}
