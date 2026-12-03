import { describe, it, expect } from "vitest";
import { buildBuyingCommittee, type CommitteeContactInput } from "@/lib/deal-committee";

const NOW = new Date("2026-12-03T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400_000);

function contact(o: Partial<CommitteeContactInput> & { email: string }): CommitteeContactInput {
  return {
    pageId: "p1",
    name: null,
    source: "SELLER",
    forwarded: false,
    visitors: [],
    ...o,
  };
}
const visit = (score: number, days: number, sessions = 1) => ({
  engagementScore: score,
  ctaClicked: false,
  pricingTabViewed: false,
  lastSeenAt: daysAgo(days),
  totalSessions: sessions,
});

describe("buildBuyingCommittee", () => {
  it("splits stakeholders into engaged and not engaged", () => {
    const c = buildBuyingCommittee({
      stakeholders: [
        { email: "Maya@Acme.com", name: "Maya", title: "VP Ops" },
        { email: "cfo@acme.com", name: "Dana", title: "CFO" },
      ],
      contacts: [contact({ email: "maya@acme.com", visitors: [visit(80, 1, 2)] })],
      viewablePageIds: new Set(["p1"]),
      anonymousVisitors: 3,
      now: NOW,
    });
    expect(c.stakeholderCount).toBe(2);
    expect(c.engagedStakeholderCount).toBe(1);
    expect(c.anonymousVisitors).toBe(3);
    expect(c.members.map((m) => [m.email, m.status, m.intent])).toEqual([
      ["maya@acme.com", "engaged", "High Intent"],
      ["cfo@acme.com", "not_engaged", null],
    ]);
  });

  it("surfaces engaged non-stakeholders as discovered, with gate/forwarded flags", () => {
    const c = buildBuyingCommittee({
      stakeholders: [],
      contacts: [
        contact({ email: "raj@acme.com", name: "Raj", source: "GATE", visitors: [visit(40, 2)] }),
        contact({ email: "raj@acme.com", pageId: "p2", forwarded: true, visitors: [visit(20, 1)] }),
        contact({ email: "silent@acme.com", visitors: [] }),
      ],
      viewablePageIds: new Set(["p1", "p2"]),
      anonymousVisitors: 0,
      now: NOW,
    });
    expect(c.discoveredCount).toBe(1);
    const raj = c.members[0];
    expect(raj).toMatchObject({
      email: "raj@acme.com",
      name: "Raj",
      status: "discovered",
      viaGate: true,
      forwarded: true,
      roomsEngaged: 2,
      sessions: 2,
    });
    // Contacts who never opened anything aren't committee members.
    expect(c.members.find((m) => m.email === "silent@acme.com")).toBeUndefined();
  });

  it("never reveals non-stakeholder contacts from rooms the viewer can't open", () => {
    const c = buildBuyingCommittee({
      stakeholders: [],
      contacts: [contact({ email: "secret@acme.com", pageId: "private", visitors: [visit(50, 1)] })],
      viewablePageIds: new Set(["p1"]),
      anonymousVisitors: 0,
      now: NOW,
    });
    expect(c.members).toEqual([]);
  });

  it("orders engaged first, then discovered, then silent stakeholders", () => {
    const c = buildBuyingCommittee({
      stakeholders: [
        { email: "a@x.io", name: "A", title: "" },
        { email: "b@x.io", name: "B", title: "" },
      ],
      contacts: [
        contact({ email: "b@x.io", visitors: [visit(35, 3)] }),
        contact({ email: "new@x.io", visitors: [visit(35, 1)] }),
      ],
      viewablePageIds: new Set(["p1"]),
      anonymousVisitors: 0,
      now: NOW,
    });
    expect(c.members.map((m) => m.email)).toEqual(["b@x.io", "new@x.io", "a@x.io"]);
  });
});
