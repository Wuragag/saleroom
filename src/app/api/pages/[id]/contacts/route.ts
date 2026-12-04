import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPageAccess } from "@/lib/team-auth";
import { strongestIntent } from "@/lib/engagement-score";
import { sharePageWithContacts, MAX_SHARE_CONTACTS, ShareEmailLimitError } from "@/lib/page-share";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { rateLimit } from "@/lib/rate-limit";

const shareLimiter = rateLimit({ limit: 30, window: "60s", prefix: "page-share" });

/**
 * GET /api/pages/[id]/contacts
 * List contacts for a page with engagement summary.
 */
export const GET = withErrorHandler(async (
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const access = await checkPageAccess(id, "view");
  if (!access.authorized) {
    const status = !access.session ? 401 : access.reason === "Page not found" ? 404 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  const contacts = await prisma.pageContact.findMany({
    where: { pageId: id },
    include: {
      visitors: {
        select: {
          engagementScore: true,
          totalSessions: true,
          lastSeenAt: true,
          ctaClicked: true,
          pricingTabViewed: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const now = new Date();
  const rows = contacts.map((c) => {
    // A contact can map to several visitors on one page (new device, a
    // forwarded link opened by a colleague) — fold them.
    const vs = c.visitors;
    const v = vs.length
      ? {
          engagementScore: Math.max(...vs.map((x) => x.engagementScore)),
          totalSessions: vs.reduce((n, x) => n + x.totalSessions, 0),
          lastSeenAt: new Date(Math.max(...vs.map((x) => x.lastSeenAt.getTime()))),
        }
      : null;

    return {
      id: c.id,
      email: c.email,
      name: c.name,
      company: c.company,
      refToken: c.refToken,
      createdAt: c.createdAt.toISOString(),
      engagementScore: v?.engagementScore ?? 0,
      totalSessions: v?.totalSessions ?? 0,
      lastSeenAt: v?.lastSeenAt?.toISOString() ?? null,
      intent: strongestIntent(vs, now),
    };
  });

  return NextResponse.json({ contacts: rows });
});

/**
 * POST /api/pages/[id]/contacts
 * Create one or more contacts and optionally send share emails.
 * Body: { contacts: Array<{ email, name?, company? }>, sendEmail?: boolean }
 */
export const POST = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const access = await checkPageAccess(id, "edit");
  if (!access.authorized) {
    const status = !access.session ? 401 : access.reason === "Page not found" ? 404 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  const { success } = await shareLimiter.limit(`user:${access.session?.user?.id}`);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await safeJson<{
    contacts?: Array<{ email?: unknown; name?: unknown; company?: unknown }>;
    sendEmail?: unknown;
  }>(req);
  const contactInputs = body?.contacts;
  const sendEmail = body?.sendEmail === true;

  if (!Array.isArray(contactInputs) || contactInputs.length === 0) {
    return NextResponse.json({ error: "contacts array is required" }, { status: 400 });
  }

  if (contactInputs.length > MAX_SHARE_CONTACTS) {
    return NextResponse.json(
      { error: `Maximum ${MAX_SHARE_CONTACTS} contacts per request` },
      { status: 400 }
    );
  }

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const str = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
  const cleaned: Array<{ email: string; name?: string; company?: string }> = [];
  for (const c of contactInputs) {
    const email = typeof c?.email === "string" ? c.email.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "Each contact needs a valid email" }, { status: 400 });
    }
    cleaned.push({ email, name: str(c.name, 120), company: str(c.company, 120) });
  }

  const page = await prisma.page.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true, teamId: true, userId: true },
  });

  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  // Derive origin from the actual incoming request rather than a possibly
  // unset/misconfigured NEXTAUTH_URL — that fallback previously meant share
  // links sent to real prospects could contain http://localhost:3000.
  try {
    const created = await sharePageWithContacts({
      page,
      contacts: cleaned,
      sendEmail,
      senderName: access.session?.user?.name ?? "Someone",
      senderUserId: access.session!.user!.id!,
      appUrl: req.nextUrl.origin,
    });
    return NextResponse.json({ contacts: created });
  } catch (err) {
    if (err instanceof ShareEmailLimitError) {
      return NextResponse.json({ error: err.message, code: "SHARE_EMAIL_LIMIT" }, { status: 429 });
    }
    throw err;
  }
});
