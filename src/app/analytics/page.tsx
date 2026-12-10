import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { highIntentVisitorWhere } from "@/lib/engagement-score";
import { accessiblePageWhere, getUserTeamId } from "@/lib/team-auth";
import {
  ANALYTICS_RANGES,
  DEFAULT_RANGE,
  DEFAULT_SORT,
  RANGE_LABEL,
  STATUS_FILTERS,
  buildDailySeries,
  filterByStatus,
  parseRange,
  parseSort,
  parseStatus,
  periodChange,
  rangeWindow,
  rankFollowUps,
  sortPageRows,
  type AnalyticsRange,
  type PageRow,
  type PageSort,
  type StatusFilter,
} from "@/lib/analytics-overview";
import {
  actionTotals,
  dailyViewCounts,
  followUpCandidates,
  sumMap,
  viewTotals,
  visitorsByPage,
} from "@/lib/analytics-queries";
import { formatDuration } from "@/lib/format-utils";
import { AppShell } from "@/components/app-shell";
import { AnalyticsStatCards } from "@/components/analytics-stat-cards";
import { AnalyticsTable, AnalyticsTableEmpty } from "@/components/analytics-table";
import { AnalyticsFollowUp } from "@/components/analytics-follow-up";
import { SegmentedLinks } from "@/components/analytics-range-tabs";
import { ViewsChart } from "@/components/views-chart";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

const PAGE_SIZE = 50;
const FOLLOW_UP_LIMIT = 6;

const STATUS_LABEL: Record<StatusFilter, string> = {
  all: "All",
  published: "Published",
  draft: "Drafts",
};

interface Query {
  range: AnalyticsRange;
  sort: PageSort;
  status: StatusFilter;
  page: number;
}

