/**
 * Buyer alert dispatch — DB + network helper.
 *
 * Every seller-facing buyer alert (engaged view, CTA click, forwarded link,
 * new stakeholder) goes through `queueBuyerAlert`, which runs after the
 * response so the buyer's request never waits on email or Slack:
 *  - owner email when the page has view notifications on (Page.notifyOnView)
 *  - Slack when the page's team (or teamless owner) connected a webhook and
 *    the alert kind's toggle is on
 * Both are throttled per page so a busy room can't flood an inbox/channel.
 */

import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { sendBuyerAlertEmail } from "@/lib/email";
import { formatSlackAlert, isSlackWebhookUrl, slackToggleFor, type BuyerAlert, type SlackPayload } from "@/lib/buyer-alerts-format";

// Max 5 alert emails per hour per page, 30 Slack messages per hour per page.
const emailLimiter = rateLimit({ limit: 5, window: "1h", prefix: "notify" });
const slackLimiter = rateLimit({ limit: 30, window: "1h", prefix: "notify-slack" });

const SLACK_TIMEOUT_MS = 5_000;

/** POST a payload to a Slack incoming webhook. Resolves to ok/false, never throws. */
export async function postSlackWebhook(url: string, payload: SlackPayload): Promise<boolean> {
  if (!isSlackWebhookUrl(url)) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(SLACK_TIMEOUT_MS),
      redirect: "error",
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** The Slack integration that receives a page's alerts (team, else owner). */
export async function slackIntegrationForPage(page: { teamId: string | null; userId: string }) {
  return prisma.slackIntegration.findUnique({
    where: page.teamId ? { teamId: page.teamId } : { userId: page.userId },
  });
}

async function dispatch(pageId: string, alert: BuyerAlert): Promise<void> {
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: {
      notifyOnView: true,
      teamId: true,
      userId: true,
      user: { select: { email: true } },
    },
  });
  if (!page) return;

  const jobs: Promise<unknown>[] = [];
  if (page.notifyOnView && page.user.email) {
    const email = page.user.email;
    jobs.push(
      (async () => {
        const { success } = await emailLimiter.limit(pageId);
        if (success) await sendBuyerAlertEmail(email, alert);
      })()
    );
  }

  const slack = await slackIntegrationForPage(page);
  if (slack && slack[slackToggleFor(alert.kind)]) {
    jobs.push(
      (async () => {
        const { success } = await slackLimiter.limit(pageId);
        if (success) await postSlackWebhook(slack.webhookUrl, formatSlackAlert(alert));
      })()
    );
  }

  const results = await Promise.allSettled(jobs);
  for (const r of results) {
    if (r.status === "rejected") console.error("[buyer alert]", r.reason);
  }
}

/** Fire-and-forget after the response. Call only from a request context. */
export function queueBuyerAlert(pageId: string, alert: BuyerAlert): void {
  after(async () => {
    try {
      await dispatch(pageId, alert);
    } catch (err) {
      console.error("[buyer alert]", err);
    }
  });
}
