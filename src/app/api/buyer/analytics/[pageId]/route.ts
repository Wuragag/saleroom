/**
 * GET /api/buyer/analytics/[pageId]?range=7d|30d|all&limit=50&cursor=<lastSeenAt|id>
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
import type { Prisma } from "@/generated/prisma";
import { getIntentLabel, HIGH_INTENT_VISITOR_WHERE } from "@/lib/engagement-score";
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

function parseCursor(raw: string | null): { at: Date; id: string } | null {
  if (!raw) return null;
  const i = raw.lastIndexOf("|");
  if (i <= 0) return null;
  const at = new Date(raw.slice(0, i));
  const id = raw.slice(i + 1);
  return Number.isNaN(at.getTime()) || !id ? null : { at, id };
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

  const limit = Math.min(200, Math.max(1, parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10) || 50));
  // Keyset pagination on (lastSeenAt, id): a live heartbeat moves a visitor
  // to the top between requests, which made offset pages repeat one visitor
  // and skip another. "cursor" = the last row's `${lastSeenAt}|${id}`.
  const cursor = parseCursor(req.nextUrl.searchParams.get("cursor"));

  const visitorWhere: Prisma.BuyerVisitorWhereInput = {
    pageId,
    ...(sinceDate ? { lastSeenAt: { gte: sinceDate } } : {}),
  };
  const sessionWhere = sinceDate ? { lastActiveAt: { gte: sinceDate } } : {};
  const pageWhere: Prisma.BuyerVisitorWhereInput = cursor
    ? {
        AND: [
          visitorWhere,
          {
            OR: [
              { lastSeenAt: { lt: cursor.at } },
              { lastSeenAt: cursor.at, id: { lt: cursor.id } },
            ],
          },
        ],
      }
    : visitorWhere;

  const [visitors, totalVisitorCount, returningCount, highIntentCount, scoreAgg] =
    await Promise.all([
      prisma.buyerVisitor.findMany({
        where: pageWhere,
        take: limit + 1,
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
        orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
      }),
      prisma.buyerVisitor.count({ where: visitorWhere }),
      // Returning = came back during the range (a return-visit session in it),
      // matching the per-row in-range session counts.
      prisma.buyerVisitor.count({
        where: { ...visitorWhere, sessions: { some: { ...sessionWhere, isReturn: true } } },
      }),
      prisma.buyerVisitor.count({ where: { ...visitorWhere, ...HIGH_INTENT_VISITOR_WHERE } }),
      prisma.buyerVisitor.aggregate({ where: visitorWhere, _avg: { engagementScore: true } }),
    ]);

  const hasMore = visitors.length > limit;
  if (hasMore) visitors.length = limit;
  const ids = visitors.map((v) => v.id);

  const [totals, highIntentRows, pricingRows] = ids.length
    ? await Promise.all([
        // Range totals over *all* in-range sessions, not only the listed ones.
        prisma.buyerSession.groupBy({
          by: ["visitorId"],
          where: { visitorId: { in: ids }, ...sessionWhere },
          _sum: { duration: true },
          _count: { _all: true },
        }),
        // Intent is a property of the visitor (all-time), decided by the same
        // HIGH_INTENT_VISITOR_WHERE the summary count and every other surface use.
        prisma.buyerVisitor.findMany({
          where: { id: { in: ids }, ...HIGH_INTENT_VISITOR_WHERE },
          select: { id: true },
        }),
        prisma.buyerVisitor.findMany({
          where: {
            id: { in: ids },
            sessions: { some: { tabViews: { some: { tabName: { contains: "pric", mode: "insensitive" } } } } },
          },
          select: { id: true },
        }),
      ])
    : [[], [], []];
  const totalsMap = new Map(totals.map((t) => [t.visitorId, t]));
  const highIntentIds = new Set(highIntentRows.map((r) => r.id));
  const pricingIds = new Set(pricingRows.map((r) => r.id));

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

    const pricingTabViewed = pricingIds.has(v.id);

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
      intent: highIntentIds.has(v.id)
        ? ("High Intent" as const)
        : getIntentLabel(v.engagementScore, false, false),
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
      limit,
      total: totalVisitorCount,
      nextCursor:
        hasMore && rows.length
          ? `${rows[rows.length - 1].lastSeenAt}|${rows[rows.length - 1].visitorId}`
          : null,
    },
  });
});
