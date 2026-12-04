/**
 * Buyer alert vocabulary + Slack formatting — pure, no I/O.
 *
 * One alert shape feeds every channel (owner email, Slack), so a "Maya
 * clicked Book a call" reads the same everywhere. Every string that came
 * from a buyer (names, emails, CTA labels) is untrusted: Slack mrkdwn is
 * escaped here and email HTML in email.ts.
 */

export type BuyerAlert =
  | {
      kind: "view";
      pageTitle: string;
      who: string;
      /** Shown under the headline when `who` is a name */
      contactEmail?: string | null;
      visitNumber: number;
      signals: string[];
      /** The visit also carried the visitor's first CTA click (its intent alert was folded in) */
      includesIntent?: boolean;
      analyticsUrl: string;
    }
  | {
      kind: "intent";
      pageTitle: string;
      who: string;
      contactEmail?: string | null;
      /** e.g. Clicked “Book a call” */
      action: string;
      analyticsUrl: string;
    }
  | {
      kind: "forwarded";
      pageTitle: string;
      /** The contact whose personal link was opened elsewhere */
      who: string;
      analyticsUrl: string;
    }
  | {
      kind: "new_stakeholder";
      pageTitle: string;
      who: string;
      email: string;
      analyticsUrl: string;
    };

export type BuyerAlertKind = BuyerAlert["kind"];

/** Which Slack toggle governs an alert kind. */
export function slackToggleFor(kind: BuyerAlertKind): "notifyViews" | "notifyIntent" | "notifySignals" {
  if (kind === "view") return "notifyViews";
  if (kind === "intent") return "notifyIntent";
  return "notifySignals";
}

/** Whether a Slack integration's toggles let this alert through. A view
 * alert that folded in a first CTA click also passes on the intent toggle —
 * otherwise "high-intent actions only" would silently lose that click. */
export function slackAllows(
  alert: BuyerAlert,
  toggles: { notifyViews: boolean; notifyIntent: boolean; notifySignals: boolean }
): boolean {
  if (alert.kind === "view" && alert.includesIntent && toggles.notifyIntent) return true;
  return toggles[slackToggleFor(alert.kind)];
}

/** Engaged-view alerts are routine; everything else is a one-shot key moment. */
export function isKeyAlert(alert: BuyerAlert): boolean {
  return alert.kind !== "view" || !!alert.includesIntent;
}

function visitLabel(n: number): string {
  return n <= 1 ? "first visit" : `visit #${n}`;
}

/** One plain-text line describing the alert (email subject, Slack fallback). */
export function alertHeadline(alert: BuyerAlert): string {
  switch (alert.kind) {
    case "view":
      return `${alert.who} is reading "${alert.pageTitle}" (${visitLabel(alert.visitNumber)})`;
    case "intent":
      return `${alert.who} on "${alert.pageTitle}": ${alert.action}`;
    case "forwarded":
      return `${alert.who}'s link to "${alert.pageTitle}" was opened on another device — possibly forwarded`;
    case "new_stakeholder":
      return `New person on "${alert.pageTitle}": ${alert.who}`;
  }
}

/** Supporting lines under the headline (plain text). */
export function alertDetails(alert: BuyerAlert): string[] {
  const email =
    (alert.kind === "view" || alert.kind === "intent") && alert.contactEmail && alert.contactEmail !== alert.who
      ? [alert.contactEmail]
      : [];
  switch (alert.kind) {
    case "view":
      return [...email, ...alert.signals];
    case "intent":
      return [...email, "This is the strongest buying signal — a good moment to follow up."];
    case "forwarded":
      return [
        "Their personal link was opened in a browser that hasn't seen this page before. If it's a colleague, there's a new stakeholder in the deal.",
      ];
    case "new_stakeholder":
      return [`${alert.email} entered their details at the email gate — they're not on your contact list yet.`];
  }
}

/** Escape Slack mrkdwn control characters (&, <, >). */
export function escapeSlack(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const EMOJI: Record<BuyerAlertKind, string> = {
  view: ":eyes:",
  intent: ":fire:",
  forwarded: ":incoming_envelope:",
  new_stakeholder: ":wave:",
};

export interface SlackPayload {
  text: string;
  blocks: unknown[];
}

/** Slack incoming-webhook payload (Block Kit with a plain-text fallback). */
export function formatSlackAlert(alert: BuyerAlert): SlackPayload {
  const headline = alertHeadline(alert);
  const details = alertDetails(alert);
  const blocks: unknown[] = [
    {
      type: "section",
      text: { type: "mrkdwn", text: `${EMOJI[alert.kind]} *${escapeSlack(headline)}*` },
    },
  ];
  if (details.length) {
    blocks.push({
      type: "context",
      elements: [{ type: "mrkdwn", text: details.map((d) => escapeSlack(d)).join("  ·  ") }],
    });
  }
  blocks.push({
    type: "actions",
    elements: [
      {
        type: "button",
        text: { type: "plain_text", text: "Open analytics" },
        url: alert.analyticsUrl,
      },
    ],
  });
  // `text` is the notification/fallback and Slack parses it as mrkdwn too —
  // unescaped, a buyer named "<!channel>" would ping the whole channel.
  return { text: escapeSlack(headline), blocks };
}

// ── Webhook URLs ──────────────────────────────────────────────────────────────

const SLACK_WEBHOOK = /^https:\/\/hooks\.slack\.com\/services\/[A-Z0-9]+\/[A-Z0-9]+\/[A-Za-z0-9]+$/;

/** Only genuine Slack incoming-webhook URLs (also keeps this from being an SSRF vector). */
export function isSlackWebhookUrl(url: unknown): url is string {
  return typeof url === "string" && url.length <= 200 && SLACK_WEBHOOK.test(url);
}

/** The webhook is a bearer secret: show only enough to recognise it. */
export function maskWebhookUrl(url: string): string {
  const parts = url.split("/");
  const secret = parts.pop() ?? "";
  return `${parts.join("/")}/••••${secret.slice(-4)}`;
}
