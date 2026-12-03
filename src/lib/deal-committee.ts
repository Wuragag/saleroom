/**
 * Buying-committee map for a deal — pure function, no DB access.
 *
 * Multithreading is the question a rep actually asks of a deal: who on the
 * buyer side is engaged, who hasn't opened anything, and who showed up that
 * we didn't know about. This folds the deal's stakeholders and the linked
 * rooms' contacts (joined by lowercased email, the same bridge the
 * stakeholder warmth uses) into one list.
 *
 * Privacy: contacts from rooms the viewer can't open only count toward the
 * stakeholders they match — they never surface as new people.
 */

import { strongestIntent, type IntentLabel } from "@/lib/engagement-score";

export interface CommitteeVisitorInput {
  engagementScore: number;
  ctaClicked: boolean;
  pricingTabViewed: boolean;
  lastSeenAt: Date;
  totalSessions: number;
}

export interface CommitteeContactInput {
  pageId: string;
  email: string;
  name: string | null;
  /** SELLER | GATE */
  source: string;
  forwarded: boolean;
  visitors: CommitteeVisitorInput[];
}

export interface CommitteeStakeholderInput {
  email: string;
  name: string;
  title: string;
}

export type CommitteeStatus = "engaged" | "not_engaged" | "discovered";

export interface CommitteeMember {
  email: string;
  name: string;
  title: string;
  isStakeholder: boolean;
  status: CommitteeStatus;
  /** Identified themselves at an email gate (not added by the seller) */
  viaGate: boolean;
  /** Their personal link was opened in a second browser */
  forwarded: boolean;
  roomsEngaged: number;
  sessions: number;
  lastSeenAt: string | null;
  intent: IntentLabel | null;
}

export interface BuyingCommittee {
  members: CommitteeMember[];
  stakeholderCount: number;
  engagedStakeholderCount: number;
  discoveredCount: number;
  /** Visitors on linked rooms with no identity (could be anyone) */
  anonymousVisitors: number;
}

const STATUS_ORDER: Record<CommitteeStatus, number> = { engaged: 0, discovered: 1, not_engaged: 2 };
const INTENT_ORDER: Record<IntentLabel, number> = { "High Intent": 0, Warm: 1, Cooling: 2, Cold: 3 };

export function buildBuyingCommittee(input: {
  stakeholders: CommitteeStakeholderInput[];
  contacts: CommitteeContactInput[];
  viewablePageIds: Set<string>;
  anonymousVisitors: number;
  now?: Date;
}): BuyingCommittee {
  const now = input.now ?? new Date();
  const byEmail = new Map<string, CommitteeContactInput[]>();
  for (const c of input.contacts) {
    const key = c.email.trim().toLowerCase();
    const list = byEmail.get(key);
    if (list) list.push(c);
    else byEmail.set(key, [c]);
  }

  const fold = (email: string, name: string, title: string, isStakeholder: boolean, contacts: CommitteeContactInput[]): CommitteeMember => {
    const visitors = contacts.flatMap((c) => c.visitors);
    const engagedRooms = new Set(contacts.filter((c) => c.visitors.some((v) => v.totalSessions > 0)).map((c) => c.pageId));
    let lastSeen: Date | null = null;
    for (const v of visitors) if (!lastSeen || v.lastSeenAt > lastSeen) lastSeen = v.lastSeenAt;
    const sessions = visitors.reduce((n, v) => n + v.totalSessions, 0);
    const engaged = sessions > 0;
    return {
      email,
      name: name || contacts.find((c) => c.name)?.name || "",
      title,
      isStakeholder,
      status: engaged ? (isStakeholder ? "engaged" : "discovered") : "not_engaged",
      viaGate: contacts.some((c) => c.source === "GATE"),
      forwarded: contacts.some((c) => c.forwarded),
      roomsEngaged: engagedRooms.size,
      sessions,
      lastSeenAt: lastSeen ? lastSeen.toISOString() : null,
      intent: engaged ? strongestIntent(visitors, now) : null,
    };
  };

  const members: CommitteeMember[] = [];
  const stakeholderEmails = new Set<string>();
  for (const s of input.stakeholders) {
    const key = s.email.trim().toLowerCase();
    stakeholderEmails.add(key);
    members.push(fold(key, s.name, s.title, true, byEmail.get(key) ?? []));
  }
  for (const [email, contacts] of byEmail) {
    if (stakeholderEmails.has(email)) continue;
    const visible = contacts.filter((c) => input.viewablePageIds.has(c.pageId));
    if (visible.length === 0) continue;
    const m = fold(email, "", "", false, visible);
    if (m.status === "discovered") members.push(m);
  }

  members.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (a.intent && b.intent ? INTENT_ORDER[a.intent] - INTENT_ORDER[b.intent] : 0) ||
      (b.lastSeenAt ?? "").localeCompare(a.lastSeenAt ?? "") ||
      a.email.localeCompare(b.email)
  );

  return {
    members,
    stakeholderCount: input.stakeholders.length,
    engagedStakeholderCount: members.filter((m) => m.isStakeholder && m.status === "engaged").length,
    discoveredCount: members.filter((m) => m.status === "discovered").length,
    anonymousVisitors: input.anonymousVisitors,
  };
}
