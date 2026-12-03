import { NextResponse } from "next/server";
import { headers } from "next/headers";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { getPlanFromPriceId } from "@/lib/stripe";
import { invoiceSubscriptionId, subscriptionPeriod } from "@/lib/stripe-fields";
import type { BillingPlan, SubscriptionStatus } from "@/generated/prisma";
import { recordAudit } from "@/lib/audit-log";

function getWebhookStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, { typescript: true });
}

const STRIPE_STATUS_MAP: Record<string, SubscriptionStatus> = {
  active: "ACTIVE",
  past_due: "PAST_DUE",
  canceled: "CANCELED",
  trialing: "TRIALING",
  incomplete: "INCOMPLETE",
  unpaid: "UNPAID",
};

export async function POST(request: Request) {
  const body = await request.text();
  const sig = (await headers()).get("stripe-signature");

  if (!sig || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Missing signature or webhook secret" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getWebhookStripe().webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("Stripe webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case "customer.subscription.updated":
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      case "invoice.payment_failed":
        await handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;
      case "invoice.paid":
        await handleInvoicePaid(event.data.object as Stripe.Invoice);
        break;
    }
  } catch (err) {
    console.error(`Stripe webhook error processing ${event.type}:`, err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const teamId = session.metadata?.teamId;
  if (!teamId || session.mode !== "subscription") return;

  const subscriptionId = session.subscription as string;
  const sub = await getWebhookStripe().subscriptions.retrieve(subscriptionId);
  const priceId = sub.items.data[0]?.price.id;
  const resolvedPlan = priceId ? getPlanFromPriceId(priceId) : null;
  if (!resolvedPlan) {
    console.error(`Unknown price ID ${priceId} from subscription ${subscriptionId} — cannot resolve plan`);
    throw new Error(`Unknown price ID: ${priceId}`);
  }
  const plan: BillingPlan = resolvedPlan as BillingPlan;
  const period = subscriptionPeriod(sub);

  await prisma.subscription.update({
    where: { teamId },
    data: {
      stripeSubscriptionId: subscriptionId,
      stripePriceId: priceId ?? null,
      plan,
      // A checkout with a trial starts TRIALING, not ACTIVE.
      status: STRIPE_STATUS_MAP[sub.status] ?? "ACTIVE",
      // undefined (not the epoch) leaves the stored value when Stripe sent none.
      currentPeriodStart: period.start ?? undefined,
      currentPeriodEnd: period.end ?? undefined,
    },
  });
  await auditBilling(teamId, "checkout.session.completed", { plan, status: sub.status });
}

/** Billing state changes, attributed to the system (Stripe), per team. */
async function auditBilling(teamId: string | null | undefined, event: string, meta: Record<string, unknown>) {
  if (!teamId) return;
  await recordAudit({
    actorId: "",
    actorEmail: "stripe",
    teamId,
    action: "billing.subscription_changed",
    meta: { event, ...meta },
  });
}

async function handleSubscriptionUpdated(sub: Stripe.Subscription) {
  const subscription = await prisma.subscription.findUnique({
    where: { stripeSubscriptionId: sub.id },
  });
  if (!subscription) return;

  const priceId = sub.items.data[0]?.price.id;
  const resolvedPlan = priceId ? getPlanFromPriceId(priceId) : null;
  const plan = resolvedPlan ? (resolvedPlan as BillingPlan) : null;
  const period = subscriptionPeriod(sub);

  await prisma.subscription.update({
    where: { stripeSubscriptionId: sub.id },
    data: {
      stripePriceId: priceId ?? subscription.stripePriceId,
      plan: plan ?? subscription.plan,
      status: STRIPE_STATUS_MAP[sub.status] ?? "INCOMPLETE",
      // undefined (not the epoch) leaves the stored value when Stripe sent none.
      currentPeriodStart: period.start ?? undefined,
      currentPeriodEnd: period.end ?? undefined,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
    },
  });
  if (
    (plan ?? subscription.plan) !== subscription.plan ||
    (STRIPE_STATUS_MAP[sub.status] ?? "INCOMPLETE") !== subscription.status ||
    sub.cancel_at_period_end !== subscription.cancelAtPeriodEnd
  ) {
    await auditBilling(subscription.teamId, "customer.subscription.updated", {
      plan: plan ?? subscription.plan,
      status: sub.status,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
    });
  }
}

async function handleSubscriptionDeleted(sub: Stripe.Subscription) {
  const existing = await prisma.subscription.findUnique({
    where: { stripeSubscriptionId: sub.id },
    select: { teamId: true },
  });
  await auditBilling(existing?.teamId, "customer.subscription.deleted", { plan: "FREE" });
  // Downgrade to FREE when subscription is fully canceled
  await prisma.subscription.updateMany({
    where: { stripeSubscriptionId: sub.id },
    data: {
      plan: "FREE",
      status: "CANCELED",
      stripeSubscriptionId: null,
      stripePriceId: null,
      cancelAtPeriodEnd: false,
    },
  });
}

async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const subId = invoiceSubscriptionId(invoice);
  if (!subId) return;
  await prisma.subscription.updateMany({
    where: { stripeSubscriptionId: subId },
    data: { status: "PAST_DUE" },
  });
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  const subId = invoiceSubscriptionId(invoice);
  if (!subId) return;
  // Only reactivate if the subscription is not already canceled
  await prisma.subscription.updateMany({
    where: { stripeSubscriptionId: subId, status: { not: "CANCELED" } },
    data: { status: "ACTIVE" },
  });
}
