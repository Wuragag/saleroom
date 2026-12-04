import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { signWriteToken } from "@/lib/buyer-write-token";
import { pageAuthSecret } from "@/lib/page-gate";
import { isBotUserAgent } from "@/lib/bot-detect";
import { isInternalViewer } from "@/lib/internal-viewer";

const limiter = rateLimit({ limit: 20, window: "60s", prefix: "analytics-view" });

export const POST = withErrorHandler(async (req: Request) => {
  // Keep crawlers/preview fetchers out of analytics (200 so clients stay silent)
  if (isBotUserAgent(req.headers.get("user-agent"))) {
    return NextResponse.json({ skipped: true });
  }

  // Rate limit: 20 view registrations per minute per IP
  const ip = getClientIp(req);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await safeJson<{ pageId?: unknown }>(req);
  const pageId = typeof body?.pageId === "string" ? body.pageId : "";
  if (!pageId || pageId.length > 64) {
    return NextResponse.json(
      { error: "pageId required" },
      { status: 400 }
    );
  }

  // Only published pages accumulate analytics
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: { published: true, userId: true, teamId: true },
  });
  if (!page?.published) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }
  // The seller/team viewing their own live page is not a view.
  if (await isInternalViewer(page)) {
    return NextResponse.json({ skipped: true, reason: "internal" });
  }

  const view = await prisma.pageView.create({ data: { pageId } });
  // The duration PATCH must present this token: view ids aren't secret.
  return NextResponse.json({
    viewId: view.id,
    writeToken: signWriteToken("page-view", view.id, pageAuthSecret()),
  });
});
