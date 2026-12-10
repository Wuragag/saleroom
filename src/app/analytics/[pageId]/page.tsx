import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText, Globe } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ActivityTimeline } from "@/components/activity-timeline";
import { AnalyticsStatCards } from "@/components/analytics-stat-cards";
import { BuyerAnalyticsPanel } from "@/components/buyer-analytics-panel";
import { PageAnalyticsActions } from "@/components/page-analytics-actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { SectionEngagementPanel } from "@/components/section-engagement-panel";
import { SegmentedLinks } from "@/components/analytics-range-tabs";
import { ViewsChart } from "@/components/views-chart";
import {
  ANALYTICS_RANGES,
  DEFAULT_RANGE,
  RANGE_LABEL,
  buildDailySeries,
  parseRange,
  rangeWindow,
} from "@/lib/analytics-overview";
import { dailyViewCounts } from "@/lib/analytics-queries";
import { highIntentVisitorWhere } from "@/lib/engagement-score";
import { formatDuration, formatRelativeTime } from "@/lib/format-utils";
import { prisma } from "@/lib/prisma";
import { aggregateSections, mergeWithPageTabs } from "@/lib/section-engagement";
import { checkPageAccess } from "@/lib/team-auth";

function formatDate(date: Date) {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function PageAnalyticsDetail({
  params,
  searchParams,
}: {
  params: Promise<{ pageId: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  const { pageId } = await params;
  const range = parseRange((await searchParams).range);
  const win = rangeWindow(range);

  const viewAccess = await checkPageAccess(pageId, "view");
  if (!viewAccess.session) redirect("/auth/signin");
  if (!viewAccess.authorized) notFound();

  const [editAccess, page] = await Promise.all([
    checkPageAccess(pageId, "edit"),
    prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        title: true,
        slug: true,
        published: true,
        updatedAt: true,
        createdAt: true,
        visibility: true,
        lockedById: true,
        lockedBy: { select: { name: true } },
      },
    }),
  ]);

  if (!page) notFound();

  const [
    viewStats,
    highIntentCount,
    tabs,
    buyerSessions,
    daily,
  ] = await Promise.all([
    prisma.pageView.aggregate({
      where: { pageId },
      _count: { id: true },
      _sum: { duration: true },
      _max: { createdAt: true },
    }),
    prisma.buyerVisitor.count({
      where: { pageId, ...highIntentVisitorWhere() },
    }),
    prisma.tab.findMany({
      where: { pageId },
      select: { id: true, name: true },
      orderBy: { order: "asc" },
    }),
    // Totals across *all* sessions, computed in the database (this used to
    // fold an arbitrary, unordered 1000-session subset with no scroll data).
    prisma.$queryRaw<
      { tabId: string; tabName: string; duration: bigint; viewCount: bigint; maxScroll: number | null }[]
    >`
      WITH tv AS (
        SELECT t."tabId",
               MAX(t."tabName") AS "tabName",
               SUM(t."duration")::bigint AS "duration",
               SUM(t."viewCount")::bigint AS "viewCount"
        FROM "BuyerTabView" t
        JOIN "BuyerSession" s ON s."id" = t."sessionId"
        WHERE s."pageId" = ${pageId}
        GROUP BY t."tabId"
      ),
      -- One pass over the page's scroll events. tabId is pulled with a regex
      -- (metadata is JSON.stringify output) instead of a ::jsonb cast, so a
      -- malformed legacy row can never fail the whole page.
      scroll AS (
        SELECT substring(e."metadata" FROM '"tabId":"([^"]+)"') AS "tabId",
               MAX(substring(e."type" FROM 8)::int) AS "maxScroll"
        FROM "BuyerEvent" e
        JOIN "BuyerSession" s ON s."id" = e."sessionId"
        WHERE s."pageId" = ${pageId}
          AND e."type" IN ('SCROLL_25', 'SCROLL_50', 'SCROLL_75', 'SCROLL_100')
        GROUP BY 1
      )
      SELECT tv.*, scroll."maxScroll"
      FROM tv
      LEFT JOIN scroll ON scroll."tabId" = tv."tabId"
    `,
    dailyViewCounts([pageId], win.start, win.end),
  ]);

  const totalViews = viewStats._count.id;
  const totalDuration = viewStats._sum.duration ?? 0;
  const lastViewedAt = viewStats._max.createdAt;

  // Deck-order section engagement across all buyer sessions; unopened tabs
  // stay visible as explicit "Not viewed" rows.
  const sections = mergeWithPageTabs(
    aggregateSections([
      {
        tabViews: buyerSessions.map((r) => ({
          tabId: r.tabId,
          tabName: r.tabName,
          duration: Number(r.duration),
          viewCount: Number(r.viewCount),
        })),
        scrollEvents: buyerSessions.map((r) => ({ tabId: r.tabId, depth: r.maxScroll ?? 0 })),
      },
    ]),
    tabs
  );

  // A page is typically shared with one or two buyers, so the headline
  // metrics are the deal-pulse questions a rep asks after sending it:
  // opened? coming back? reading deeply? ready to act? Per-visitor detail
  // lives in the Buyer Analytics table below.
  const statCards = [
    {
      label: "Last Viewed",
      value: lastViewedAt ? formatRelativeTime(lastViewedAt.toISOString()) : "Not yet",
      icon: "Activity",
      description: "Most recent visit to this page",
    },
    {
      label: "Views",
      value: totalViews.toLocaleString(),
      icon: "Eye",
      description: "Total opens — repeat views signal interest",
    },
    {
      label: "Time Spent",
      value: formatDuration(totalDuration),
      icon: "Clock",
      description: "Combined viewing time across all visits",
    },
    {
      label: "High Intent",
      value: highIntentCount.toLocaleString(),
      icon: "Target",
      description: "Visitors who clicked a CTA, viewed pricing, or scored 70+",
    },
  ];

  return (
    <AppShell>
      <PageContainer size="lg" className="p-0">
        <div className="mb-4">
          <Button asChild variant="ghost" size="sm" className="rounded-lg gap-1.5 px-2">
            <Link href="/analytics">
              <ArrowLeft className="h-3.5 w-3.5" />
              Analytics
            </Link>
          </Button>
        </div>

        <PageHeader
          title={page.title}
          className="mb-5"
          actions={
            <PageAnalyticsActions
              pageId={page.id}
              slug={page.slug}
              title={page.title}
              published={page.published}
              canShare={editAccess.authorized}
            />
          }
        />

        <div className="mb-6 flex flex-wrap items-center gap-2">
          {page.published ? (
            <Badge variant="success" className="gap-1 rounded-full">
              <Globe className="h-3 w-3" />
              Published
            </Badge>
          ) : (
            <Badge variant="neutral" className="gap-1 rounded-full">
              <FileText className="h-3 w-3" />
              Draft
            </Badge>
          )}
          <Badge variant={page.visibility === "PRIVATE" ? "warning" : "neutral"} className="rounded-full">
            {page.visibility === "PRIVATE" ? "Private" : "Team visible"}
          </Badge>
          {page.lockedById && (
            <Badge variant="warning" className="rounded-full">
              Locked by {page.lockedBy?.name ?? "another user"}
            </Badge>
          )}
          <span className="text-xs text-muted-foreground">
            Created {formatDate(page.createdAt)}
          </span>
          <span className="text-xs text-muted-foreground" aria-hidden="true">·</span>
          <span className="text-xs text-muted-foreground">
            Updated {formatRelativeTime(page.updatedAt.toISOString())}
          </span>
          {page.published && (
            <>
              <span className="text-xs text-muted-foreground" aria-hidden="true">·</span>
              <Link
                href={`/p/${page.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <Globe className="h-3 w-3" />
                /p/{page.slug}
              </Link>
            </>
          )}
        </div>

        <AnalyticsStatCards cards={statCards} />

        <ViewsChart
          className="mb-6"
          points={buildDailySeries(daily, win.start, win.days)}
          description={`Opens of this page per day, last ${RANGE_LABEL[range]} (UTC)`}
          emptyText={
            page.published
              ? `No views in the last ${RANGE_LABEL[range]}`
              : "Publish this page to start collecting views"
          }
          actions={
            <SegmentedLinks
              label="Reporting period"
              value={range}
              options={ANALYTICS_RANGES.map((r) => ({
                value: r,
                label: RANGE_LABEL[r],
                href: r === DEFAULT_RANGE ? `/analytics/${page.id}` : `/analytics/${page.id}?range=${r}`,
              }))}
            />
          }
        />

        <div className="mb-6">
          <SectionEngagementPanel sections={sections} />
        </div>

        <BuyerAnalyticsPanel pageId={page.id} />

        <div className="mt-6">
          <ActivityTimeline pageId={page.id} />
        </div>
      </PageContainer>
    </AppShell>
  );
}
