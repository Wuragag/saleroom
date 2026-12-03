/**
 * Server-side engagement derivation for a buyer session — DB helper.
 *
 * The score, the CTA flag and the pricing flag used to arrive as booleans in
 * the heartbeat body, so any browser could mark itself High Intent with one
 * `{"ctaClicked":true}`. Now every input is re-derived from what the server
 * stored: tab views (validated against the page's real tabs), CTA_CLICK /
 * FILE_DOWNLOAD events, the clamped visible duration and isReturn.
 *
 * Writes are race-safe: the session score only grows (GREATEST), and the
 * visitor score is recomputed in one statement from the current best session
 * score, so concurrent heartbeats/event batches can never leave it lower than
 * either of them computed.
 *
 * Also owns the "someone is reading your page" notification: claimed once
 * per session (notifiedAt), only once the visit is real (≥ NOTIFY_MIN_SECONDS
 * visible or a CTA click), and sent after the response.
 */

import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeSessionScore, sessionTabSignals, visitorScoreFrom } from "@/lib/engagement-score";
import { rateLimit } from "@/lib/rate-limit";
import { sendViewNotificationEmail } from "@/lib/email";
import { cleanText } from "@/lib/buyer-events";

/** A session this short is a bounce / link preview, not a reader. */
export const NOTIFY_MIN_SECONDS = 10;
/** Minimum real session age before a CTA click alone can fire the alert. */
export const NOTIFY_CTA_MIN_SECONDS = 3;

// Throttle view-notification emails: max 5 per hour per page
const notifyLimiter = rateLimit({ limit: 5, window: "1h", prefix: "notify" });

export interface EngagementRefresh {
  sessionScore: number;
  ctaClicked: boolean;
  pricingTabViewed: boolean;
}

/**
 * Recompute the session's score + the visitor's stored score/flags, and fire
 * the engaged-view notification when due. `appUrl` is the request origin, for
 * the email's deep link. Returns null when the session no longer exists.
 */
export async function refreshSessionEngagement(
  sessionId: string,
  appUrl: string
): Promise<EngagementRefresh | null> {
  const session = await prisma.buyerSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      visitorId: true,
      pageId: true,
      duration: true,
      isReturn: true,
      startedAt: true,
      notifiedAt: true,
      tabViews: { select: { tabId: true, tabName: true, duration: true } },
      visitor: {
        select: {
          totalSessions: true,
          contact: { select: { name: true, email: true } },
          page: {
            select: {
              title: true,
              published: true,
              notifyOnView: true,
              user: { select: { email: true } },
              tabs: { select: { id: true, name: true, isPricing: true } },
            },
          },
        },
      },
    },
  });
  if (!session) return null;
  const page = session.visitor.page;

  const [cta, file] = await Promise.all([
    prisma.buyerEvent.findFirst({
      where: { sessionId, type: "CTA_CLICK" },
      orderBy: { createdAt: "asc" },
      select: { metadata: true },
    }),
    prisma.buyerEvent.findFirst({
      where: { sessionId, type: "FILE_DOWNLOAD" },
      select: { id: true },
    }),
  ]);

  const { uniqueTabsViewed, pricingTabViewed } = sessionTabSignals(session.tabViews, page.tabs);
  const ctaClicked = cta !== null;
  const sessionScore = computeSessionScore({
    uniqueTabsViewed,
    pricingTabViewed,
    ctaClicked,
    fileDownloaded: file !== null,
    isReturn: session.isReturn,
    durationSeconds: session.duration,
  });

  await prisma.$transaction([
    prisma.$executeRaw`
      UPDATE "BuyerSession"
      SET "engagementScore" = GREATEST("engagementScore", ${sessionScore})
      WHERE "id" = ${sessionId}
    `,
    // Mirrors visitorScoreFrom(best session, totalSessions) — keep in sync.
    prisma.$executeRaw`
      UPDATE "BuyerVisitor" v
      SET "engagementScore" = LEAST(100,
            COALESCE((SELECT MAX(s."engagementScore") FROM "BuyerSession" s WHERE s."visitorId" = v."id"), 0)
            + LEAST(10, GREATEST(v."totalSessions" - 1, 0) * 5)),
          "ctaClicked" = v."ctaClicked" OR ${ctaClicked},
          "pricingTabViewed" = v."pricingTabViewed" OR ${pricingTabViewed}
      WHERE v."id" = ${session.visitorId}
    `,
  ]);

  // ── Engaged-view notification ────────────────────────────────────────────
  const ownerEmail = page.user.email;
  const elapsedMs = Date.now() - session.startedAt.getTime();
  const due =
    page.published &&
    page.notifyOnView &&
    !!ownerEmail &&
    session.notifiedAt === null &&
    // Reported visible time is backed by real elapsed time, so a forged
    // duration can't fire the alert the instant a link is opened. A CTA click
    // is client-reported too (there's no server-side redirect to verify it);
    // it needs a few real seconds of session age, which a human clicking a
    // button they've just read always has.
    ((session.duration >= NOTIFY_MIN_SECONDS && elapsedMs >= NOTIFY_MIN_SECONDS * 1000) ||
      (ctaClicked && elapsedMs >= NOTIFY_CTA_MIN_SECONDS * 1000));
  if (due) {
    // Atomic claim: concurrent heartbeats / event batches send exactly once.
    const claimed = await prisma.buyerSession.updateMany({
      where: { id: sessionId, notifiedAt: null },
      data: { notifiedAt: new Date() },
    });
    if (claimed.count === 1) {
      const signals: string[] = [];
      if (ctaClicked) {
        let label: string | null = null;
        try {
          label = cleanText((JSON.parse(cta.metadata) as { label?: unknown }).label, 60);
        } catch { /* unlabeled */ }
        signals.push(label ? `Clicked “${label}”` : "Clicked a call to action");
      }
      if (pricingTabViewed) signals.push("Viewed pricing");
      if (file) signals.push("Downloaded a file");
      if (session.isReturn) signals.push("Came back for another look");

      const input = {
        pageTitle: page.title,
        analyticsUrl: `${appUrl}/analytics/${session.pageId}`,
        visitorName: session.visitor.contact?.name || null,
        visitorEmail: session.visitor.contact?.email ?? null,
        visitNumber: Math.max(1, session.visitor.totalSessions),
        signals,
      };
      const pageId = session.pageId;
      after(async () => {
        try {
          const { success } = await notifyLimiter.limit(pageId);
          if (!success) return;
          await sendViewNotificationEmail(ownerEmail, input);
        } catch (err) {
          console.error("[buyer notify]", err);
        }
      });
    }
  }

  return { sessionScore, ctaClicked, pricingTabViewed };
}

