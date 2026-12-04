/**
 * Recent buyer activity across a deal's rooms — server-only Prisma queries.
 * Only rooms the viewer can open contribute (same rule as the deal detail's
 * page-gated content).
 */

import { prisma } from "@/lib/prisma";
import { buyerEventDetail } from "@/lib/buyer-events";
import { formatDuration } from "@/lib/format-utils";
import { DEAL_ACTIVITY_DAYS, MAX_ACTIVITY_ITEMS, type DealActivityItem } from "@/lib/deal-summary";

const VISITOR = {
  select: { contact: { select: { name: true, email: true } } },
} as const;

function who(v: { contact: { name: string | null; email: string } | null } | null): string {
  return v?.contact?.name?.trim() || v?.contact?.email || "Anonymous visitor";
}

export async function loadDealActivity(
  pages: Array<{ id: string; title: string }>,
  now: Date = new Date()
): Promise<DealActivityItem[]> {
  if (pages.length === 0) return [];
  const pageIds = pages.map((p) => p.id);
  const titles = new Map(pages.map((p) => [p.id, p.title]));
  const since = new Date(now.getTime() - DEAL_ACTIVITY_DAYS * 24 * 60 * 60 * 1000);

  const [sessions, events, signals] = await Promise.all([
    prisma.buyerSession.findMany({
      where: { pageId: { in: pageIds }, startedAt: { gte: since } },
      select: { pageId: true, startedAt: true, duration: true, isReturn: true, visitor: VISITOR },
      orderBy: { startedAt: "desc" },
      take: MAX_ACTIVITY_ITEMS,
    }),
    prisma.buyerEvent.findMany({
      where: { session: { pageId: { in: pageIds } }, type: { in: ["CTA_CLICK", "FILE_DOWNLOAD"] }, createdAt: { gte: since } },
      select: { type: true, metadata: true, createdAt: true, session: { select: { pageId: true, visitor: VISITOR } } },
      orderBy: { createdAt: "desc" },
      take: MAX_ACTIVITY_ITEMS,
    }),
    prisma.buyerSignal.findMany({
      where: { pageId: { in: pageIds }, createdAt: { gte: since } },
      select: { pageId: true, type: true, createdAt: true, contact: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: MAX_ACTIVITY_ITEMS,
    }),
  ]);

  const items: DealActivityItem[] = [];
  for (const s of sessions) {
    const dur = s.duration > 0 ? ` (${formatDuration(s.duration)})` : "";
    items.push({
      at: s.startedAt.toISOString(),
      who: who(s.visitor),
      what: `${s.isReturn ? "came back to" : "opened"} the room${dur}`,
      room: titles.get(s.pageId) ?? "",
    });
  }
  for (const e of events) {
    const d = buyerEventDetail(e.type, e.metadata);
    items.push({
      at: e.createdAt.toISOString(),
      who: who(e.session.visitor),
      what:
        e.type === "CTA_CLICK"
          ? `clicked ${d.label ? `“${d.label}”` : "a call to action"}`
          : `downloaded ${d.fileName ? `“${d.fileName}”` : "a file"}`,
      room: titles.get(e.session.pageId) ?? "",
    });
  }
  for (const sig of signals) {
    const name = sig.contact?.name?.trim() || sig.contact?.email || "A contact";
    items.push({
      at: sig.createdAt.toISOString(),
      who: name,
      what: sig.type === "FORWARDED" ? "had their link opened on another device (possibly forwarded)" : "joined via the email gate (new person)",
      room: titles.get(sig.pageId) ?? "",
    });
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  return items.slice(0, MAX_ACTIVITY_ITEMS);
}
