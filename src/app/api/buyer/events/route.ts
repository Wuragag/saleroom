/**
 * POST /api/buyer/events
 *
 * Batch event insert.
 * Body: {
 *   sessionId: string;
 *   events: Array<{ type: string; metadata?: Record<string, unknown> }>
 * }
 * Header: x-buyer-token — the session's write token from POST /api/buyer/session.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { BUYER_WRITE_TOKEN_HEADER, verifyBuyerWriteToken } from "@/lib/buyer-write-token";
import { pageAuthSecret } from "@/lib/page-gate";

// Rate limit: 30 event batches per minute per IP
const limiter = rateLimit({ limit: 30, window: "60s", prefix: "buyer-events" });

const ALLOWED_TYPES = new Set([
  "PAGE_LOAD",
  "TAB_VIEW",
  "SCROLL_25",
  "SCROLL_50",
  "SCROLL_75",
  "SCROLL_100",
  "CTA_CLICK",
  "LINK_CLICK",
  "FILE_DOWNLOAD",
  "SESSION_END",
]);

const MAX_EVENTS_PER_BATCH = 50;
// Serialized metadata per event; larger values are dropped to "{}".
const MAX_METADATA_BYTES = 2048;

function serializeMetadata(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return "{}";
  const json = JSON.stringify(metadata);
  return Buffer.byteLength(json, "utf8") > MAX_METADATA_BYTES ? "{}" : json;
}

export const POST = withErrorHandler(async (req: NextRequest) => {
  try {
    // Rate limit check
    const ip = getClientIp(req);
    const { success } = await limiter.limit(ip);
    if (!success) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await safeJson<{ sessionId?: unknown; events?: unknown }>(req);
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId : "";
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

    // Filter and sanitize events
    const validEvents = (events as unknown[])
      .filter(
        (e): e is { type: string; metadata?: unknown } =>
          Boolean(e) && typeof e === "object" && ALLOWED_TYPES.has((e as { type?: unknown }).type as string)
      )
      .map((e) => ({
        sessionId,
        type: e.type,
        metadata: serializeMetadata(e.metadata),
      }));

    if (validEvents.length === 0) {
      return NextResponse.json({ inserted: 0 });
    }

    // Only published pages accumulate analytics.
    const session = await prisma.buyerSession.findUnique({
      where: { id: sessionId },
      select: { pageId: true },
    });
    const page = session
      ? await prisma.page.findUnique({ where: { id: session.pageId }, select: { published: true } })
      : null;
    if (!page?.published) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    try {
      // The session was checked above; a concurrent delete surfaces as an FK error.
      await prisma.buyerEvent.createMany({ data: validEvents });
      return NextResponse.json({ inserted: validEvents.length });
    } catch {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
  } catch (err) {
    console.error("[buyer/events POST]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
});
