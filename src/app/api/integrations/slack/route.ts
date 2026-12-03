/**
 * Slack alerts for buyer activity (Settings → Integrations).
 *
 * GET    → { connected, webhook (masked), notifyViews, notifyIntent, notifySignals, canEdit }
 * PUT    { webhookUrl?, notifyViews?, notifyIntent?, notifySignals? } → same shape
 * DELETE → disconnect
 *
 * Scoped like the AI-credit pool: the caller's team (editable by a team
 * OWNER, visible to every member), or the user themself when teamless. The
 * webhook URL is a bearer secret and is never sent back after saving.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { isSlackWebhookUrl, maskWebhookUrl } from "@/lib/buyer-alerts-format";
import { resolveSlackScope, slackWhere, type SlackScope } from "@/lib/slack-scope";

async function snapshot(scope: SlackScope) {
  const row = await prisma.slackIntegration.findUnique({ where: slackWhere(scope) });
  return {
    connected: !!row,
    webhook: row ? maskWebhookUrl(row.webhookUrl) : null,
    notifyViews: row?.notifyViews ?? true,
    notifyIntent: row?.notifyIntent ?? true,
    notifySignals: row?.notifySignals ?? true,
    canEdit: scope.canEdit,
    teamScoped: !!scope.teamId,
  };
}

export const GET = withErrorHandler(async () => {
  const scope = await resolveSlackScope();
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await snapshot(scope));
});

export const PUT = withErrorHandler(async (request: Request) => {
  const scope = await resolveSlackScope();
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!scope.canEdit) {
    return NextResponse.json({ error: "Only a team owner can change Slack alerts" }, { status: 403 });
  }

  const body = await safeJson<{
    webhookUrl?: unknown;
    notifyViews?: unknown;
    notifyIntent?: unknown;
    notifySignals?: unknown;
  }>(request);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const toggles: { notifyViews?: boolean; notifyIntent?: boolean; notifySignals?: boolean } = {};
  for (const key of ["notifyViews", "notifyIntent", "notifySignals"] as const) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "boolean") {
      return NextResponse.json({ error: `${key} must be a boolean` }, { status: 400 });
    }
    toggles[key] = body[key] as boolean;
  }

  let webhookUrl: string | undefined;
  if (body.webhookUrl !== undefined) {
    const raw = typeof body.webhookUrl === "string" ? body.webhookUrl.trim() : body.webhookUrl;
    if (!isSlackWebhookUrl(raw)) {
      return NextResponse.json(
        { error: "Paste a Slack incoming-webhook URL (https://hooks.slack.com/services/…)" },
        { status: 400 }
      );
    }
    webhookUrl = raw;
  }

  const where = slackWhere(scope);
  const existing = await prisma.slackIntegration.findUnique({ where, select: { id: true } });
  if (!existing && !webhookUrl) {
    return NextResponse.json({ error: "webhookUrl is required to connect Slack" }, { status: 400 });
  }

  // Not an upsert: Prisma validates the create branch even when it would
  // update, and a toggle-only PUT has no webhookUrl for it.
  if (existing) {
    await prisma.slackIntegration.update({
      where,
      data: { ...toggles, ...(webhookUrl ? { webhookUrl } : {}) },
    });
  } else {
    await prisma.slackIntegration.create({
      data: {
        ...(scope.teamId ? { teamId: scope.teamId } : { userId: scope.userId }),
        webhookUrl: webhookUrl!,
        ...toggles,
      },
    });
  }
  return NextResponse.json(await snapshot(scope));
});

export const DELETE = withErrorHandler(async () => {
  const scope = await resolveSlackScope();
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!scope.canEdit) {
    return NextResponse.json({ error: "Only a team owner can change Slack alerts" }, { status: 403 });
  }
  await prisma.slackIntegration.deleteMany({ where: slackWhere(scope) });
  // A personal webhook left over from before the user joined a team is
  // never used (team members' alerts follow the team) — clear it too.
  if (scope.teamId) await prisma.slackIntegration.deleteMany({ where: { userId: scope.userId } });
  return NextResponse.json(await snapshot(scope));
});
