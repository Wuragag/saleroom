/**
 * Security audit trail (SOC 2 CC7.2 / CC7.3, ISO 27001 A.8.15).
 *
 * Covers authentication events, credential and access changes, tenant
 * membership, billing state, destructive actions and every admin action.
 * Rows are append-only (nothing updates them), carry the tenant, client IP
 * and user agent, and are kept for RETENTION_DAYS.auditLog
 * (lib/retention.ts). Admins read them in the admin console, team owners
 * read their own team's via GET /api/team/audit-log.
 */
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/rate-limit";

export const AUDIT_ACTIONS = [
  // Authentication
  "auth.sign_in",
  "auth.sign_in_failed",
  "auth.mfa_failed",
  "auth.password_changed",
  "auth.password_reset",
  "auth.email_changed",
  "auth.mfa_enabled",
  "auth.mfa_disabled",
  "auth.mfa_recovery_code_used",
  "auth.mfa_recovery_codes_regenerated",
  // Programmatic access
  "api_key.created",
  "api_key.revoked",
  "oauth.app_authorized",
  "oauth.app_disconnected",
  // Tenant membership
  "team.invite_sent",
  "team.invite_revoked",
  "team.invite_accepted",
  "team.member_removed",
  "team.role_changed",
  "team.updated",
  // Billing
  "billing.subscription_changed",
  // Destructive / data
  "account.deleted",
  "account.data_exported",
  "page.deleted",
  "page.shared_by_assistant",
  "deal.deleted",
  // Privileged
  "impersonation.token_issued",
  "impersonation.session_started",
  "admin.password_reset",
  "admin.role_changed",
  "admin.mfa_reset",
  "admin.user_updated",
  "admin.team_updated",
  // System
  "system.retention_run",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditEntry {
  actorId: string;
  actorEmail?: string | null;
  action: AuditAction;
  targetUserId?: string | null;
  teamId?: string | null;
  /** The request, for client IP and user agent. */
  request?: Request | null;
  meta?: Record<string, unknown>;
}

/** Values that must never land in an audit row, whatever a caller passes. */
const SECRET_KEY = /password|secret|token|otp|recovery|hash/i;

export function redactMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta ?? {})) {
    out[k] = SECRET_KEY.test(k) ? "[redacted]" : v;
  }
  return out;
}

/**
 * Append an audit entry. Fire-safe: a failed write is logged but never fails
 * the action itself (the action already passed its authorization checks).
 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    const req = entry.request ?? null;
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId,
        actorEmail: entry.actorEmail ?? "",
        action: entry.action,
        targetUserId: entry.targetUserId ?? null,
        teamId: entry.teamId ?? null,
        ip: req ? getClientIp(req).slice(0, 64) : "",
        userAgent: req ? (req.headers.get("user-agent") ?? "").slice(0, 300) : "",
        meta: JSON.stringify(redactMeta(entry.meta)),
      },
    });
  } catch (err) {
    console.error("[audit] failed to record", entry.action, err);
  }
}

type SessionLike = {
  user?: {
    id?: string | null;
    email?: string | null;
    teamId?: string | null;
    impersonatedBy?: string | null;
  } | null;
} | null;

/**
 * Actor fields from a NextAuth session. An impersonated session is recorded
 * as the user it acts as, with the impersonating admin in meta.
 */
export function auditActor(session: SessionLike): {
  actorId: string;
  actorEmail: string;
  teamId: string | null;
  meta: Record<string, unknown>;
} {
  const u = session?.user;
  return {
    actorId: u?.id ?? "",
    actorEmail: u?.email ?? "",
    teamId: u?.teamId ?? null,
    meta: u?.impersonatedBy ? { impersonatedBy: u.impersonatedBy } : {},
  };
}

/** recordAudit for a request made with a session. */
export async function auditSession(
  session: SessionLike,
  action: AuditAction,
  request: Request | null,
  extra: { targetUserId?: string | null; teamId?: string | null; meta?: Record<string, unknown> } = {}
): Promise<void> {
  const actor = auditActor(session);
  // The JWT's teamId is only refreshed at sign-in: read the current team, so
  // a member who moved teams isn't logged (IP, user agent) under the old one.
  let teamId = extra.teamId;
  if (teamId === undefined) {
    try {
      const m = actor.actorId
        ? await prisma.teamMember.findFirst({
            where: { userId: actor.actorId },
            select: { teamId: true },
            orderBy: { createdAt: "asc" },
          })
        : null;
      teamId = m?.teamId ?? null;
    } catch {
      teamId = null;
    }
  }
  await recordAudit({
    actorId: actor.actorId,
    actorEmail: actor.actorEmail,
    teamId,
    targetUserId: extra.targetUserId ?? null,
    request,
    action,
    meta: { ...actor.meta, ...(extra.meta ?? {}) },
  });
}

export interface AuditLogRow {
  id: string;
  createdAt: string;
  action: string;
  actorId: string;
  actorEmail: string;
  targetUserId: string | null;
  teamId: string | null;
  ip: string;
  userAgent: string;
  meta: Record<string, unknown>;
}

export const AUDIT_PAGE_SIZE = 50;

/**
 * One page of audit entries, newest first, keyset-paginated on (createdAt, id).
 * `cursor` is the id of the last row of the previous page.
 */
export async function listAuditLog(opts: {
  teamId?: string;
  action?: string;
  actorId?: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ entries: AuditLogRow[]; nextCursor: string | null }> {
  const take = Math.min(Math.max(opts.limit ?? AUDIT_PAGE_SIZE, 1), 200);
  const rows = await prisma.auditLog.findMany({
    where: {
      ...(opts.teamId ? { teamId: opts.teamId } : {}),
      ...(opts.action ? { action: opts.action } : {}),
      ...(opts.actorId ? { actorId: opts.actorId } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, take);
  return {
    entries: page.map((r) => {
      let meta: Record<string, unknown> = {};
      try {
        meta = JSON.parse(r.meta);
      } catch {
        /* keep {} */
      }
      return {
        id: r.id,
        createdAt: r.createdAt.toISOString(),
        action: r.action,
        actorId: r.actorId,
        actorEmail: r.actorEmail,
        targetUserId: r.targetUserId,
        teamId: r.teamId,
        ip: r.ip,
        userAgent: r.userAgent,
        meta,
      };
    }),
    nextCursor: rows.length > take ? page[page.length - 1].id : null,
  };
}
