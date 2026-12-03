/**
 * GET /api/cron/retention — enforces the data retention schedule
 * (lib/retention.ts). Run daily by Vercel Cron (vercel.json), which sends
 * `Authorization: Bearer $CRON_SECRET`; anything else gets 401. Without
 * CRON_SECRET configured the route refuses to run at all (fails closed).
 */
import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { retentionCutoffs } from "@/lib/retention";
import { recordAudit } from "@/lib/audit-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = request.headers.get("authorization") ?? "";
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const c = retentionCutoffs(new Date());
  try {
    const [
      sessionRecordings,
      buyerSessions,
      pageViews,
      pageEvents,
      auditLog,
      oauthCodes,
      oauthTokens,
      passwordResetTokens,
      emailVerificationTokens,
      impersonationNonces,
      failedImportText,
    ] = await prisma.$transaction([
      prisma.sessionRecording.deleteMany({ where: { createdAt: { lt: c.sessionRecordings } } }),
      // Cascades to the session's tab views, events and any recording left.
      prisma.buyerSession.deleteMany({ where: { lastActiveAt: { lt: c.buyerAnalytics } } }),
      prisma.pageView.deleteMany({ where: { createdAt: { lt: c.buyerAnalytics } } }),
      prisma.pageEvent.deleteMany({ where: { createdAt: { lt: c.buyerAnalytics } } }),
      prisma.auditLog.deleteMany({ where: { createdAt: { lt: c.auditLog } } }),
      prisma.oAuthAuthorizationCode.deleteMany({ where: { expiresAt: { lt: c.oauthCodes } } }),
      prisma.oAuthToken.deleteMany({
        where: {
          OR: [
            { revokedAt: { lt: c.oauthTokens } },
            // Refresh lifetime over (or no refresh token and the access token long expired).
            { refreshExpiresAt: { lt: c.oauthTokens } },
            { refreshExpiresAt: null, accessExpiresAt: { lt: c.oauthTokens } },
          ],
        },
      }),
      prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: c.expiredTokens } } }),
      prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: c.expiredTokens } } }),
      prisma.usedImpersonationToken.deleteMany({ where: { expiresAt: { lt: c.expiredTokens } } }),
      // A failed import keeps the uploaded document's text so it can be
      // retried; after the window nobody will, so the copy goes.
      prisma.page.updateMany({
        where: { importStatus: "error", importText: { not: null }, updatedAt: { lt: c.failedImportText } },
        data: { importText: null },
      }),
    ]);

    const deleted = {
      sessionRecordings: sessionRecordings.count,
      buyerSessions: buyerSessions.count,
      pageViews: pageViews.count,
      pageEvents: pageEvents.count,
      auditLog: auditLog.count,
      oauthCodes: oauthCodes.count,
      oauthTokens: oauthTokens.count,
      passwordResetTokens: passwordResetTokens.count,
      emailVerificationTokens: emailVerificationTokens.count,
      impersonationNonces: impersonationNonces.count,
      failedImportText: failedImportText.count,
    };
    // Evidence that the schedule runs (and what it removed).
    await recordAudit({ actorId: "", actorEmail: "system", action: "system.retention_run", meta: deleted });
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    console.error("[cron/retention] failed:", err);
    return NextResponse.json({ error: "Retention run failed" }, { status: 500 });
  }
}
