/**
 * POST /api/buyer/session
 *
 * Start or resume a buyer session.
 * Body: { visitorId: string; pageId: string }
 *   visitorId — UUID generated client-side, stored in localStorage
 *   pageId    — public page ID
 *
 * Returns: { sessionId, writeToken, visitorDbId, isReturn } — or
 * { skipped: true } for bots and for the page's own seller/team (not buyer
 * engagement).
 *   writeToken — must accompany every write to this session
 *                (x-buyer-token header; see lib/buyer-write-token.ts)
 */

import { NextRequest, NextResponse } from "next/server";
import { hashVisitorId } from "@/lib/visitor-hash";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { isBotUserAgent } from "@/lib/bot-detect";
import { isInternalViewer } from "@/lib/internal-viewer";
import { queueBuyerAlert } from "@/lib/buyer-alerts";
import { signBuyerWriteToken } from "@/lib/buyer-write-token";
import { pageAuthSecret, passesBuyerGates, refCookieName } from "@/lib/page-gate";

// 30-minute inactivity window (ms)
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

// Rate limit: 20 session creations per minute per IP
const limiter = rateLimit({ limit: 20, window: "60s", prefix: "buyer-session" });

export const POST = withErrorHandler(async (req: NextRequest) => {
  try {
    // Keep crawlers/preview fetchers out of analytics (200 so clients stay silent)
    if (isBotUserAgent(req.headers.get("user-agent"))) {
      return NextResponse.json({ skipped: true });
    }

    // Rate limit check
    const ip = getClientIp(req);
    const { success } = await limiter.limit(ip);
    if (!success) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await safeJson<{ visitorId?: unknown; pageId?: unknown; refToken?: unknown }>(req);
    const visitorId = typeof body?.visitorId === "string" ? body.visitorId : "";
    const pageId = typeof body?.pageId === "string" ? body.pageId : "";
    const refToken = typeof body?.refToken === "string" ? body.refToken : undefined;

    if (!visitorId || !pageId || visitorId.length > 128 || pageId.length > 64) {
      return NextResponse.json({ error: "Missing visitorId or pageId" }, { status: 400 });
    }

    // Only published pages accumulate analytics
    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        published: true,
        password: true,
        requireEmail: true,
        title: true,
        userId: true,
        teamId: true,
      },
    });
    if (!page?.published) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }
    // Only a visitor who got past the page's gates (email / password) can
    // start a session: otherwise anyone with a page id could write analytics
    // (and text the seller's assistant reads) for a page they can't open.
    // The tracker only mounts behind the gates, so real visitors pass.
    // The page hands its tracker the visitor's validated ref token, which is
    // the same bearer secret as the ref cookie — accept it in its place, so
    // ref cookies scoped to "/p/" (never sent to /api/) still pass the email
    // gate. buyerGateState re-checks that it belongs to this page.
    const gateCookies = {
      get: (name: string) =>
        req.cookies.get(name) ??
        (name === refCookieName(pageId) && refToken ? { value: refToken } : undefined),
    };
    if (!(await passesBuyerGates(page, gateCookies))) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }

    // The seller (or a teammate) opening their own live link is QA, not
    // buyer engagement. The client treats a missing sessionId as "don't track".
    if (await isInternalViewer(page)) {
      return NextResponse.json({ skipped: true, reason: "internal" });
    }

    // Resolve refToken to a contactId (if valid)
    let contactId: string | null = null;
    let contactLabel = "";
    if (typeof refToken === "string" && refToken) {
      const contact = await prisma.pageContact.findUnique({
        where: { refToken },
        select: { id: true, pageId: true, name: true, email: true },
      });
      if (contact?.pageId === pageId) {
        contactId = contact.id;
        contactLabel = contact.name?.trim() || contact.email;
      }
    }

    const visitorHash = hashVisitorId(visitorId, pageId);
    const now = new Date();

    // Atomic: upsert visitor, decide new vs resumed session
    const result = await prisma.$transaction(async (tx) => {
      // Upsert visitor
      const visitor = await tx.buyerVisitor.upsert({
        where: { visitorHash_pageId: { visitorHash, pageId } },
        update: { lastSeenAt: now },
        create: {
          visitorHash,
          pageId,
          contactId,
          firstSeenAt: now,
          lastSeenAt: now,
          totalSessions: 0,
          engagementScore: 0,
          ctaClicked: false,
        },
      });

      // No retroactive identity: a visitor first seen anonymously is NOT
      // relabelled when a personal link later turns up in their browser. That
      // used to hand an anonymous colleague's whole history to whichever
      // contact's link was forwarded to them.

      // Check for a recent session (within timeout window)
      const recentSession = await tx.buyerSession.findFirst({
        where: {
          visitorId: visitor.id,
          lastActiveAt: { gte: new Date(now.getTime() - SESSION_TIMEOUT_MS) },
        },
        orderBy: { lastActiveAt: "desc" },
      });

      if (recentSession) {
        // Resume — return accumulated state so the client can keep sending
        // absolute totals instead of restarting from zero
        await tx.buyerSession.update({
          where: { id: recentSession.id },
          data: { lastActiveAt: now },
        });
        const tabViews = await tx.buyerTabView.findMany({
          where: { sessionId: recentSession.id },
          select: { tabId: true, tabName: true, duration: true, viewCount: true },
        });
        // Current recorders give every page load its own stream and need no
        // resume state. Browsers still running the pre-stream bundle write the
        // legacy "" stream and must resume after its highest chunk — kept for
        // one release so a deploy doesn't overwrite their earlier chunks.
        const legacyMax = await tx.sessionRecording.aggregate({
          where: { sessionId: recentSession.id, streamId: "" },
          _max: { chunkIndex: true },
        });
        const recordingChunkCount = (legacyMax._max.chunkIndex ?? -1) + 1;
        return { session: recentSession, visitor, isNew: false, tabViews, recordingChunkCount };
      }

      // New session
      const isReturn = visitor.totalSessions > 0;
      const session = await tx.buyerSession.create({
        data: {
          visitorId: visitor.id,
          pageId,
          startedAt: now,
          lastActiveAt: now,
          duration: 0,
          engagementScore: 0,
          isReturn,
        },
      });

      await tx.buyerVisitor.update({
        where: { id: visitor.id },
        data: { totalSessions: { increment: 1 } },
      });

      // Forward detection: a contact's personal link opened by a browser this
      // page has never seen, while that contact already has a visitor here —
      // a second device, or the link was forwarded to a colleague.
      let forwarded = false;
      if (visitor.totalSessions === 0 && visitor.contactId) {
        const others = await tx.buyerVisitor.count({
          where: { contactId: visitor.contactId, pageId, id: { not: visitor.id } },
        });
        if (others > 0) {
          await tx.buyerSignal.create({
            data: { pageId, type: "FORWARDED", contactId: visitor.contactId, visitorId: visitor.id },
          });
          forwarded = true;
        }
      }

      return { session, visitor, isNew: true, forwarded };
    });

    if (result.isNew && "forwarded" in result && result.forwarded) {
      queueBuyerAlert(pageId, {
        kind: "forwarded",
        pageTitle: page.title,
        who: contactLabel || "A contact",
        analyticsUrl: `${req.nextUrl.origin}/analytics/${pageId}`,
      });
    }

    // The "someone is reading your page" alert is sent from the heartbeat
    // once the visit is real (≥10s visible or a CTA click) — see
    // src/lib/buyer-engagement.ts. Sending it here, at session start, fired
    // for every bounce and link-preview tab.

    return NextResponse.json({
      sessionId: result.session.id,
      writeToken: signBuyerWriteToken(result.session.id, pageAuthSecret()),
      visitorDbId: result.visitor.id,
      isReturn: result.session.isReturn,
      isNew: result.isNew,
      ...(result.isNew
        ? {}
        : {
            resumed: true,
            duration: result.session.duration,
            tabViews: result.tabViews ?? [],
            recordingChunkCount: result.recordingChunkCount ?? 0, // legacy clients only
          }),
    });
  } catch (err: unknown) {
    // FK violation on pageId means the page doesn't exist
    const message = err instanceof Error ? err.message : "";
    if (message.includes("Foreign key constraint") || message.includes("violates foreign key")) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }
    console.error("[buyer/session POST]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
});
