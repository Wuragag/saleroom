/**
 * GET /api/buyer/analytics/[pageId]?range=7d|30d|all&page=1&limit=50
 *
 * Buyer analytics for a page. Access follows the central page ACL.
 *
 * Range semantics: a visitor is listed when they were active in the range,
 * and every per-visitor number (sessions, time, sections, replays) is
 * computed from that visitor's sessions *in the range*. Score and intent are
 * properties of the visitor (the stored `engagementScore`, the same value the
 * overview, deals, contacts and MCP read), so every screen agrees.
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  getIntentLabel,
  isPricingTabName,
  HIGH_INTENT_VISITOR_WHERE,
} from "@/lib/engagement-score";
import { aggregateSections, type SectionScrollInput } from "@/lib/section-engagement";
import { checkPageAccessFor } from "@/lib/team-auth";
import { withErrorHandler } from "@/lib/api-error";

/** Sessions listed per visitor row (totals are computed over all of them). */
const SESSIONS_PER_ROW = 20;

function getRangeDate(range: string): Date | null {
  const now = Date.now();
  if (range === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (range === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  return null; // "all"
}

export const GET = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ pageId: string }> }
) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { pageId } = await params;
  const access = await checkPageAccessFor(session.user.id, pageId, "view");
  if (!access.authorized) {
    const status = access.reason === "Page not found" ? 404 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  const range = req.nextUrl.searchParams.get("range") ?? "30d";
  const sinceDate = getRangeDate(range);

  const pageParam = Math.max(1, parseInt(req.nextUrl.searchParams.get("page") ?? "1", 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10) || 50));

  const visitorWhere = {
    pageId,
    ...(sinceDate ? { lastSeenAt: { gte: sinceDate } } : {}),
  };
  const sessionWhere = sinceDate ? { lastActiveAt: { gte: sinceDate } } : {};

  const [visitors, totalVisitorCount, returningCount, highIntentCount, scoreAgg] =
    await Promise.all([
      prisma.buyerVisitor.findMany({
        where: visitorWhere,
        take: limit,
        skip: (pageParam - 1) * limit,
        include: {
          contact: { select: { name: true, email: true } },
          sessions: {
            where: sessionWhere,
            take: SESSIONS_PER_ROW,
            orderBy: { startedAt: "desc" },
            include: {
              tabViews: true,
              events: {
                where: { type: { startsWith: "SCROLL_" } },
                select: { type: true, metadata: true },
              },
              _count: { select: { recordings: true } },
            },
          },
        },
        orderBy: { lastSeenAt: "desc" },
      }),
      prisma.buyerVisitor.count({ where: visitorWhere }),
      prisma.buyerVisitor.count({ where: { ...visitorWhere, totalSessions: { gt: 1 } } }),
      prisma.buyerVisitor.count({ where: { ...visitorWhere, ...HIGH_INTENT_VISITOR_WHERE } }),
      prisma.buyerVisitor.aggregate({ where: visitorWhere, _avg: { engagementScore: true } }),
    ]);

  // Range totals per visitor over *all* their in-range sessions, not only the
  // SESSIONS_PER_ROW listed ones.
  const totals = visitors.length
    ? await prisma.buyerSession.groupBy({
        by: ["visitorId"],
        where: { visitorId: { in: visitors.map((v) => v.id) }, ...sessionWhere },
        _sum: { duration: true },
        _count: { _all: true },
      })
    : [];
  const totalsMap = new Map(totals.map((t) => [t.visitorId, t]));

  const rows = visitors.map((v) => {
    const t = totalsMap.get(v.id);
    const totalDuration = t?._sum.duration ?? 0;
    const allTabViews = v.sessions.flatMap((s) => s.tabViews);

    const tabDurationMap = new Map<string, { name: string; duration: number }>();
    for (const tv of allTabViews) {
      const existing = tabDurationMap.get(tv.tabId);
      if (existing) existing.duration += tv.duration;
      else tabDurationMap.set(tv.tabId, { name: tv.tabName, duration: tv.duration });
    }
    const mostViewedTab =
      [...tabDurationMap.values()].sort((a, b) => b.duration - a.duration)[0]?.name ?? "—";

    const pricingTabViewed = allTabViews.some((tv) => isPricingTabName(tv.tabName));

    const sections = aggregateSections(
      v.sessions.map((s) => ({
        tabViews: s.tabViews.map((tv) => ({
          tabId: tv.tabId,
          tabName: tv.tabName,
          duration: tv.duration,
          viewCount: tv.viewCount,
        })),
        scrollEvents: s.events.map((e): SectionScrollInput => {
          try {
            const meta = JSON.parse(e.metadata) as { tabId?: string | null };
            return { tabId: meta.tabId ?? null, depth: Number(e.type.slice(7)) || 0 };
          } catch {
            return { tabId: null, depth: 0 };
          }
        }),
      }))
    );

    return {
      visitorId: v.id,
      visitorHash: v.visitorHash.slice(0, 8), // truncated for display
      sessions: t?._count._all ?? 0,
      totalSessions: v.totalSessions,
      firstSeenAt: v.firstSeenAt.toISOString(),
      lastSeenAt: v.lastSeenAt.toISOString(),
      totalDurationSeconds: totalDuration,
      engagementScore: v.engagementScore,
      mostViewedTab,
      ctaClicked: v.ctaClicked,
      pricingTabViewed,
      intent: getIntentLabel(v.engagementScore, v.ctaClicked, pricingTabViewed),
      contactName: v.contact?.name ?? null,
      contactEmail: v.contact?.email ?? null,
      sections,
      sessionsList: v.sessions.map((s) => ({
        sessionId: s.id,
        startedAt: s.startedAt.toISOString(),
        durationSeconds: s.duration,
        hasRecording: s._count.recordings > 0,
      })),
    };
  });

  return NextResponse.json({
    summary: {
      totalVisitors: totalVisitorCount,
      uniqueReturning: returningCount,
      highIntentCount,
      avgScore: Math.round(scoreAgg._avg.engagementScore ?? 0),
    },
    visitors: rows,
    pagination: {
      page: pageParam,
      limit,
      total: totalVisitorCount,
      totalPages: Math.ceil(totalVisitorCount / limit),
    },
  });
});