/**
 * Re-derive every session and visitor score on a page from stored rows.
 *
 * Live scoring only ever grows (GREATEST / OR), which is right for new
 * activity but wrong when the *definition* changes: a seller unmarking a
 * false-positive pricing tab ("ROI & Investment"), marking the real one, or
 * renaming a tab. Called after those edits so existing buyers are relabelled
 * instead of keeping a stale "Viewed pricing" for weeks. Infrequent seller
 * action — runs post-response.
 */
export async function rescorePage(pageId: string): Promise<void> {
  const [tabs, sessions, events, visitors] = await Promise.all([
    prisma.tab.findMany({
      where: { pageId },
      select: { id: true, name: true, isPricing: true },
    }),
    prisma.buyerSession.findMany({
      where: { pageId },
      select: {
        id: true,
        visitorId: true,
        duration: true,
        isReturn: true,
        tabViews: { select: { tabId: true, tabName: true, duration: true } },
      },
    }),
    prisma.buyerEvent.groupBy({
      by: ["sessionId", "type"],
      where: { type: { in: ["CTA_CLICK", "FILE_DOWNLOAD"] }, session: { pageId } },
    }),
    prisma.buyerVisitor.findMany({
      where: { pageId },
      select: { id: true, totalSessions: true },
    }),
  ]);
  if (sessions.length === 0) return;

  const cta = new Set(events.filter((e) => e.type === "CTA_CLICK").map((e) => e.sessionId));
  const file = new Set(events.filter((e) => e.type === "FILE_DOWNLOAD").map((e) => e.sessionId));

  const sessionIds: string[] = [];
  const sessionScores: number[] = [];
  const best = new Map<string, { score: number; pricing: boolean }>();
  for (const s of sessions) {
    const { uniqueTabsViewed, pricingTabViewed } = sessionTabSignals(s.tabViews, tabs);
    const score = computeSessionScore({
      uniqueTabsViewed,
      pricingTabViewed,
      ctaClicked: cta.has(s.id),
      fileDownloaded: file.has(s.id),
      isReturn: s.isReturn,
      durationSeconds: s.duration,
    });
    sessionIds.push(s.id);
    sessionScores.push(score);
    const b = best.get(s.visitorId) ?? { score: 0, pricing: false };
    best.set(s.visitorId, {
      score: Math.max(b.score, score),
      pricing: b.pricing || pricingTabViewed,
    });
  }

  const visitorIds: string[] = [];
  const visitorScores: number[] = [];
  const visitorPricing: boolean[] = [];
  for (const v of visitors) {
    const b = best.get(v.id) ?? { score: 0, pricing: false };
    visitorIds.push(v.id);
    visitorScores.push(visitorScoreFrom(b.score, v.totalSessions));
    visitorPricing.push(b.pricing);
  }

  await prisma.$transaction([
    prisma.$executeRaw`
      UPDATE "BuyerSession" s
      SET "engagementScore" = u.score
      FROM unnest(${sessionIds}::text[], ${sessionScores}::int[]) AS u(id, score)
      WHERE s."id" = u.id
    `,
    prisma.$executeRaw`
      UPDATE "BuyerVisitor" v
      SET "engagementScore" = u.score,
          "pricingTabViewed" = u.pricing
      FROM unnest(${visitorIds}::text[], ${visitorScores}::int[], ${visitorPricing}::boolean[])
        AS u(id, score, pricing)
      WHERE v."id" = u.id
    `,
  ]);
}
