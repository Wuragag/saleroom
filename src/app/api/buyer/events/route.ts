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
 * of short typed fields (src/lib/buyer-events.ts) before storage.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { isBotUserAgent } from "@/lib/bot-detect";
import { isBuyerEventType, sanitizeEventMetadata } from "@/lib/buyer-events";

// Rate limit: 30 event batches per minute per IP
const limiter = rateLimit({ limit: 30, window: "60s" });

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

  // One lookup per batch: the session must exist and its page still be
  // published (unpublishing stops collection, like every other buyer write).
  const session = await prisma.buyerSession.findUnique({
    where: { id: sessionId },
    select: { visitor: { select: { page: { select: { published: true } } } } },
  });
  if (!session?.visitor.page.published) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const validEvents = events.flatMap((e) =>
    e && isBuyerEventType(e.type)
      ? [{
          sessionId,
          type: e.type,
          metadata: JSON.stringify(sanitizeEventMetadata(e.type, e.metadata)),
        }]
      : []
  );

  if (validEvents.length === 0) {
    return NextResponse.json({ inserted: 0 });
  }

  await prisma.buyerEvent.createMany({ data: validEvents });
  return NextResponse.json({ inserted: validEvents.length });
});
