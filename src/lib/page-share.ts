/**
 * Sharing a page with named recipients: per-contact tracking links (`?ref=`)
 * so engagement is attributed to a person, optional share email, and a
 * mirror into the canonical Contacts book. Shared by
 * POST /api/pages/[id]/contacts and the MCP `share_page` tool.
 */
import { nanoid } from "nanoid";
import { prisma } from "@/lib/prisma";
import { sendSharePageEmail } from "@/lib/email";
import { upsertContactFromActivity } from "@/lib/contacts";
import { rateLimit } from "@/lib/rate-limit";

export const MAX_SHARE_CONTACTS = 50;

/**
 * Share emails one user may send per day, across the app and MCP. Bounds the
 * damage of a hijacked session, leaked API key or prompt-injected assistant
 * using Dealbeam as a mail cannon, and protects the sending domain's
 * reputation.
 */
export const SHARE_EMAILS_PER_DAY = 200;
const shareEmailLimiter = rateLimit({
  limit: SHARE_EMAILS_PER_DAY,
  window: "1d",
  prefix: "share-email",
});

export class ShareEmailLimitError extends Error {
  constructor(public remaining: number) {
    super(
      `Daily share-email limit reached (${SHARE_EMAILS_PER_DAY} per day; ${remaining} left). ` +
        "Create the links without emailing, or try again tomorrow."
    );
    this.name = "ShareEmailLimitError";
  }
}

export interface ShareContactInput {
  email: string;
  name?: string | null;
  company?: string | null;
}

export interface SharedContact {
  id: string;
  email: string;
  name: string | null;
  refToken: string;
  /** Absolute tracking link for this recipient. */
  link: string;
  /** Whether a share email went out (false without sendEmail, or once the daily cap ran out). */
  emailed: boolean;
}

export interface SharePageOptions {
  page: {
    id: string;
    title: string;
    slug: string;
    teamId: string | null;
    userId: string;
  };
  contacts: ShareContactInput[];
  /** Send the share email via Resend (failures are logged, never thrown). */
  sendEmail: boolean;
  /** Shown in the email as the sender. */
  senderName: string;
  /** The user sharing: the daily email cap is counted against them. */
  senderUserId: string;
  /** Origin used to build the links (derive from the request, not env). */
  appUrl: string;
}

export function trackingLink(appUrl: string, slug: string, refToken: string): string {
  return `${appUrl.replace(/\/$/, "")}/p/${slug}?ref=${refToken}`;
}

export async function sharePageWithContacts(
  opts: SharePageOptions
): Promise<SharedContact[]> {
  const { page } = opts;
  const created: SharedContact[] = [];
  const inputs = opts.contacts.slice(0, MAX_SHARE_CONTACTS);

  // Check the whole batch up front so a share never half-sends.
  const emailKey = `user:${opts.senderUserId}`;
  if (opts.sendEmail) {
    const { remaining } = await shareEmailLimiter.check(emailKey);
    if (remaining < inputs.length) throw new ShareEmailLimitError(remaining);
  }

  // Sharing a room with someone is a capture moment — mirror each recipient
  // into the canonical Contacts book (fire-safe, never blocks the share).
  const crmScope = { teamId: page.teamId, userId: page.userId };
  let capReached = false;

  for (const input of inputs) {
    const email = input.email?.trim().toLowerCase();
    if (!email) continue;

    // companyName (not a pre-resolved id) so the company lookup also runs
    // inside the fire-safe wrapper and can't 500 the share mid-loop.
    await upsertContactFromActivity(crmScope, {
      email,
      name: typeof input.name === "string" ? input.name : null,
      companyName: typeof input.company === "string" ? input.company : null,
    });

    let contact = await prisma.pageContact.upsert({
      where: { pageId_email: { pageId: page.id, email } },
      update: {
        ...(input.name ? { name: input.name.trim() } : {}),
        ...(input.company ? { company: input.company.trim() } : {}),
      },
      create: {
        pageId: page.id,
        email,
        name: input.name?.trim() ?? null,
        company: input.company?.trim() ?? null,
        refToken: nanoid(12),
      },
    });

    // A contact someone created by typing this address at the email gate:
    // the seller is now vouching for the address, so issue a token only the
    // real recipient (via this email) will see.
    if (contact.selfRegistered) {
      contact = await prisma.pageContact.update({
        where: { id: contact.id },
        data: { refToken: nanoid(12), selfRegistered: false },
      });
    }

    const link = trackingLink(opts.appUrl, page.slug, contact.refToken);
    created.push({
      id: contact.id,
      email: contact.email,
      name: contact.name,
      refToken: contact.refToken,
      link,
      emailed: false,
    });

    // The up-front check is a read; this consume is the atomic part, so
    // parallel shares can't overrun the cap — once it's spent, no more mail.
    if (opts.sendEmail && !capReached && !(await shareEmailLimiter.limit(emailKey)).success) {
      capReached = true;
      console.warn(`[share] daily email cap reached for ${emailKey}; remaining emails not sent`);
    }
    if (opts.sendEmail && !capReached) {
      try {
        await sendSharePageEmail(
          email,
          link,
          page.title,
          opts.senderName,
          contact.name ?? undefined
        );
        created[created.length - 1].emailed = true;
      } catch (err) {
        console.error(`[share] Failed to send email to ${email}:`, err);
      }
    }
  }

  // Record the share on the page's activity timeline / share stats.
  // One event per share action (not per contact) — this is a seller action,
  // so it's created here rather than exposed on the public event endpoint.
  if (created.length > 0) {
    await prisma.pageEvent.create({
      data: {
        pageId: page.id,
        type: "share",
        meta: JSON.stringify({ contacts: created.length }),
      },
    });
  }

  return created;
}
