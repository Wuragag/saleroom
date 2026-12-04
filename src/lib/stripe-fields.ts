/**
 * Read Stripe fields that moved between API versions.
 *
 * Since API 2025-03-31 ("basil"), which stripe-node v18+ pins by default:
 *  - Subscription.current_period_start/end moved onto each subscription item.
 *  - Invoice.subscription moved to invoice.parent.subscription_details.subscription.
 *
 * Webhook payloads use the endpoint's API version, so either shape can arrive.
 * Reading only the old fields stored 1970-01-01 period dates and made the
 * invoice.paid / invoice.payment_failed handlers silently skip every event.
 */

type MaybeId = string | { id: string } | null | undefined;

function idOf(value: MaybeId): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id ?? null;
}

function toDate(seconds: unknown): Date | null {
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
    ? new Date(seconds * 1000)
    : null;
}

interface SubscriptionLike {
  current_period_start?: number;
  current_period_end?: number;
  items?: { data?: Array<{ current_period_start?: number; current_period_end?: number }> };
}

/**
 * The subscription's current billing period. Items can have different
 * periods (mixed intervals); the subscription spans the earliest start to
 * the latest end. Null when Stripe sent neither shape.
 */
export function subscriptionPeriod(sub: SubscriptionLike): { start: Date | null; end: Date | null } {
  const legacyStart = toDate(sub.current_period_start);
  const legacyEnd = toDate(sub.current_period_end);
  if (legacyStart && legacyEnd) return { start: legacyStart, end: legacyEnd };

  const items = sub.items?.data ?? [];
  const starts = items.map((i) => i.current_period_start).filter((n): n is number => typeof n === "number" && n > 0);
  const ends = items.map((i) => i.current_period_end).filter((n): n is number => typeof n === "number" && n > 0);
  return {
    start: legacyStart ?? (starts.length ? toDate(Math.min(...starts)) : null),
    end: legacyEnd ?? (ends.length ? toDate(Math.max(...ends)) : null),
  };
}

interface InvoiceLike {
  subscription?: MaybeId;
  parent?: { subscription_details?: { subscription?: MaybeId } | null } | null;
}

/** The subscription an invoice belongs to, in either API shape. */
export function invoiceSubscriptionId(invoice: InvoiceLike): string | null {
  return idOf(invoice.parent?.subscription_details?.subscription) ?? idOf(invoice.subscription);
}
