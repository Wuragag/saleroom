/**
 * GET /api/cron/digest — daily buyer digest (Vercel Cron, see vercel.json).
 *
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else is 401
 * (and with no CRON_SECRET configured the route refuses to run at all).
 * Each user is claimed with `lastDigestAt` before sending, so a retried or
 * overlapping invocation never emails anyone twice.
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

  let cursor: string | undefined;
  let sent = 0;
  let skipped = 0;
  for (;;) {
    const users = await prisma.user.findMany({
      where: { digestEmails: true, pages: { some: { published: true } } },
      select: { id: true, name: true, email: true },
      orderBy: { id: "asc" },
      take: BATCH,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (users.length === 0) break;
    cursor = users[users.length - 1].id;

    for (const user of users) {
      const claimed = await prisma.user.updateMany({
        where: {
          id: user.id,
          OR: [{ lastDigestAt: null }, { lastDigestAt: { lt: new Date(now.getTime() - MIN_GAP_MS) } }],
        },
        data: { lastDigestAt: now },
      });
      if (claimed.count === 0) {
        skipped++;
        continue;
      }
      try {
        const digest = buildDigest(await loadDigestInput(user, since, now));
        if (!digest) {
          skipped++;
          continue;
        }
        const html = renderDigestHtml(digest, user.name, appUrl);
        if (resend) {
          await resend.emails.send({ from: EMAIL_FROM, to: user.email, subject: digest.subject, html });
        } else {
          console.log(`\n[Digest — dev mode]\nEmail: ${user.email}\nSubject: ${digest.subject}\n`);
        }
        sent++;
      } catch (err) {
        console.error("[cron digest]", user.id, err);
      }
    }
    if (users.length < BATCH) break;
  }

  return NextResponse.json({ ok: true, sent, skipped });
});
