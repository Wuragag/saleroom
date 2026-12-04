/**
 * POST /api/buyer/events
 *
 * Batch event insert.
 * Body: {
 *   sessionId: string;
 *   events: Array<{ type: string; metadata?: Record<string, unknown> }>
 * }
 *
 * Metadata is untrusted browser input: it is reduced to a per-type whitelist
 * of short typed fields (src/lib/buyer-events.ts) before storage, and a
 * tabId that isn't one of the page's tabs is dropped, with the tab name
 * always taken from the database.
 *
 * A CTA click or file download re-derives the session's engagement right
 * away (src/lib/buyer-engagement.ts), so High Intent and the "someone is
 * reading" alert don't wait for the next heartbeat.
 * Header: x-buyer-token — the session's write token from POST /api/buyer/session.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { isBotUserAgent } from "@/lib/bot-detect";
import { isBuyerEventType, sanitizeEventMetadata } from "@/lib/buyer-events";
import { refreshSessionEngagement } from "@/lib/buyer-engagement";
import { BUYER_WRITE_TOKEN_HEADER, verifyBuyerWriteToken } from "@/lib/buyer-write-token";
import { pageAuthSecret } from "@/lib/page-gate";

// Rate limit: 30 event batches per minute per IP
const limiter = rateLimit({ limit: 30, window: "60s", prefix: "buyer-events" });

const MAX_EVENTS_PER_BATCH = 50;

export const POST = withErrorHandler(async (req: NextRequest) => {
  if (isBotUserAgent(req.headers.get("user-agent"))) {
    return NextResponse.json({ skipped: true });
  }

  const ip = getClientIp(req);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await safeJson<{
    sessionId?: unknown;
    events?: Array<{ type?: unknown; metadata?: unknown }>;
  }>(req);
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : null;
  const events = body?.events;

  if (!sessionId || !Array.isArray(events) || events.length === 0) {
    return NextResponse.json({ error: "Missing sessionId or events" }, { status: 400 });
  }

  if (events.length > MAX_EVENTS_PER_BATCH) {
    return NextResponse.json({ error: "Too many events" }, { status: 400 });
  }

  // Only the client that started the session holds its write token.
  if (!verifyBuyerWriteToken(sessionId, req.headers.get(BUYER_WRITE_TOKEN_HEADER), pageAuthSecret())) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  // One lookup per batch: the session must exist and its page still be
  // published (unpublishing stops collection, like every other buyer write).
  const session = await prisma.buyerSession.findUnique({
    where: { id: sessionId },
    select: {
      visitor: {
        select: {
          page: { select: { published: true, tabs: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  if (!session?.visitor.page.published) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const tabNames = new Map(session.visitor.page.tabs.map((t) => [t.id, t.name]));
  const validEvents = events.flatMap((e) => {
    if (!e || !isBuyerEventType(e.type)) return [];
    const meta = sanitizeEventMetadata(e.type, e.metadata);
    if (typeof meta.tabId === "string") {
      const name = tabNames.get(meta.tabId);
      if (name === undefined) {
        delete meta.tabId;
        delete meta.tabName;
      } else if (e.type === "TAB_VIEW" || e.type.startsWith("SCROLL_")) {
        meta.tabName = name;
      }
    } else {
      delete meta.tabName; // a name without a real tab is free text
    }
    return [{ sessionId, type: e.type, metadata: JSON.stringify(meta) }];
  });

  if (validEvents.length === 0) {
    return NextResponse.json({ inserted: 0 });
  }

  await prisma.buyerEvent.createMany({ data: validEvents });
  if (validEvents.some((e) => e.type === "CTA_CLICK" || e.type === "FILE_DOWNLOAD")) {
    await refreshSessionEngagement(sessionId, req.nextUrl.origin);
  }
  return NextResponse.json({ inserted: validEvents.length });
});
