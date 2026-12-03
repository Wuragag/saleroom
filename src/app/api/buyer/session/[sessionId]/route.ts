/**
 * PATCH /api/buyer/session/[sessionId]
 *
 * Heartbeat / end-of-session update.
 * Body: {
 *   duration: number;          // total seconds on page
 *   tabViews: Array<{ tabId: string; tabName: string; duration: number; viewCount: number }>;
 *   ctaClicked?: boolean;
 *   pricingTabViewed?: boolean;
 *   fileDownloaded?: boolean;
 * }
 * Header: x-buyer-token — the session's write token from POST /api/buyer/session.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeSessionScore } from "@/lib/engagement-score";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { BUYER_WRITE_TOKEN_HEADER, verifyBuyerWriteToken } from "@/lib/buyer-write-token";
import { pageAuthSecret } from "@/lib/page-gate";

// Rate limit: 60 heartbeats per minute per IP (client sends every ~60s)
const limiter = rateLimit({ limit: 60, window: "60s", prefix: "buyer-heartbeat" });

interface TabViewInput {
  tabId: string;
  tabName: string;
  duration: number;
  viewCount: number;
}

const MAX_TAB_VIEWS = 50;
const MAX_TAB_FIELD = 200;

/** Keep only well-formed entries: string ids/names (bounded), unique ids. */
function parseTabViews(raw: unknown): TabViewInput[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: TabViewInput[] = [];
  for (const tv of raw) {
    if (out.length >= MAX_TAB_VIEWS) break;
    if (!tv || typeof tv !== "object") continue;
    const { tabId, tabName, duration, viewCount } = tv as Record<string, unknown>;
    if (typeof tabId !== "string" || !tabId || tabId.length > MAX_TAB_FIELD) continue;
    if (seen.has(tabId)) continue;
    seen.add(tabId);
    out.push({
      tabId,
      tabName: typeof tabName === "string" ? tabName.slice(0, MAX_TAB_FIELD) : "",
      duration: Number(duration) || 0,
      viewCount: Number(viewCount) || 1,
    });
  }
  return out;
}

export const PATCH = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) => {
  try {
    // Rate limit check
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

    const body = await safeJson<Record<string, unknown>>(req);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }
    const ctaClicked = body.ctaClicked === true;
    const pricingTabViewed = body.pricingTabViewed === true;
    const fileDownloaded = body.fileDownloaded === true;

    // Clamp duration and limit tabViews to prevent abuse
    const duration = Math.max(0, Math.min(Number(body.duration) || 0, 86400));
    const tabViews = parseTabViews(body.tabViews);

    // Fetch session + visitor
    const session = await prisma.buyerSession.findUnique({
      where: { id: sessionId },
      include: { visitor: true },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // Same rule as session start: only published pages accumulate analytics
    // (an unpublished page's open tabs must stop writing).
    const page = await prisma.page.findUnique({
      where: { id: session.pageId },
      select: { published: true },
    });
    if (!page?.published) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const uniqueTabsViewed = tabViews.length;

    const sessionScore = computeSessionScore({
      uniqueTabsViewed,
      pricingTabViewed,
      ctaClicked,
      fileDownloaded,
      isReturn: session.isReturn,
      durationSeconds: duration,
      totalSessions: session.visitor.totalSessions,
    });

    const now = new Date();

    // Monotone approximation of aggregateVisitorScore (max session score +
    // 5 per extra session, bonus capped at 15) — cheap enough to keep the
    // stored column fresh, which the dashboard's High Intent counts and the
    // contacts endpoint read directly.
    const sessionBonus = Math.min(
      Math.max(session.visitor.totalSessions - 1, 0) * 5,
      15
    );
    const visitorScore = Math.min(sessionScore + sessionBonus, 100);

    await prisma.$transaction(async (tx) => {
      // Update session — GREATEST so late/out-of-order heartbeats and resumed
      // sessions can only grow duration/score, never clobber them
      await tx.$executeRaw`
        UPDATE "BuyerSession"
        SET "duration" = GREATEST("duration", ${duration}),
            "engagementScore" = GREATEST("engagementScore", ${sessionScore}),
            "lastActiveAt" = ${now}
        WHERE "id" = ${sessionId}
      `;

      // Upsert tab views with the same monotonic semantics
      for (const tv of tabViews) {
        const tabDuration = Math.max(0, Math.min(Number(tv.duration) || 0, 86400));
        const tabViewCount = Math.max(1, Math.min(Number(tv.viewCount) || 1, 10000));
        await tx.$executeRaw`
          INSERT INTO "BuyerTabView" ("id", "sessionId", "tabId", "tabName", "duration", "viewCount", "lastViewedAt")
          VALUES (${crypto.randomUUID()}, ${sessionId}, ${tv.tabId}, ${tv.tabName}, ${tabDuration}, ${tabViewCount}, ${now})
          ON CONFLICT ("sessionId", "tabId") DO UPDATE
          SET "duration" = GREATEST("BuyerTabView"."duration", EXCLUDED."duration"),
              "viewCount" = GREATEST("BuyerTabView"."viewCount", EXCLUDED."viewCount"),
              "tabName" = EXCLUDED."tabName",
              "lastViewedAt" = EXCLUDED."lastViewedAt"
        `;
      }

      // Keep the visitor's stored engagement score fresh (monotonic max) —
      // it was previously never written after creation, which silently broke
      // every score-based High Intent count.
      await tx.$executeRaw`
        UPDATE "BuyerVisitor"
        SET "engagementScore" = GREATEST("engagementScore", ${visitorScore}),
            "lastSeenAt" = ${now},
            "ctaClicked" = "ctaClicked" OR ${ctaClicked === true}
        WHERE "id" = ${session.visitorId}
      `;
    });

    return NextResponse.json({ ok: true, score: sessionScore });
  } catch (err) {
    console.error("[buyer/session PATCH]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
});
