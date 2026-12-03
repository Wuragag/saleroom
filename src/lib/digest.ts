/**
 * Daily buyer digest — pure builder + renderer, no I/O.
 *
 * Input is one seller's last-24h buyer activity (digest-queries.ts loads
 * it); output is the email, or null on a day with nothing worth saying —
 * a digest that arrives empty trains people to ignore it.
 */

import { escapeEmailHtml } from "@/lib/email";
import { getIntentLabel, type IntentLabel } from "@/lib/engagement-score";

export interface DigestVisitor {
  name: string | null;
  email: string | null;
  engagementScore: number;
  ctaClicked: boolean;
  pricingTabViewed: boolean;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

export interface DigestPageInput {
  pageId: string;
  title: string;
  /** Sessions started in the window */
  sessions: number;
  /** Visitors active in the window */
  visitors: DigestVisitor[];
  /** Signals in the window */
  forwarded: number;
  newStakeholders: Array<{ name: string | null; email: string }>;
}

export interface DigestCoolingInput {
  pageId: string;
  pageTitle: string;
  visitor: DigestVisitor;
}

export interface DigestInput {
  recipientName: string;
  pages: DigestPageInput[];
  /** Engaged buyers who crossed into "Cooling" in the window */
  cooling: DigestCoolingInput[];
  now: Date;
  since: Date;
}

export interface DigestPageSection {
  pageId: string;
  title: string;
  headline: string;
  people: Array<{ who: string; intent: IntentLabel; isNew: boolean }>;
  anonymous: number;
  notes: string[];
}

export interface Digest {
  subject: string;
  totals: { visitors: number; highIntent: number; newPeople: number; cooling: number };
  pages: DigestPageSection[];
  cooling: Array<{ who: string; pageId: string; pageTitle: string }>;
}

const MAX_PEOPLE_PER_PAGE = 5;
const INTENT_ORDER: Record<IntentLabel, number> = { "High Intent": 0, Warm: 1, Cooling: 2, Cold: 3 };

function whoOf(v: { name: string | null; email: string | null }): string | null {
  return v.name?.trim() || v.email?.trim() || null;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function buildDigest(input: DigestInput): Digest | null {
  const { now, since } = input;
  let visitorsTotal = 0;
  let highIntentTotal = 0;
  let newPeopleTotal = 0;

  const pages: DigestPageSection[] = [];
  for (const p of input.pages) {
    if (p.visitors.length === 0 && p.newStakeholders.length === 0 && p.forwarded === 0) continue;

    const labelled = p.visitors.map((v) => ({
      v,
      who: whoOf(v),
      intent: getIntentLabel(v.engagementScore, v.ctaClicked, v.pricingTabViewed, v.lastSeenAt, now),
      isNew: v.firstSeenAt >= since,
    }));
    const named = labelled
      .filter((l) => l.who !== null)
      .sort((a, b) => INTENT_ORDER[a.intent] - INTENT_ORDER[b.intent] || b.v.engagementScore - a.v.engagementScore);
    const highIntent = labelled.filter((l) => l.intent === "High Intent").length;
    const newVisitors = labelled.filter((l) => l.isNew).length;

    visitorsTotal += p.visitors.length;
    highIntentTotal += highIntent;
    newPeopleTotal += p.newStakeholders.length;

    const bits = [plural(p.visitors.length, "visitor")];
    if (newVisitors) bits.push(`${newVisitors} new`);
    if (highIntent) bits.push(`${highIntent} high intent`);
    const notes: string[] = [];
    if (p.newStakeholders.length) {
      notes.push(
        `New at the email gate: ${p.newStakeholders.map((s) => s.name?.trim() || s.email).join(", ")}`
      );
    }
    if (p.forwarded) {
      notes.push(`${plural(p.forwarded, "personal link")} opened on another device — possibly forwarded`);
    }

    pages.push({
      pageId: p.pageId,
      title: p.title,
      headline: bits.join(" · "),
      people: named.slice(0, MAX_PEOPLE_PER_PAGE).map((l) => ({ who: l.who!, intent: l.intent, isNew: l.isNew })),
      anonymous: labelled.length - named.length,
      notes,
    });
  }

  const cooling = input.cooling
    .map((c) => ({ who: whoOf(c.visitor), pageId: c.pageId, pageTitle: c.pageTitle }))
    .filter((c): c is { who: string; pageId: string; pageTitle: string } => c.who !== null);

  if (pages.length === 0 && cooling.length === 0) return null;

  // Hottest pages first.
  pages.sort((a, b) => {
    const hot = (s: DigestPageSection) => s.people.filter((x) => x.intent === "High Intent").length;
    return hot(b) - hot(a) || b.people.length + b.anonymous - (a.people.length + a.anonymous);
  });

  const subjectBits: string[] = [];
  if (visitorsTotal) subjectBits.push(plural(visitorsTotal, "buyer") + " active");
  if (highIntentTotal) subjectBits.push(`${highIntentTotal} high intent`);
  if (newPeopleTotal) subjectBits.push(plural(newPeopleTotal, "new person", "new people"));
  if (cooling.length) subjectBits.push(`${cooling.length} going quiet`);

  return {
    subject: `Your buyers yesterday: ${subjectBits.join(", ")}`,
    totals: {
      visitors: visitorsTotal,
      highIntent: highIntentTotal,
      newPeople: newPeopleTotal,
      cooling: cooling.length,
    },
    pages,
    cooling,
  };
}

const INTENT_COLOR: Record<IntentLabel, string> = {
  "High Intent": "#15803d",
  Warm: "#b45309",
  Cooling: "#1d4ed8",
  Cold: "#71717a",
};

/** Email HTML for a digest. Every interpolated value is escaped. */
export function renderDigestHtml(digest: Digest, recipientName: string, appUrl: string): string {
  const e = escapeEmailHtml;
  const pageBlocks = digest.pages
    .map((p) => {
      const people = p.people
        .map(
          (x) =>
            `<li style="margin:2px 0;">${e(x.who)}${x.isNew ? ' <span style="color:#a1a1aa;">(new)</span>' : ""} — <span style="color:${INTENT_COLOR[x.intent]};font-weight:600;">${e(x.intent)}</span></li>`
        )
        .join("");
      const anon = p.anonymous
        ? `<li style="margin:2px 0;color:#71717a;">${p.anonymous} anonymous visitor${p.anonymous === 1 ? "" : "s"}</li>`
        : "";
      const notes = p.notes.map((n) => `<p style="font-size:13px;color:#3f3f46;margin:6px 0 0;">${e(n)}</p>`).join("");
      return `
      <div style="border-top:1px solid #e4e4e7;padding:16px 0;">
        <a href="${e(`${appUrl}/analytics/${p.pageId}`)}" style="font-size:15px;font-weight:600;color:#09090b;text-decoration:none;">${e(p.title)}</a>
        <p style="font-size:13px;color:#71717a;margin:4px 0 0;">${e(p.headline)}</p>
        ${people || anon ? `<ul style="font-size:13px;color:#3f3f46;margin:8px 0 0;padding-left:18px;">${people}${anon}</ul>` : ""}
        ${notes}
      </div>`;
    })
    .join("");

  const cooling = digest.cooling.length
    ? `
      <div style="border-top:1px solid #e4e4e7;padding:16px 0;">
        <p style="font-size:15px;font-weight:600;color:#09090b;margin:0;">Going quiet — follow up?</p>
        <p style="font-size:13px;color:#71717a;margin:4px 0 8px;">Engaged buyers with no activity for two weeks.</p>
        <ul style="font-size:13px;color:#3f3f46;margin:0;padding-left:18px;">${digest.cooling
          .map(
            (c) =>
              `<li style="margin:2px 0;">${e(c.who)} on <a href="${e(`${appUrl}/analytics/${c.pageId}`)}" style="color:#09090b;">${e(c.pageTitle)}</a></li>`
          )
          .join("")}</ul>
      </div>`
    : "";

  return `
<!DOCTYPE html>
<html>
  <body style="font-family:sans-serif;background:#f4f4f5;margin:0;padding:40px 16px;">
    <div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:32px;">
      <h1 style="font-size:20px;font-weight:700;margin:0 0 4px;color:#09090b;">Good morning${recipientName ? `, ${e(recipientName)}` : ""}</h1>
      <p style="font-size:14px;color:#71717a;margin:0 0 8px;line-height:1.5;">${e(digest.subject.replace(/^Your buyers yesterday: /, "In the last 24 hours: "))}.</p>
      ${pageBlocks}
      ${cooling}
      <a href="${e(`${appUrl}/analytics`)}"
         style="display:inline-block;margin-top:16px;background:#09090b;color:#fff;font-size:14px;font-weight:600;padding:10px 24px;border-radius:8px;text-decoration:none;">
        Open analytics
      </a>
      <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;line-height:1.5;">
        You get this digest on days your buyers were active. Turn it off in
        Settings &rarr; Notifications.
      </p>
    </div>
  </body>
</html>`;
}
