/**
 * Loads one seller's digest input — server-only Prisma queries.
 *
 * Scope: pages the user created (a team member's digest covers their own
 * rooms; teammates get their own). Window: [since, now).
 */

import { prisma } from "@/lib/prisma";
import { INTENT_ACTIVE_DAYS, WARM_SCORE } from "@/lib/engagement-score";
import type { DigestInput, DigestPageInput } from "@/lib/digest";

const DAY_MS = 24 * 60 * 60 * 1000;

const VISITOR_SELECT = {
  engagementScore: true,
  ctaClicked: true,
  pricingTabViewed: true,
  firstSeenAt: true,
  lastSeenAt: true,
  pageId: true,
  contact: { select: { name: true, email: true } },
} as const;

export async function loadDigestInput(
  user: { id: string; name: string },
  since: Date,
  now: Date
): Promise<DigestInput> {
  const pages = await prisma.page.findMany({
    where: { userId: user.id, published: true },
    select: { id: true, title: true },
  });
  const empty: DigestInput = { recipientName: user.name, pages: [], cooling: [], now, since };
  if (pages.length === 0) return empty;
  const pageIds = pages.map((p) => p.id);

  // Cooling = an engaged, named buyer whose quiet period crossed the
  // INTENT_ACTIVE_DAYS mark during this window (last seen in
  // [since − 14d, now − 14d)), so each one is mentioned once, the day it matters.
  const activeMs = INTENT_ACTIVE_DAYS * DAY_MS;
  const coolFrom = new Date(since.getTime() - activeMs);
  const coolTo = new Date(now.getTime() - activeMs);

  const [sessions, visitors, signals, cooling] = await Promise.all([
    prisma.buyerSession.groupBy({
      by: ["pageId"],
      where: { pageId: { in: pageIds }, startedAt: { gte: since, lt: now } },
      _count: { _all: true },
    }),
    prisma.buyerVisitor.findMany({
      where: { pageId: { in: pageIds }, lastSeenAt: { gte: since, lt: now } },
      select: VISITOR_SELECT,
      orderBy: { engagementScore: "desc" },
      take: 500,
    }),
    prisma.buyerSignal.findMany({
      where: { pageId: { in: pageIds }, createdAt: { gte: since, lt: now } },
      select: { pageId: true, type: true, contact: { select: { name: true, email: true } } },
      take: 200,
    }),
    prisma.buyerVisitor.findMany({
      where: {
        pageId: { in: pageIds },
        lastSeenAt: { gte: coolFrom, lt: coolTo },
        OR: [{ ctaClicked: true }, { pricingTabViewed: true }, { engagementScore: { gte: WARM_SCORE } }],
        contactId: { not: null },
      },
      select: VISITOR_SELECT,
      take: 50,
    }),
  ]);

  const titles = new Map(pages.map((p) => [p.id, p.title]));
  const byPage = new Map<string, DigestPageInput>();
  const entry = (pageId: string) => {
    let e = byPage.get(pageId);
    if (!e) {
      e = { pageId, title: titles.get(pageId) ?? "Untitled page", sessions: 0, visitors: [], forwarded: 0, newStakeholders: [] };
      byPage.set(pageId, e);
    }
    return e;
  };
  for (const s of sessions) entry(s.pageId).sessions = s._count._all;
  for (const v of visitors) {
    entry(v.pageId).visitors.push({
      name: v.contact?.name ?? null,
      email: v.contact?.email ?? null,
      engagementScore: v.engagementScore,
      ctaClicked: v.ctaClicked,
      pricingTabViewed: v.pricingTabViewed,
      firstSeenAt: v.firstSeenAt,
      lastSeenAt: v.lastSeenAt,
    });
  }
  for (const sig of signals) {
    const e = entry(sig.pageId);
    if (sig.type === "FORWARDED") e.forwarded += 1;
    else if (sig.contact) e.newStakeholders.push({ name: sig.contact.name, email: sig.contact.email });
  }

  return {
    recipientName: user.name,
    pages: [...byPage.values()],
    cooling: cooling.map((v) => ({
      pageId: v.pageId,
      pageTitle: titles.get(v.pageId) ?? "Untitled page",
      visitor: {
        name: v.contact?.name ?? null,
        email: v.contact?.email ?? null,
        engagementScore: v.engagementScore,
        ctaClicked: v.ctaClicked,
        pricingTabViewed: v.pricingTabViewed,
        firstSeenAt: v.firstSeenAt,
        lastSeenAt: v.lastSeenAt,
      },
    })),
    now,
    since,
  };
}
