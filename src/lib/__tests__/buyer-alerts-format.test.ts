import { describe, it, expect } from "vitest";
import {
  alertHeadline,
  alertDetails,
  escapeSlack,
  formatSlackAlert,
  isKeyAlert,
  isSlackWebhookUrl,
  slackAllows,
  maskWebhookUrl,
  slackToggleFor,
  type BuyerAlert,
} from "@/lib/buyer-alerts-format";

const URL_OK = "https://hooks.slack.com/services/T0123ABC/B0456DEF/abcDEF123456xyz";

describe("isSlackWebhookUrl", () => {
  it("accepts genuine incoming-webhook URLs", () => {
    expect(isSlackWebhookUrl(URL_OK)).toBe(true);
  });

  it.each([
    ["http scheme", URL_OK.replace("https", "http")],
    ["other host", URL_OK.replace("hooks.slack.com", "hooks.slack.com.evil.io")],
    ["userinfo trick", "https://hooks.slack.com@evil.io/services/T1/B2/abc"],
    ["extra path", `${URL_OK}/x`],
    ["query string", `${URL_OK}?x=1`],
    ["workflow trigger path", "https://hooks.slack.com/triggers/T1/B2/abc"],
    ["too long", `${URL_OK}${"a".repeat(200)}`],
  ])("rejects %s", (_, url) => {
    expect(isSlackWebhookUrl(url)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(isSlackWebhookUrl(undefined)).toBe(false);
    expect(isSlackWebhookUrl(42)).toBe(false);
  });
});

describe("maskWebhookUrl", () => {
  it("hides the secret but the last 4 chars", () => {
    const masked = maskWebhookUrl(URL_OK);
    expect(masked).toBe("https://hooks.slack.com/services/T0123ABC/B0456DEF/••••6xyz");
    expect(masked).not.toContain("abcDEF123456");
  });
});

describe("escapeSlack", () => {
  it("neutralises mrkdwn links and mentions", () => {
    expect(escapeSlack("<!channel> <https://evil.io|click> & co")).toBe(
      "&lt;!channel&gt; &lt;https://evil.io|click&gt; &amp; co"
    );
  });
});

describe("alert vocabulary", () => {
  const view: BuyerAlert = {
    kind: "view",
    pageTitle: "Q3 Proposal",
    who: "Maya",
    visitNumber: 3,
    signals: ["Viewed pricing"],
    analyticsUrl: "https://app/analytics/p1",
  };

  it("maps kinds to Slack toggles", () => {
    expect(slackToggleFor("view")).toBe("notifyViews");
    expect(slackToggleFor("intent")).toBe("notifyIntent");
    expect(slackToggleFor("forwarded")).toBe("notifySignals");
    expect(slackToggleFor("new_stakeholder")).toBe("notifySignals");
  });

  it("writes headlines per kind", () => {
    expect(alertHeadline(view)).toBe('Maya is reading "Q3 Proposal" (visit #3)');
    expect(alertHeadline({ ...view, visitNumber: 1 })).toContain("(first visit)");
    expect(
      alertHeadline({ kind: "intent", pageTitle: "Q3", who: "Maya", action: "Clicked “Book”", analyticsUrl: "" })
    ).toBe('Maya on "Q3": Clicked “Book”');
    expect(
      alertHeadline({ kind: "new_stakeholder", pageTitle: "Q3", who: "Raj", email: "raj@acme.com", analyticsUrl: "" })
    ).toBe('New person on "Q3": Raj');
    expect(alertDetails(view)).toEqual(["Viewed pricing"]);
  });

  it("formats a Slack payload with escaped buyer text and a deep-link button", () => {
    const p = formatSlackAlert({ ...view, who: "<!here> Mallory" });
    // The fallback text is parsed as mrkdwn by Slack too — must be escaped.
    expect(p.text).toContain("&lt;!here&gt; Mallory");
    expect(p.text).not.toContain("<!here>");
    const section = p.blocks[0] as { text: { text: string } };
    expect(section.text.text).toContain("&lt;!here&gt; Mallory");
    expect(section.text.text).not.toContain("<!here>");
    const actions = p.blocks[p.blocks.length - 1] as { elements: Array<{ url: string }> };
    expect(actions.elements[0].url).toBe("https://app/analytics/p1");
  });

  it("omits the context block when there are no details", () => {
    const p = formatSlackAlert({ ...view, signals: [] });
    expect(p.blocks).toHaveLength(2);
  });
});

describe("slackAllows / isKeyAlert", () => {
  const base = { pageTitle: "Q3", who: "Maya", analyticsUrl: "" };
  const view: BuyerAlert = { kind: "view", ...base, visitNumber: 1, signals: [] };
  const viewWithCta: BuyerAlert = { ...view, includesIntent: true } as BuyerAlert;
  const intentOnly = { notifyViews: false, notifyIntent: true, notifySignals: false };

  it("lets a view alert that folded in a first CTA through on the intent toggle", () => {
    expect(slackAllows(view, intentOnly)).toBe(false);
    expect(slackAllows(viewWithCta, intentOnly)).toBe(true);
    expect(slackAllows(viewWithCta, { notifyViews: false, notifyIntent: false, notifySignals: true })).toBe(false);
  });

  it("treats everything but a plain view as a key alert", () => {
    expect(isKeyAlert(view)).toBe(false);
    expect(isKeyAlert(viewWithCta)).toBe(true);
    expect(isKeyAlert({ kind: "forwarded", ...base })).toBe(true);
  });

  it("shows the contact email under a named visitor", () => {
    expect(alertDetails({ ...view, contactEmail: "maya@acme.com" } as BuyerAlert)).toEqual(["maya@acme.com"]);
    expect(alertDetails({ ...view, who: "maya@acme.com", contactEmail: "maya@acme.com" } as BuyerAlert)).toEqual([]);
  });
});
