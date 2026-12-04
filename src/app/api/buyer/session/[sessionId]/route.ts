/**
 * PATCH /api/buyer/session/[sessionId]
 *
 * Heartbeat / end-of-session update.
 * Body: {
 *   duration: number;          // visible seconds on page (absolute total)
 *   tabViews: Array<{ tabId: string; duration: number; viewCount: number }>;
 * }
 *
 * The body only reports *measurements*. Everything that drives intent (score,
 * CTA, pricing, download) is derived server-side from stored rows — see
 * src/lib/buyer-engagement.ts. Legacy clients still send ctaClicked /
 * pricingTabViewed / fileDownloaded booleans; they are ignored.
 *
 * Tab ids are validated against the page's real tabs and the tab *name* is
 * taken from the database: a client-supplied name used to land verbatim in
 * the seller's timeline and the MCP activity feed.
 * Header: x-buyer-token — the session's write token from POST /api/buyer/session.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { isBotUserAgent } from "@/lib/bot-detect";
import { refreshSessionEngagement } from "@/lib/buyer-engagement";
import { BUYER_WRITE_TOKEN_HEADER, verifyBuyerWriteToken } from "@/lib/buyer-write-token";
import { pageAuthSecret } from "@/lib/page-gate";

// Rate limit: 60 heartbeats per minute per IP (client sends every ~60s)
const limiter = rateLimit({ limit: 60, window: "60s", prefix: "buyer-heartbeat" });

/**
 * Slack between the client's visible-time and the server's wall clock: the
 * tracker starts counting at mount, a moment before the session POST lands.
 */
const DURATION_SLACK_SECONDS = 30;

interface HeartbeatBody {
  duration?: unknown;
  tabViews?: unknown;
}

export const PATCH = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) => {
  if (isBotUserAgent(req.headers.get("user-agent"))) {
    return NextResponse.json({ skipped: true });
  }

  const ip = getClientIp(req);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { sessionId } = await params;
  // Only the client that started the session holds its write token.
  if (!verifyBuyerWriteToken(sessionId, req.headers.get(BUYER_WRITE_TOKEN_HEADER), pageAuthSecret())) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const body = await safeJson<HeartbeatBody>(req);
  if (!body) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const session = await prisma.buyerSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      visitorId: true,
      startedAt: true,
      visitor: {
        select: {
          page: { select: { published: true, tabs: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  // Unpublishing stops collection, like every other buyer write.
  if (!session?.visitor.page.published) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const now = new Date();
  // Visible time can never exceed the time since the session started (plus
  // slack for clock skew) — a forged `duration: 86400` no longer buys +10.
  const elapsed = Math.max(0, (now.getTime() - session.startedAt.getTime()) / 1000);
  const maxDuration = Math.min(86400, Math.ceil(elapsed) + DURATION_SLACK_SECONDS);
  const clamp = (v: unknown, max: number) => Math.max(0, Math.min(Number(v) || 0, max));
  const duration = Math.round(clamp(body.duration, maxDuration));

  const tabNames = new Map(session.visitor.page.tabs.map((t) => [t.id, t.name]));
  const seen = new Set<string>();
  const tabViews: Array<{ tabId: string; tabName: string; duration: number; viewCount: number }> = [];
  for (const raw of Array.isArray(body.tabViews) ? body.tabViews.slice(0, 50) : []) {
    const tv = raw as { tabId?: unknown; duration?: unknown; viewCount?: unknown } | null;
    const tabId = typeof tv?.tabId === "string" ? tv.tabId : null;
    const tabName = tabId ? tabNames.get(tabId) : undefined;
    if (!tabId || tabName === undefined || seen.has(tabId)) continue;
    seen.add(tabId);
    tabViews.push({
      tabId,
      tabName,
      // A tab can't hold more visible time than the whole page did.
      duration: Math.round(clamp(tv?.duration, maxDuration)),
      viewCount: Math.max(1, Math.min(Math.round(Number(tv?.viewCount) || 1), 10000)),
    });
  }

  await prisma.$transaction(async (tx) => {
    // GREATEST so late/out-of-order heartbeats and resumed sessions can only
    // grow duration, never clobber it.
    await tx.$executeRaw`
      UPDATE "BuyerSession"
      SET "duration" = GREATEST("duration", ${duration}),
          "lastActiveAt" = ${now}
      WHERE "id" = ${sessionId}
    `;

    for (const tv of tabViews) {
      await tx.$executeRaw`
        INSERT INTO "BuyerTabView" ("id", "sessionId", "tabId", "tabName", "duration", "viewCount", "lastViewedAt")
        VALUES (${crypto.randomUUID()}, ${sessionId}, ${tv.tabId}, ${tv.tabName}, ${tv.duration}, ${tv.viewCount}, ${now})
        ON CONFLICT ("sessionId", "tabId") DO UPDATE
        SET "duration" = GREATEST("BuyerTabView"."duration", EXCLUDED."duration"),
            "viewCount" = GREATEST("BuyerTabView"."viewCount", EXCLUDED."viewCount"),
            "tabName" = EXCLUDED."tabName",
            -- The client re-sends every tab on every heartbeat; only a tab
            -- that actually gained time/views was viewed "now".
            "lastViewedAt" = CASE
              WHEN EXCLUDED."duration" > "BuyerTabView"."duration"
                OR EXCLUDED."viewCount" > "BuyerTabView"."viewCount"
              THEN EXCLUDED."lastViewedAt"
              ELSE "BuyerTabView"."lastViewedAt"
            END
      `;
    }

    await tx.$executeRaw`
      UPDATE "BuyerVisitor" SET "lastSeenAt" = ${now} WHERE "id" = ${session.visitorId}
    `;
  });

  const refreshed = await refreshSessionEngagement(sessionId, req.nextUrl.origin);
  return NextResponse.json({ ok: true, score: refreshed?.sessionScore ?? 0 });
});
