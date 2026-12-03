import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { upsertContactFromActivity } from "@/lib/contacts";
import { withErrorHandler } from "@/lib/api-error";
import { hashVisitorId, isPlausibleVisitorId } from "@/lib/visitor-hash";
import { isInternalViewer } from "@/lib/internal-viewer";
import { queueBuyerAlert } from "@/lib/buyer-alerts";

const limiter = rateLimit({ limit: 10, window: "60s" });

/**
 * POST /api/pages/[id]/gate
 * Email gate submission: creates/finds a PageContact and sets a ref cookie.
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
    const body = await req.json();
    const email = (body.email as string)?.trim().toLowerCase();
    const name = (body.name as string)?.trim() || null;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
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

    // This route is unauthenticated and page ids are visible in public HTML:
    // only a page that is actually serving an email gate may be written to,
    // otherwise any page id becomes a write path into its contact list.
    if (!page || !page.published || !page.requireEmail) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }

    // An email-gate signup is a capture moment — mirror it into the canonical
    // Contacts book (fire-safe, adds no failure mode to this public route).
    await upsertContactFromActivity(
      { teamId: page.teamId, userId: page.userId },
      { email, name }
    );

    // Create-or-find the contact. A row created here is someone the seller
    // never added — a newly discovered stakeholder (source GATE). Newness is
    // decided by the insert itself (skipDuplicates on the pageId+email
    // unique), so a double-submitted form can't record two discoveries or
    // lose the race with a P2002.
    const created = await prisma.pageContact.createMany({
      data: [{ pageId, email, name, source: "GATE", refToken: nanoid(12) }],
      skipDuplicates: true,
    });
    const isNew = created.count === 1;
    const contact =
      !isNew && name
        ? await prisma.pageContact.update({ where: { pageId_email: { pageId, email } }, data: { name } })
        : await prisma.pageContact.findUniqueOrThrow({ where: { pageId_email: { pageId, email } } });
    if (isNew) {
      // Gated pages are where buyers forward the link to colleagues; the
      // seller's own team opening it isn't a stakeholder.
      const internal = await isInternalViewer(page);
      if (!internal) {
        await prisma.buyerSignal.create({
          data: { pageId, type: "NEW_STAKEHOLDER", contactId: contact.id },
        });
        queueBuyerAlert(pageId, {
          kind: "new_stakeholder",
          pageTitle: page.title,
          who: name || email,
          email,
          analyticsUrl: `${req.nextUrl.origin}/analytics/${pageId}`,
        });
      }
    }

    // The buyer just identified themselves in this browser: attach the
    // anonymous visitor record their earlier visits created (only if it has no
    // identity yet — an explicit gate entry never overrides another contact).
    if (isPlausibleVisitorId(body.visitorId)) {
      await prisma.buyerVisitor.updateMany({
        where: {
          visitorHash: hashVisitorId(body.visitorId, pageId),
          pageId,
          contactId: null,
        },
        data: { contactId: contact.id },
      });
    }

    // Set the ref cookie so future visits bypass the gate
    const cookieStore = await cookies();
    cookieStore.set(`db_ref_${pageId}`, contact.refToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/p/",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60, // 30 days
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[gate POST]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
});
