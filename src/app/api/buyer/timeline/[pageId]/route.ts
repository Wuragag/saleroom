/**
 * GET /api/buyer/timeline/[pageId]?cursor=&limit=50&range=30d&visitorId=&types=
 *
 * Returns a reverse-chronological activity timeline for a page.
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { checkPageAccessFor } from "@/lib/team-auth";
import { buyerEventDetail } from "@/lib/buyer-events";
import { extractEmailFromFormData } from "@/lib/timeline-utils";
import { withErrorHandler } from "@/lib/api-error";
import type { TimelineEvent, TimelineEventType, TimelineVisitor } from "@/types";

function getRangeDate(range: string): Date | null {
  const now = new Date();
  if (range === "7d") return new Date(now.getTime() - 7 * 86400000);
  if (range === "30d") return new Date(now.getTime() - 30 * 86400000);
  return null;
}

export const GET = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ pageId: string }> }
) => {
    const session = await auth();
    if (!session?.user?.id)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { pageId } = await params;
    const url = req.nextUrl.searchParams;
    const range = url.get("range") ?? "30d";
    const cursorParam = url.get("cursor"); // "timestamp|lastId" or legacy ISO timestamp
    const rawLimit = Number.parseInt(url.get("limit") ?? "50", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;
    const visitorFilter = url.get("visitorId");
    const typeFilter = url.get("types")?.split(",").filter(Boolean) as TimelineEventType[] | undefined;

    // Buyer data follows page visibility — the central page ACL decides.
    const access = await checkPageAccessFor(session.user.id, pageId, "view");
    if (!access.authorized) {
      const status = access.reason === "Page not found" ? 404 : 403;
      return NextResponse.json({ error: access.reason }, { status });
    }

    const sinceDate = getRangeDate(range);

    // Parse composite cursor: "timestamp|lastEventId"
    let cursorDate: Date | undefined;
    let cursorLastId: string | undefined;
    if (cursorParam) {
      const pipeIdx = cursorParam.indexOf("|");
      if (pipeIdx !== -1) {
        cursorDate = new Date(cursorParam.slice(0, pipeIdx));
        cursorLastId = cursorParam.slice(pipeIdx + 1);
      } else {
        // Legacy: plain ISO timestamp
        cursorDate = new Date(cursorParam);
      }
    }

    if (cursorDate && Number.isNaN(cursorDate.getTime())) {
      cursorDate = undefined;
      cursorLastId = undefined;
    }

    // Build date filter — use lte for cursor to include same-timestamp events
    const dateFilter = (field: string) => {
      const conditions: Record<string, Date>[] = [];
      if (sinceDate) conditions.push({ gte: sinceDate });
      if (cursorDate) conditions.push({ lte: cursorDate });
      return conditions.length > 0
        ? { [field]: Object.assign({}, ...conditions) }
        : {};
    };

    // Gather visitor IDs for filtering if needed
    let visitorIds: string[] | undefined;
    if (visitorFilter) {
      visitorIds = [visitorFilter];
    }

    // ── Run 7 parallel queries ──
    const [
      firstVisitSessions,
      returnVisitSessions,
      tabViews,
      buyerEvents,
      formSubmissions,
      pageEvents,
      completedMapItems,
      signals,
    ] = await Promise.all([
      // 1. First visits (BuyerSession where isReturn=false)
      prisma.buyerSession.findMany({
        where: {
          pageId,
          isReturn: false,
          ...(visitorIds ? { visitorId: { in: visitorIds } } : {}),
          ...dateFilter("startedAt"),
        },
        include: { visitor: { select: { id: true, visitorHash: true, contact: { select: { email: true, name: true } } } } },
        orderBy: { startedAt: "desc" },
        take: limit + 1,
      }),

      // 2. Return visits
      prisma.buyerSession.findMany({
        where: {
          pageId,
          isReturn: true,
          ...(visitorIds ? { visitorId: { in: visitorIds } } : {}),
          ...dateFilter("startedAt"),
        },
        include: {
          visitor: { select: { id: true, visitorHash: true, totalSessions: true, contact: { select: { email: true, name: true } } } },
        },
        orderBy: { startedAt: "desc" },
        take: limit + 1,
      }),

      // 3. Tab views (duration >= 30s)
      prisma.buyerTabView.findMany({
        where: {
          session: {
            pageId,
            ...(visitorIds ? { visitorId: { in: visitorIds } } : {}),
          },
          duration: { gte: 30 },
          ...dateFilter("lastViewedAt"),
        },
        include: {
          session: {
            select: { visitor: { select: { id: true, visitorHash: true, contact: { select: { email: true, name: true } } } } },
          },
        },
        orderBy: { lastViewedAt: "desc" },
        take: limit + 1,
      }),

      // 4. Buyer events (CTA_CLICK, FILE_DOWNLOAD)
      prisma.buyerEvent.findMany({
        where: {
          session: {
            pageId,
            ...(visitorIds ? { visitorId: { in: visitorIds } } : {}),
          },
          type: { in: ["CTA_CLICK", "FILE_DOWNLOAD"] },
          ...dateFilter("createdAt"),
        },
        include: {
          session: {
            select: { visitor: { select: { id: true, visitorHash: true, contact: { select: { email: true, name: true } } } } },
          },
        },
        orderBy: { createdAt: "desc" },
        take: limit + 1,
      }),

      // 5. Form submissions
      (!visitorFilter
        ? prisma.formSubmission.findMany({
            where: { pageId, ...dateFilter("createdAt") },
            orderBy: { createdAt: "desc" },
            take: limit + 1,
          })
        : Promise.resolve([])),

      // 6. Page events (share)
      (!visitorFilter
        ? prisma.pageEvent.findMany({
            where: { pageId, type: "share", ...dateFilter("createdAt") },
            orderBy: { createdAt: "desc" },
            take: limit + 1,
          })
        : Promise.resolve([])),

      // 7. Completed MAP items
      (!visitorFilter
        ? prisma.mapItem.findMany({
            where: {
              map: { pageId },
              completed: true,
              ...dateFilter("updatedAt"),
            },
            include: { map: { select: { pageId: true } } },
            orderBy: { updatedAt: "desc" },
            take: limit + 1,
          })
        : Promise.resolve([])),

      // 8. Buyer signals (forwarded link / new stakeholder)
      prisma.buyerSignal.findMany({
        where: {
          pageId,
          ...(visitorIds
            ? { OR: [{ visitorId: { in: visitorIds } }, { contact: { visitors: { some: { id: { in: visitorIds } } } } }] }
            : {}),
          ...dateFilter("createdAt"),
        },
        include: {
          contact: { select: { email: true, name: true } },
          visitor: { select: { id: true, visitorHash: true } },
        },
        orderBy: { createdAt: "desc" },
        take: limit + 1,
      }),
    ]);

    // ── Normalize into TimelineEvent[] ──
    const events: TimelineEvent[] = [];

    for (const s of firstVisitSessions) {
      events.push({
        id: `fv-${s.id}`,
        type: "first_visit",
        timestamp: s.startedAt.toISOString(),
        visitorHash: s.visitor.visitorHash.slice(0, 8),
        visitorId: s.visitor.id,
        visitorEmail: s.visitor.contact?.email ?? null,
        detail: { ...(s.visitor.contact?.name ? { contactName: s.visitor.contact.name } : {}) },
        isSeller: false,
      });
    }

    for (const s of returnVisitSessions) {
      events.push({
        id: `rv-${s.id}`,
        type: "return_visit",
        timestamp: s.startedAt.toISOString(),
        visitorHash: s.visitor.visitorHash.slice(0, 8),
        visitorId: s.visitor.id,
        visitorEmail: s.visitor.contact?.email ?? null,
        detail: { totalSessions: s.visitor.totalSessions, ...(s.visitor.contact?.name ? { contactName: s.visitor.contact.name } : {}) },
        isSeller: false,
      });
    }

    for (const tv of tabViews) {
      events.push({
        id: `tv-${tv.id}`,
        type: "tab_viewed",
        timestamp: tv.lastViewedAt.toISOString(),
        visitorHash: tv.session.visitor.visitorHash.slice(0, 8),
        visitorId: tv.session.visitor.id,
        visitorEmail: tv.session.visitor.contact?.email ?? null,
        detail: { tabName: tv.tabName, duration: tv.duration },
        isSeller: false,
      });
    }

    for (const ev of buyerEvents) {
      const type: TimelineEventType =
        ev.type === "CTA_CLICK" ? "cta_clicked" : "file_downloaded";
      const meta = buyerEventDetail(ev.type, ev.metadata);
      events.push({
        id: `be-${ev.id}`,
        type,
        timestamp: ev.createdAt.toISOString(),
        visitorHash: ev.session.visitor.visitorHash.slice(0, 8),
        visitorId: ev.session.visitor.id,
        visitorEmail: ev.session.visitor.contact?.email ?? null,
        detail: meta,
        isSeller: false,
      });
    }

    for (const fs of formSubmissions) {
      const email = extractEmailFromFormData(fs.data);
      events.push({
        id: `fs-${fs.id}`,
        type: "form_submitted",
        timestamp: fs.createdAt.toISOString(),
        visitorHash: null,
        visitorId: null,
        visitorEmail: email,
        detail: email ? { email } : {},
        isSeller: false,
      });
    }

    for (const pe of pageEvents) {
      events.push({
        id: `pe-${pe.id}`,
        type: "link_shared",
        timestamp: pe.createdAt.toISOString(),
        visitorHash: null,
        visitorId: null,
        visitorEmail: null,
        detail: {},
        isSeller: true,
      });
    }

    for (const sig of signals) {
      const forwarded = sig.type === "FORWARDED";
      events.push({
        id: `sg-${sig.id}`,
        type: forwarded ? "link_forwarded" : "stakeholder_discovered",
        timestamp: sig.createdAt.toISOString(),
        visitorHash: sig.visitor ? sig.visitor.visitorHash.slice(0, 8) : null,
        visitorId: sig.visitor?.id ?? null,
        visitorEmail: sig.contact?.email ?? null,
        detail: forwarded
          ? { contact: sig.contact?.name || sig.contact?.email || "A contact" }
          : { email: sig.contact?.email ?? "" },
        isSeller: false,
      });
    }

    for (const mi of completedMapItems) {
      events.push({
        id: `mi-${mi.id}`,
        type: "map_item_completed",
        timestamp: mi.updatedAt.toISOString(),
        visitorHash: null,
        visitorId: null,
        visitorEmail: null,
        detail: { title: mi.title, ownerType: mi.ownerType, ownerName: mi.ownerName },
        isSeller: mi.ownerType === "seller",
      });
    }

    // ── Apply type filter ──
    const filtered = typeFilter?.length
      ? events.filter((e) => typeFilter.includes(e.type))
      : events;

    // ── Sort desc by timestamp, stable by id ──
    filtered.sort((a, b) => {
      const diff = new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });

    // ── Skip past the cursor's last seen event ──
    let startIdx = 0;
    if (cursorLastId) {
      const idx = filtered.findIndex((e) => e.id === cursorLastId);
      if (idx !== -1) startIdx = idx + 1;
    }

    // ── Cursor-based pagination ──
    const remaining = filtered.slice(startIdx);
    const hasMore = remaining.length > limit;
    const page_events = remaining.slice(0, limit);
    const lastEvent = page_events[page_events.length - 1];
    const nextCursor = hasMore && lastEvent
      ? `${lastEvent.timestamp}|${lastEvent.id}`
      : null;

    // ── Build visitor list for filter dropdown (first request only) ──
    let visitors: TimelineVisitor[] = [];
    if (!cursorParam) {
      const allVisitors = await prisma.buyerVisitor.findMany({
        where: { pageId },
        select: { id: true, visitorHash: true, contact: { select: { email: true, name: true } } },
        orderBy: { lastSeenAt: "desc" },
        take: 100,
      });
      visitors = allVisitors.map((v) => ({
        id: v.id,
        hash: v.contact?.name ?? v.contact?.email ?? v.visitorHash.slice(0, 8),
        email: v.contact?.email ?? null,
      }));
    }

    return NextResponse.json({
      events: page_events,
      nextCursor,
      visitors,
    });
});
