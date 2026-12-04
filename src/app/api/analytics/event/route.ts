import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { isBotUserAgent } from "@/lib/bot-detect";
import { isInternalViewer } from "@/lib/internal-viewer";

const limiter = rateLimit({ limit: 30, window: "60s", prefix: "analytics-event" });

export const POST = withErrorHandler(async (req: Request) => {
  // Keep crawlers/preview fetchers out of analytics (200 so clients stay silent)
  if (isBotUserAgent(req.headers.get("user-agent"))) {
    return NextResponse.json({ skipped: true });
  }

  // Rate limit: 30 events per minute per IP
  const ip = getClientIp(req);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await safeJson<{ pageId?: unknown; type?: unknown; meta?: unknown }>(req);
  const pageId = typeof body?.pageId === "string" ? body.pageId : "";
  const type = typeof body?.type === "string" ? body.type : "";
  const meta = body?.meta ?? "";
  if (!pageId || !type || pageId.length > 64) {
    return NextResponse.json(
      { error: "pageId and type required" },
      { status: 400 }
    );
  }

  // Validate that the page exists AND is published (prevent phantom data)
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: { published: true, userId: true, teamId: true },
  });
  if (!page?.published) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }
  if (await isInternalViewer(page)) {
    return NextResponse.json({ skipped: true, reason: "internal" });
  }

  // Restrict client-writable event types. Only link_click is sent by the
  // client tracker; share/form events are written server-side.
  const allowedTypes = ["link_click"];
  if (!allowedTypes.includes(type)) {
    return NextResponse.json({ error: "Invalid event type" }, { status: 400 });
  }

  // Cap meta length to prevent oversized payloads
  let safeMeta = typeof meta === "string" ? meta.slice(0, 2048) : "";

  // Defense-in-depth: never store query strings/fragments of clicked links —
  // they can carry tokens, emails, and other PII
  if (type === "link_click") {
    try {
      const u = new URL(safeMeta);
      u.search = "";
      u.hash = "";
      safeMeta = u.toString();
    } catch {
      // not a URL — keep as-is
    }
  }

  await prisma.pageEvent.create({
    data: { pageId, type, meta: safeMeta },
  });
  return NextResponse.json({ ok: true });
});
