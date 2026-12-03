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
import { getUserTeamId } from "@/lib/team-auth";
import {
  formatSlackAlert,
  isKeyAlert,
  isSlackWebhookUrl,
  slackAllows,
  type BuyerAlert,
  type SlackPayload,
} from "@/lib/buyer-alerts-format";

// Per page per hour. Routine engaged-view alerts and one-shot key moments
// (first CTA, forwarded link, new stakeholder) have separate budgets: a busy
// room's view emails must never use up the budget a key alert needs — its
// claim is already spent, so a throttled key alert would be lost for good.
const emailViewLimiter = rateLimit({ limit: 5, window: "1h", prefix: "notify" });
const emailKeyLimiter = rateLimit({ limit: 30, window: "1h", prefix: "notify-key" });
const slackViewLimiter = rateLimit({ limit: 30, window: "1h", prefix: "notify-slack" });
const slackKeyLimiter = rateLimit({ limit: 60, window: "1h", prefix: "notify-slack-key" });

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

/**
 * The Slack integration that receives a page's alerts — the same scope the
 * Settings screen edits (slack-scope.ts): a team page goes to the team's
 * channel; a page of a teamless user to their own. PRIVATE pages are
 * creator-only, so they never reach a shared team channel, and a teamless
 * page of someone who has since joined a team has no channel at all.
 */
export async function slackIntegrationForPage(page: {
  teamId: string | null;
  userId: string;
  visibility: string;
}) {
  if (page.teamId) {
    if (page.visibility === "PRIVATE") return null;
    return prisma.slackIntegration.findUnique({ where: { teamId: page.teamId } });
  }
  if (await getUserTeamId(page.userId)) return null;
  return prisma.slackIntegration.findUnique({ where: { userId: page.userId } });
}

async function dispatch(pageId: string, alert: BuyerAlert): Promise<void> {
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: {
      notifyOnView: true,
      teamId: true,
      userId: true,
      visibility: true,
      user: { select: { email: true } },
    },
  });
  if (!page) return;

  const key = isKeyAlert(alert);
  const jobs: Promise<unknown>[] = [];
  if (page.notifyOnView && page.user.email) {
    const email = page.user.email;
    jobs.push(
      (async () => {
        const { success } = await (key ? emailKeyLimiter : emailViewLimiter).limit(pageId);
        if (success) await sendBuyerAlertEmail(email, alert);
      })()
    );
  }

  const slack = await slackIntegrationForPage(page);
  if (slack && slackAllows(alert, slack)) {
    jobs.push(
      (async () => {
        const { success } = await (key ? slackKeyLimiter : slackViewLimiter).limit(pageId);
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
