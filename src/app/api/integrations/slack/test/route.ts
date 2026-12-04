/**
 * POST /api/integrations/slack/test — send a sample alert to the connected
 * Slack webhook so the seller can confirm the channel before buyers arrive.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/api-error";
import { rateLimit } from "@/lib/rate-limit";
import { postSlackWebhook } from "@/lib/buyer-alerts";
import { formatSlackAlert } from "@/lib/buyer-alerts-format";
import { APP_NAME } from "@/lib/constants";
import { resolveSlackScope, slackWhere } from "@/lib/slack-scope";

const limiter = rateLimit({ limit: 5, window: "60s", prefix: "slack-test" });

export const POST = withErrorHandler(async (request: Request) => {
  const scope = await resolveSlackScope();
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { success } = await limiter.limit(scope.userId);
  if (!success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const row = await prisma.slackIntegration.findUnique({ where: slackWhere(scope) });
  if (!row) return NextResponse.json({ error: "Slack isn't connected" }, { status: 404 });

  const origin = new URL(request.url).origin;
  const ok = await postSlackWebhook(
    row.webhookUrl,
    formatSlackAlert({
      kind: "intent",
      pageTitle: `${APP_NAME} test alert`,
      who: "A buyer",
      action: "Clicked “Book a call” (this is a test)",
      analyticsUrl: `${origin}/analytics`,
    })
  );
  if (!ok) {
    return NextResponse.json(
      { error: "Slack rejected the message — check the webhook URL is still active" },
      { status: 502 }
    );
  }
  return NextResponse.json({ ok: true });
});
