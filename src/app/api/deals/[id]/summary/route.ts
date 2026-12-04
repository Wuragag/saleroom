import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkDealAccess } from "@/lib/deal-auth";
import { getUserTeamId } from "@/lib/team-auth";
import { withErrorHandler } from "@/lib/api-error";
import { getDealDetail } from "@/lib/deal-queries";
import { loadDealActivity } from "@/lib/deal-activity";
import {
  buildDealActivityFacts,
  cleanSummaryText,
  DEAL_SUMMARY_SYSTEM,
  dealSummaryPrompt,
} from "@/lib/deal-summary";
import { AI_CREDIT_COSTS, chargeCredits, InsufficientCreditsError, refundCredits } from "@/lib/ai-credits";
import { callClaudeWithRetries } from "@/lib/ai-page-generation";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

// One (paid) completion per request.
export const maxDuration = 60;

const summaryLimiter = rateLimit({ limit: 5, window: "60s", prefix: "deal-summary" });
/** A generation older than this is treated as crashed and can be re-claimed. */
const CLAIM_STALE_MS = 2 * 60 * 1000;

/** POST /api/deals/[id]/summary — generate (and cache) an AI activity brief. */
export const POST = withErrorHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const access = await checkDealAccess(id, "view");
  if (!access.authorized) {
    const status = !access.session ? 401 : access.reason === "Deal not found" ? 404 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }
  const viewerId: string = access.session.user.id;

  const { success } = await summaryLimiter.limit(`${viewerId}:${getClientIp(request)}`);
  if (!success) {
    return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
  }

  const viewerTeamId = await getUserTeamId(viewerId);
  const deal = await getDealDetail(id, viewerId, viewerTeamId);
  if (!deal) return NextResponse.json({ error: "Deal not found" }, { status: 404 });

  // One generation at a time per deal: a double-click can't buy two.
  const now = new Date();
  const claim = await prisma.deal.updateMany({
    where: {
      id,
      OR: [{ aiSummaryStartedAt: null }, { aiSummaryStartedAt: { lt: new Date(now.getTime() - CLAIM_STALE_MS) } }],
    },
    data: { aiSummaryStartedAt: now },
  });
  if (claim.count !== 1) {
    return NextResponse.json(
      { error: "A summary is already being generated for this deal.", code: "IN_PROGRESS" },
      { status: 409 }
    );
  }

  try {
    const rooms = deal.rooms.filter((r) => !r.restricted).map((r) => ({ id: r.id, title: r.title }));
    const recent = await loadDealActivity(rooms, now);
    const facts = buildDealActivityFacts(deal, recent, now);

    try {
      await chargeCredits(deal.teamId, viewerId, AI_CREDIT_COSTS.dealSummary);
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return NextResponse.json(
          { error: err.message, code: err.code, required: err.required, available: err.available },
          { status: 403 }
        );
      }
      throw err;
    }

    let raw: string;
    try {
      raw = await callClaudeWithRetries({
        system: DEAL_SUMMARY_SYSTEM,
        messages: [{ role: "user", content: dealSummaryPrompt(facts) }],
        maxTokens: 800,
      });
    } catch (err) {
      console.error("[deal summary]", err);
      await refundCredits(deal.teamId, viewerId, AI_CREDIT_COSTS.dealSummary).catch(() => {});
      return NextResponse.json(
        { error: "The AI summary isn't available right now. Try again in a minute." },
        { status: 502 }
      );
    }
    const text = cleanSummaryText(raw);
    if (!text) {
      await refundCredits(deal.teamId, viewerId, AI_CREDIT_COSTS.dealSummary).catch(() => {});
      return NextResponse.json({ error: "The summary came back empty. Try again." }, { status: 502 });
    }

    const generatedAt = new Date();
    await prisma.deal.update({
      where: { id },
      data: {
        aiSummary: text,
        aiSummaryAt: generatedAt,
        aiSummaryStartedAt: null,
        aiSummaryRoomIds: rooms.map((r) => r.id),
      },
    });
    return NextResponse.json({ text, generatedAt: generatedAt.toISOString() });
  } finally {
    // Release the claim on every path (success already cleared it; harmless).
    await prisma.deal
      .updateMany({ where: { id, aiSummaryStartedAt: now }, data: { aiSummaryStartedAt: null } })
      .catch(() => {});
  }
});
