import { NextResponse, after } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { getStripe } from "@/lib/stripe";
import { issueEmailVerification } from "@/lib/email-verification";
import { withErrorHandler } from "@/lib/api-error";
import { checkPassword, passwordProblemMessage } from "@/lib/password-policy";

const limiter = rateLimit({ limit: 3, window: "60s", prefix: "signup" });

/** Try to get Stripe — returns null if STRIPE_SECRET_KEY is not configured */
function tryGetStripe() {
  try {
    if (!process.env.STRIPE_SECRET_KEY) return null;
    return getStripe();
  } catch {
    return null;
  }
}

export const POST = withErrorHandler(async (request: Request) => {
  // Rate limit: 3 signups per minute per IP
  const ip = getClientIp(request);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  try {
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const email = str(body.email);
    const password = str(body.password);
    const company = str(body.company).trim().slice(0, 120);

    // Trim name to prevent whitespace-only values
    const name = str(body.name).trim().slice(0, 120);

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are required" },
        { status: 400 }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 }
      );
    }

    // Normalize email to lowercase to prevent case-sensitive duplicates
    const normalizedEmail = email.toLowerCase().trim();

    const problem = checkPassword(password, normalizedEmail);
    if (problem) {
      return NextResponse.json({ error: passwordProblemMessage(problem) }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const hashed = await bcrypt.hash(password, 12);

    // Try to create Stripe customer — non-blocking if Stripe is not configured
    const stripe = tryGetStripe();
    let stripeCustomerId: string | null = null;
    if (stripe) {
      try {
        const stripeCustomer = await stripe.customers.create({
          email: normalizedEmail,
          name,
          metadata: { source: "signup" },
        });
        stripeCustomerId = stripeCustomer.id;
      } catch (stripeErr) {
        console.warn("Stripe customer creation failed (non-fatal):", stripeErr);
      }
    }

    // Create user + team + membership + subscription in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email: normalizedEmail, password: hashed, company: company || "" },
        select: { id: true, email: true, name: true, company: true },
      });

      const teamName = user.company || `${user.name}'s Team`;
      const team = await tx.team.create({
        data: { name: teamName },
      });

      await tx.teamMember.create({
        data: {
          userId: user.id,
          teamId: team.id,
          role: "OWNER",
        },
      });

      // Create FREE subscription (with Stripe customer if available, otherwise placeholder)
      await tx.subscription.create({
        data: {
          teamId: team.id,
          stripeCustomerId: stripeCustomerId ?? `pending_${team.id}`,
          plan: "FREE",
          status: "ACTIVE",
        },
      });

      // Update Stripe customer with real IDs (if Stripe was configured)
      if (stripe && stripeCustomerId) {
        await stripe.customers.update(stripeCustomerId, {
          metadata: { teamId: team.id, userId: user.id },
        });
      }

      return { id: user.id, email: user.email, name: user.name };
    });

    // Ask the new user to confirm their address (needed to accept invites).
    // Sent after the response; a mail failure doesn't fail the signup.
    after(async () => {
      try {
        await issueEmailVerification(result.id, result.email, "signup");
      } catch (err) {
        console.error("[signup] verification email failed", err);
      }
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
});
