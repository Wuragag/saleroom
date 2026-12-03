import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import {
  PAGE_AUTH_TTL_MS,
  pageAuthCookieName,
  pageAuthSecret,
  signPageAuthToken,
} from "@/lib/page-gate";
import { withErrorHandler } from "@/lib/api-error";

// Strict rate limit for password attempts: 5 per minute per IP
const limiter = rateLimit({ limit: 5, window: "60s", prefix: "page-password" });

export const POST = withErrorHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  // Rate limit check
  const ip = getClientIp(request);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return new NextResponse("Too many attempts. Please try again later.", {
      status: 429,
    });
  }

  // Basic Origin / Referer CSRF check for native form POSTs
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const requestUrl = new URL(request.url);
  const expectedOrigin = requestUrl.origin;

  if (origin && origin !== expectedOrigin) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  if (!origin && referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (refOrigin !== expectedOrigin) {
        return new NextResponse("Forbidden", { status: 403 });
      }
    } catch {
      // Malformed referer — block
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }
  const rawPassword = formData.get("password");
  const submittedPassword = typeof rawPassword === "string" ? rawPassword : null;

  // Always look up the page first so we use the trusted slug from the database,
  // never the user-supplied value (prevents open redirect via crafted slug).
  const page = await prisma.page.findUnique({
    where: { id },
    select: { id: true, slug: true, password: true },
  });

  if (!page || !page.password) {
    return new NextResponse("Page not found", { status: 404 });
  }

  if (!submittedPassword) {
    return NextResponse.redirect(
      new URL(`/p/${page.slug}/password?error=1`, request.url),
      { status: 303 }
    );
  }

  const passwordMatch = await bcrypt.compare(submittedPassword, page.password);
  if (!passwordMatch) {
    return NextResponse.redirect(
      new URL(`/p/${page.slug}/password?error=1`, request.url),
      { status: 303 }
    );
  }

  // Correct password — an expiring HMAC (server-side expiry, not just the
  // cookie's maxAge) keyed by the server secret, so a DB leak alone can't
  // forge one and a copied cookie stops working after the TTL.
  const token = signPageAuthToken(page.id, page.password, pageAuthSecret());

  const response = NextResponse.redirect(
    new URL(`/p/${page.slug}`, request.url),
    { status: 303 }
  );
  response.cookies.set(pageAuthCookieName(page.id), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: PAGE_AUTH_TTL_MS / 1000,
    path: "/",
    sameSite: "lax",
  });

  return response;
});
