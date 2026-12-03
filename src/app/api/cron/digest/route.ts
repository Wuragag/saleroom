/**
 * GET /api/cron/digest — daily buyer digest (Vercel Cron, see vercel.json).
 *
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else is 401
 * (and with no CRON_SECRET configured the route refuses to run at all).
 * Each user is claimed with `lastDigestAt` before sending, so a retried or
 * overlapping invocation never emails anyone twice; a failed send releases
 * the claim so a retry can deliver it.
 *
 * Users are taken least-recently-digested first and sent in small concurrent
 * chunks under a time budget: if a run ever stops short, the users it didn't
 * reach are first in line next time instead of the same tail missing out
 * every day.
 */

import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/api-error";
import { buildDigest, renderDigestHtml } from "@/lib/digest";
import { loadDigestInput } from "@/lib/digest-queries";
import { EMAIL_FROM } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const WINDOW_MS = 24 * 60 * 60 * 1000;
/** A user digested within this long is skipped (retry / double-fire guard). */
const MIN_GAP_MS = 20 * 60 * 60 * 1000;
const BATCH = 100;
const CONCURRENCY = 8;
/** Stop claiming new users well before maxDuration. */
const TIME_BUDGET_MS = 240_000;

export const GET = withErrorHandler(async (req: NextRequest) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  }
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const since = new Date(now.getTime() - WINDOW_MS);
  const appUrl = process.env.NEXTAUTH_URL ?? req.nextUrl.origin;
  const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

  const startedAt = Date.now();
  const failedIds = new Set<string>();
  const due = new Date(now.getTime() - MIN_GAP_MS);
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  type DigestUser = { id: string; name: string; email: string; lastDigestAt: Date | null };
  const processUser = async (user: DigestUser): Promise<void> => {
    const claimed = await prisma.user.updateMany({
      where: { id: user.id, OR: [{ lastDigestAt: null }, { lastDigestAt: { lt: due } }] },
      data: { lastDigestAt: now },
    });
    if (claimed.count === 0) {
      skipped++;
      return;
    }
    try {
      const digest = buildDigest(await loadDigestInput(user, since, now));
      if (!digest) {
        skipped++;
        return;
      }
      const html = renderDigestHtml(digest, user.name, appUrl);
      if (resend) {
        // Resend reports API failures in `error` rather than throwing.
        const { error } = await resend.emails.send({ from: EMAIL_FROM, to: user.email, subject: digest.subject, html });
        if (error) throw new Error(`${error.name}: ${error.message}`);
      } else {
        console.log(`\n[Digest — dev mode]\nEmail: ${user.email}\nSubject: ${digest.subject}\n`);
      }
      sent++;
    } catch (err) {
      failed++;
      failedIds.add(user.id);
      console.error("[cron digest]", user.id, err);
      // Release the claim so the next run (or a manual retry) can deliver.
      await prisma.user
        .updateMany({ where: { id: user.id, lastDigestAt: now }, data: { lastDigestAt: user.lastDigestAt } })
        .catch(() => {});
    }
  };

  let outOfTime = false;
  for (;;) {
    // Due users only, least recently digested first. Claimed users drop out
    // of this filter, so each page is a fresh query (no cursor needed); a
    // user whose send failed is released, so it's excluded explicitly.
    const users: DigestUser[] = await prisma.user.findMany({
      where: {
        digestEmails: true,
        pages: { some: { published: true } },
        OR: [{ lastDigestAt: null }, { lastDigestAt: { lt: due } }],
        ...(failedIds.size ? { id: { notIn: [...failedIds] } } : {}),
      },
      select: { id: true, name: true, email: true, lastDigestAt: true },
      orderBy: [{ lastDigestAt: { sort: "asc", nulls: "first" } }, { id: "asc" }],
      take: BATCH,
    });
    if (users.length === 0) break;
    for (let i = 0; i < users.length; i += CONCURRENCY) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) {
        outOfTime = true;
        break;
      }
      const chunk = users.slice(i, i + CONCURRENCY);
      await Promise.all(chunk.map(processUser));
    }
    if (outOfTime || users.length < BATCH) break;
  }
  if (outOfTime) console.warn("[cron digest] time budget reached; remaining users go first next run");

  return NextResponse.json({ ok: true, sent, skipped, failed, complete: !outOfTime });
});
