/**
 * Database reads for the Analytics screens. The rules (windows, sorting,
 * intent ranking) live in the pure `analytics-overview.ts`; this file only
 * fetches. Callers pass page ids they have already access-checked.
 */
import { prisma } from "@/lib/prisma";
import { INTENT_ACTIVE_DAYS, WARM_SCORE } from "@/lib/engagement-score";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Page views per UTC day in [start, end). */
export async function dailyViewCounts(
  pageIds: string[],
  start: Date,
  end: Date
): Promise<{ day: string; count: number }[]> {
  if (pageIds.length === 0) return [];
  const rows = await prisma.$queryRaw<{ day: string; count: bigint }[]>`
    SELECT to_char(DATE_TRUNC('day', "createdAt"), 'YYYY-MM-DD') AS day,
           COUNT(*)::bigint AS count
    FROM "PageView"
    WHERE "pageId" = ANY(${pageIds})
      AND "createdAt" >= ${start}
      AND "createdAt" < ${end}
    GROUP BY 1
  `;
  return rows.map((r) => ({ day: r.day, count: Number(r.count) }));
}

/** Views and average visible time in [start, end). */
export async function viewTotals(pageIds: string[], start: Date, end: Date) {
  if (pageIds.length === 0) return { views: 0, avgDuration: 0 };
  const agg = await prisma.pageView.aggregate({
    where: { pageId: { in: pageIds }, createdAt: { gte: start, lt: end } },
    _count: { id: true },
    _avg: { duration: true },
  });
  return { views: agg._count.id, avgDuration: Math.round(agg._avg.duration ?? 0) };
}

/**
 * Distinct buyer visitors with a session overlapping [start, end), per page.
 * A visitor row is one browser on one page, so summing pages matches the
 * per-page column.
 */
export async function visitorsByPage(
  pageIds: string[],
  start: Date,
  end: Date
): Promise<Map<string, number>> {
  if (pageIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<{ pageId: string; count: bigint }[]>`
    SELECT "pageId", COUNT(DISTINCT "visitorId")::bigint AS count
    FROM "BuyerSession"
    WHERE "pageId" = ANY(${pageIds})
      AND "lastActiveAt" >= ${start}
      AND "startedAt" < ${end}
    GROUP BY "pageId"
  `;
  return new Map(rows.map((r) => [r.pageId, Number(r.count)]));
}

export function sumMap(m: Map<string, number>): number {
  let total = 0;
  for (const v of m.values()) total += v;
  return total;
}

/** Link clicks and form responses in [start, end). */
export async function actionTotals(pageIds: string[], start: Date, end: Date) {
  if (pageIds.length === 0) return { linkClicks: 0, formResponses: 0 };
  const [linkClicks, formResponses] = await Promise.all([
    prisma.pageEvent.count({
      where: { pageId: { in: pageIds }, type: "link_click", createdAt: { gte: start, lt: end } },
    }),
    prisma.formSubmission.count({
      where: { pageId: { in: pageIds }, createdAt: { gte: start, lt: end } },
    }),
  ]);
  return { linkClicks, formResponses };
}

/**
 * Visitors who can currently read High Intent or Warm: active within the
 * intent window and with at least a Warm signal. Final labelling and order
 * happen in `rankFollowUps`.
 */
export async function followUpCandidates(pageIds: string[], now: Date = new Date()) {
  if (pageIds.length === 0) return [];
  return prisma.buyerVisitor.findMany({
    where: {
      pageId: { in: pageIds },
      lastSeenAt: { gte: new Date(now.getTime() - INTENT_ACTIVE_DAYS * DAY_MS) },
      OR: [
        { ctaClicked: true },
        { pricingTabViewed: true },
        { engagementScore: { gte: WARM_SCORE } },
      ],
    },
    orderBy: { lastSeenAt: "desc" },
    take: 200,
    select: {
      id: true,
      visitorHash: true,
      engagementScore: true,
      ctaClicked: true,
      pricingTabViewed: true,
      lastSeenAt: true,
      totalSessions: true,
      page: { select: { id: true, title: true } },
      contact: { select: { name: true, email: true, company: true } },
    },
  });
}
