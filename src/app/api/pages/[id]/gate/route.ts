import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { upsertContactFromActivity } from "@/lib/contacts";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { GATE_PASS_TTL_MS, gatePassCookieName, pageAuthSecret, refCookieName, signGatePass } from "@/lib/page-gate";
import { hashVisitorId, isPlausibleVisitorId } from "@/lib/visitor-hash";
import { isInternalViewer } from "@/lib/internal-viewer";
import { queueBuyerAlert } from "@/lib/buyer-alerts";

const limiter = rateLimit({ limit: 10, window: "60s", prefix: "email-gate" });

/**
 * POST /api/pages/[id]/gate
 * Email gate submission. A new address gets its own PageContact and ref
 * cookie. An address that already has a contact on this page (someone the
 * seller shared it with) only passes the gate: the visitor hasn't proven they
 * own that inbox, so they get neither that contact's ref token nor the power
 * to rename it.
 * Body: { email: string, name?: string }
 */
export const POST = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  try {
    const ip = getClientIp(req);
    const { success } = await limiter.limit(ip);
    if (!success) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { id: pageId } = await params;
    const body = await safeJson<{ email?: unknown; name?: unknown; visitorId?: unknown }>(req);
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const name =
      typeof body?.name === "string" ? body.name.trim().slice(0, 120) || null : null;

    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }

    // Verify the page exists and requires email
    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        requireEmail: true,
        published: true,
        teamId: true,
        userId: true,
        title: true,
      },
    });

    // Only pages actually serving an email gate accept a signup: this route
    // is unauthenticated, so an arbitrary page id (a draft, or a page with no
    // gate) must not be a write path into its PageContacts or the team's
    // Contacts book.
    if (!page || !page.published || !page.requireEmail) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }

    // An email-gate signup is a capture moment — mirror it into the canonical
    // Contacts book (fire-safe, adds no failure mode to this public route).
    await upsertContactFromActivity(
      { teamId: page.teamId, userId: page.userId },
      { email, name }
    );

    const cookieStore = await cookies();
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      // "/", not "/p/": POST /api/buyer/session checks these cookies
      // (passesBuyerGates) before it starts tracking, and a "/p/" cookie is
      // never sent to /api/ — every email-gated visit went untracked.
      path: "/",
      sameSite: "lax" as const,
    };

    const existing = await prisma.pageContact.findUnique({
      where: { pageId_email: { pageId, email } },
      select: { id: true },
    });

    let created: { id: string; refToken: string } | null = null;
    if (!existing) {
      try {
        created = await prisma.pageContact.create({
          // Someone the seller never added: a newly discovered stakeholder.
          data: { pageId, email, name, refToken: nanoid(12), selfRegistered: true, source: "GATE" },
          select: { id: true, refToken: true },
        });
      } catch (err) {
        // Lost a race with a concurrent submit for the same address: treat
        // it as existing.
        if ((err as { code?: string })?.code !== "P2002") throw err;
      }
    }

    if (created) {
      // Their own contact: future visits bypass the gate and are attributed.
      cookieStore.set(refCookieName(pageId), created.refToken, {
        ...cookieOptions,
        maxAge: 30 * 24 * 60 * 60, // 30 days
      });

      // Newness is decided by the insert itself (P2002 above), so a
      // double-submitted form can't record two discoveries. The seller's own
      // team opening the page isn't a stakeholder.
      if (!(await isInternalViewer(page))) {
        await prisma.buyerSignal.create({
          data: { pageId, type: "NEW_STAKEHOLDER", contactId: created.id },
        });
        queueBuyerAlert(pageId, {
          kind: "new_stakeholder",
          pageTitle: page.title,
          who: name || email,
          email,
          analyticsUrl: `${req.nextUrl.origin}/analytics/${pageId}`,
        });
      }

      // Attach the anonymous visitor record this browser's earlier visits
      // created (only one with no identity yet). Only for a contact the
      // visitor just created: typing someone else's address must not pull
      // this browser into that person's history.
      if (isPlausibleVisitorId(body?.visitorId)) {
        await prisma.buyerVisitor.updateMany({
          where: {
            visitorHash: hashVisitorId(body.visitorId, pageId),
            pageId,
            contactId: null,
          },
          data: { contactId: created.id },
        });
      }
    } else {
      cookieStore.set(gatePassCookieName(pageId), signGatePass(pageId, pageAuthSecret()), {
        ...cookieOptions,
        maxAge: GATE_PASS_TTL_MS / 1000,
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[gate POST]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
});
