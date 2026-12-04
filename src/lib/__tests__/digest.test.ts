import { describe, it, expect } from "vitest";
import { buildDigest, renderDigestHtml, type DigestVisitor, type DigestPageInput } from "@/lib/digest";

const NOW = new Date("2026-12-03T07:00:00Z");
const SINCE = new Date("2026-12-02T07:00:00Z");
const h = (hoursAgo: number) => new Date(NOW.getTime() - hoursAgo * 3600_000);
const d = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 86400_000);

function visitor(o: Partial<DigestVisitor> = {}): DigestVisitor {
  return {
    name: "Maya",
    email: "maya@acme.com",
    engagementScore: 40,
    ctaClicked: false,
    pricingTabViewed: false,
    firstSeenAt: d(5),
    lastSeenAt: h(2),
    ...o,
  };
}

function page(o: Partial<DigestPageInput> = {}): DigestPageInput {
  return { pageId: "p1", title: "Q3 Proposal", sessions: 1, visitors: [], forwarded: 0, newStakeholders: [], ...o };
}

describe("buildDigest", () => {
  it("returns null on a day with nothing to report", () => {
    expect(buildDigest({ recipientName: "Sam", pages: [page()], cooling: [], now: NOW, since: SINCE })).toBeNull();
    expect(buildDigest({ recipientName: "Sam", pages: [], cooling: [], now: NOW, since: SINCE })).toBeNull();
  });

  it("summarises visitors with intent, new and anonymous counts", () => {
    const digest = buildDigest({
      recipientName: "Sam",
      pages: [
        page({
          visitors: [
            visitor({ ctaClicked: true, engagementScore: 80 }),
            visitor({ name: "Raj", email: "raj@acme.com", firstSeenAt: h(3) }),
            visitor({ name: null, email: null, engagementScore: 10 }),
          ],
        }),
      ],
      cooling: [],
      now: NOW,
      since: SINCE,
    })!;
    expect(digest.totals).toEqual({ visitors: 3, highIntent: 1, newPeople: 0, cooling: 0 });
    const s = digest.pages[0];
    expect(s.headline).toBe("3 visitors · 1 new · 1 high intent");
    expect(s.people.map((p) => [p.who, p.intent, p.isNew])).toEqual([
      ["Maya", "High Intent", false],
      ["Raj", "Warm", true],
    ]);
    expect(s.anonymous).toBe(1);
    expect(digest.subject).toBe("Your buyers yesterday: 3 buyers active, 1 high intent");
  });

  it("reports signals and cooling buyers even without visits", () => {
    const digest = buildDigest({
      recipientName: "Sam",
      pages: [page({ forwarded: 2, newStakeholders: [{ name: null, email: "cfo@acme.com" }] })],
      cooling: [
        { pageId: "p2", pageTitle: "Renewal", visitor: visitor({ lastSeenAt: d(14.5) }) },
        { pageId: "p2", pageTitle: "Renewal", visitor: visitor({ name: null, email: null }) },
      ],
      now: NOW,
      since: SINCE,
    })!;
    expect(digest.pages[0].notes).toEqual([
      "New at the email gate: cfo@acme.com",
      "2 personal links opened on another device — possibly forwarded",
    ]);
    // Anonymous cooling visitors aren't actionable — dropped.
    expect(digest.cooling).toEqual([{ who: "Maya", pageId: "p2", pageTitle: "Renewal" }]);
    expect(digest.subject).toContain("1 new person");
    expect(digest.subject).toContain("1 going quiet");
  });

  it("puts the hottest page first and caps people per page", () => {
    const many = Array.from({ length: 8 }, (_, i) => visitor({ name: `V${i}`, email: `v${i}@x.io` }));
    const digest = buildDigest({
      recipientName: "Sam",
      pages: [page({ pageId: "cold", visitors: many }), page({ pageId: "hot", visitors: [visitor({ ctaClicked: true })] })],
      cooling: [],
      now: NOW,
      since: SINCE,
    })!;
    expect(digest.pages.map((p) => p.pageId)).toEqual(["hot", "cold"]);
    expect(digest.pages[1].people).toHaveLength(5);
  });
});

describe("renderDigestHtml", () => {
  it("escapes every buyer- and seller-supplied string", () => {
    const digest = buildDigest({
      recipientName: "Sam",
      pages: [page({ title: "<script>x</script>", visitors: [visitor({ name: '<img src=x onerror="y">' })] })],
      cooling: [],
      now: NOW,
      since: SINCE,
    })!;
    const html = renderDigestHtml(digest, "<b>Sam</b>", "https://app.example");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>Sam</b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("https://app.example/analytics/p1");
  });
});