/** URL for a view of this screen; defaults are left out so links stay short. */
function hrefFor(q: Query): string {
  const params = new URLSearchParams();
  if (q.range !== DEFAULT_RANGE) params.set("range", q.range);
  if (q.sort.key !== DEFAULT_SORT.key || q.sort.dir !== DEFAULT_SORT.dir) {
    params.set("sort", q.sort.key);
    params.set("dir", q.sort.dir);
  }
  if (q.status !== "all") params.set("status", q.status);
  if (q.page > 1) params.set("page", String(q.page));
  const qs = params.toString();
  return qs ? `/analytics?${qs}` : "/analytics";
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; range?: string; sort?: string; dir?: string; status?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");

  const sp = await searchParams;
  const query: Query = {
    range: parseRange(sp.range),
    sort: parseSort(sp.sort, sp.dir),
    status: parseStatus(sp.status),
    page: Math.max(1, parseInt(sp.page ?? "1", 10) || 1),
  };

  const now = new Date();
  const win = rangeWindow(query.range, now);

  const teamId = await getUserTeamId(session.user.id);
  const pages = await prisma.page.findMany({
    where: accessiblePageWhere(session.user.id, teamId),
    select: { id: true, title: true, published: true },
  });
  const pageIds = pages.map((p) => p.id);

  // Every number is computed over *all* accessible pages; only the table rows
  // are paged, after sorting, so "most viewed" is never just "most viewed of
  // the 50 most recently edited".
  const [
    current,
    previous,
    curVisitors,
    prevVisitors,
    curActions,
    prevActions,
    daily,
    viewsByPage,
    lastViewByPage,
    hotByPage,
    candidates,
  ] = await Promise.all([
    viewTotals(pageIds, win.start, win.end),
    viewTotals(pageIds, win.prevStart, win.start),
    visitorsByPage(pageIds, win.start, win.end),
    visitorsByPage(pageIds, win.prevStart, win.start),
    actionTotals(pageIds, win.start, win.end),
    actionTotals(pageIds, win.prevStart, win.start),
    dailyViewCounts(pageIds, win.start, win.end),
    prisma.pageView.groupBy({
      by: ["pageId"],
      where: { pageId: { in: pageIds }, createdAt: { gte: win.start, lt: win.end } },
      _count: { id: true },
      _avg: { duration: true },
    }),
    prisma.pageView.groupBy({
      by: ["pageId"],
      where: { pageId: { in: pageIds } },
      _max: { createdAt: true },
    }),
    prisma.buyerVisitor.groupBy({
      by: ["pageId"],
      where: { pageId: { in: pageIds }, ...highIntentVisitorWhere(now) },
      _count: { id: true },
    }),
    followUpCandidates(pageIds, now),
  ]);

  // ── KPI cards ────────────────────────────────────────────────────────────
  const visitorsNow = sumMap(curVisitors);
  const visitorsBefore = sumMap(prevVisitors);
  const statCards = [
    {
      label: "Views",
      value: current.views.toLocaleString("en-US"),
      icon: "Eye",
      description: "Times your published pages were opened",
      change: periodChange(current.views, previous.views),
    },
    {
      label: "Visitors",
      value: visitorsNow.toLocaleString("en-US"),
      icon: "Users",
      description: "Distinct buyers (per browser, per page) who visited",
      change: periodChange(visitorsNow, visitorsBefore),
    },
    {
      label: "Avg. time",
      value: formatDuration(current.avgDuration),
      icon: "Clock",
      description: "Average time a page was actually on screen, per view",
      change: periodChange(current.avgDuration, previous.avgDuration),
    },
    {
      label: "Link clicks",
      value: curActions.linkClicks.toLocaleString("en-US"),
      icon: "Link2",
      description: "Clicks on links inside your pages",
      change: periodChange(curActions.linkClicks, prevActions.linkClicks),
    },
    {
      label: "Form responses",
      value: curActions.formResponses.toLocaleString("en-US"),
      icon: "FileText",
      description: "Forms submitted by buyers",
      change: periodChange(curActions.formResponses, prevActions.formResponses),
    },
  ];

  // ── Chart ────────────────────────────────────────────────────────────────
  const series = buildDailySeries(daily, win.start, win.days);

  // ── Follow up ────────────────────────────────────────────────────────────
  const ranked = rankFollowUps(candidates, Infinity, now);
  const followUps = ranked.slice(0, FOLLOW_UP_LIMIT).map((v) => ({
    id: v.id,
    name: v.contact?.name ?? null,
    email: v.contact?.email ?? null,
    company: v.contact?.company ?? null,
    visitorHash: v.visitorHash.slice(0, 8),
    pageId: v.page.id,
    pageTitle: v.page.title,
    intent: v.intent,
    lastSeenAt: v.lastSeenAt.toISOString(),
    ctaClicked: v.ctaClicked,
    pricingTabViewed: v.pricingTabViewed,
    totalSessions: v.totalSessions,
  }));
  const highIntentTotal = ranked.filter((v) => v.intent === "High Intent").length;

  // ── Pages table ──────────────────────────────────────────────────────────
  const viewsMap = new Map(viewsByPage.map((v) => [v.pageId, v]));
  const lastViewMap = new Map(lastViewByPage.map((v) => [v.pageId, v._max.createdAt]));
  const hotMap = new Map(hotByPage.map((h) => [h.pageId, h._count.id]));
  const allRows: PageRow[] = pages.map((p) => {
    const v = viewsMap.get(p.id);
    return {
      id: p.id,
      title: p.title,
      published: p.published,
      views: v?._count.id ?? 0,
      visitors: curVisitors.get(p.id) ?? 0,
      avgDuration: Math.round(v?._avg.duration ?? 0),
      hot: hotMap.get(p.id) ?? 0,
      lastViewedAt: lastViewMap.get(p.id)?.toISOString() ?? null,
    };
  });
  const rows = sortPageRows(filterByStatus(allRows, query.status), query.sort);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(query.page, pageCount);
  const firstIndex = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(firstIndex, firstIndex + PAGE_SIZE);

  const rangeLabel = RANGE_LABEL[query.range];

  return (
    <AppShell>
      <PageContainer size="lg" className="p-0">
        <PageHeader
          title="Analytics"
          description="How buyers engage with your pages, and who to follow up with"
          className="mb-6"
          actions={
            <SegmentedLinks
              label="Reporting period"
              value={query.range}
              options={ANALYTICS_RANGES.map((r) => ({
                value: r,
                label: RANGE_LABEL[r],
                href: hrefFor({ ...query, range: r, page: 1 }),
              }))}
            />
          }
        />

        <AnalyticsStatCards cards={statCards} comparison={`vs previous ${rangeLabel}`} />

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-6">
          <ViewsChart
            className="lg:col-span-3"
            points={series}
            description={`Page views per day, last ${rangeLabel} (UTC)`}
            emptyText={`No views in the last ${rangeLabel}`}
          />
          <AnalyticsFollowUp
            className="lg:col-span-2"
            buyers={followUps}
            total={ranked.length}
            highIntentTotal={highIntentTotal}
          />
        </div>

        <section
          aria-labelledby="pages-heading"
          className="bg-card border border-border rounded-xl overflow-hidden shadow-elevation-1"
        >
          <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 id="pages-heading" className="text-sm font-semibold text-foreground">
                Pages
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Views, visitors and time cover the last {rangeLabel}; high intent is right now
              </p>
            </div>
            <SegmentedLinks
              label="Page status"
              value={query.status}
              options={STATUS_FILTERS.map((s) => ({
                value: s,
                label: STATUS_LABEL[s],
                href: hrefFor({ ...query, status: s, page: 1 }),
              }))}
            />
          </div>

          {visibleRows.length === 0 ? (
            <AnalyticsTableEmpty
              filtered={query.status !== "all" && allRows.length > 0}
              clearHref={hrefFor({ ...query, status: "all", page: 1 })}
            />
          ) : (
            <AnalyticsTable
              rows={visibleRows}
              sort={query.sort}
              hrefFor={(sort) => hrefFor({ ...query, sort, page: 1 })}
            />
          )}

          {rows.length > 0 && (
            <div className="px-5 py-3 border-t border-border flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground tabular-nums">
                {firstIndex + 1}–{firstIndex + visibleRows.length} of {rows.length}{" "}
                {rows.length === 1 ? "page" : "pages"}
              </p>
              {pageCount > 1 && (
                <div className="flex items-center gap-2">
                  {currentPage > 1 ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={hrefFor({ ...query, page: currentPage - 1 })}>Previous</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      Previous
                    </Button>
                  )}
                  {currentPage < pageCount ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={hrefFor({ ...query, page: currentPage + 1 })}>Next</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      Next
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </PageContainer>
    </AppShell>
  );
}
