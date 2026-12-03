import { auth } from "@/auth";
import { NextResponse } from "next/server";

/**
 * Redirect to a path on this site, built from a host the client can't pick.
 *
 * Next.js middleware needs an absolute Location. `req.nextUrl` inside
 * `auth()` is normalized against AUTH_URL/NEXTAUTH_URL (spoofing Host
 * doesn't move it), which is wrong for Vercel preview hosts; there Vercel's
 * edge overwrites `x-forwarded-host` with the host actually requested, so a
 * client can't forge it. Anywhere else (self-hosting, `next start` behind
 * some other proxy) that header is whatever the client sent: trusting it
 * let a request redirect to an attacker's host, and a shared cache that
 * doesn't key on the header would serve that redirect to everyone (cache
 * poisoning). So the header is only read on Vercel, and the redirect is
 * marked uncacheable either way.
 */
function redirectTo(
  req: Parameters<Parameters<typeof auth>[0]>[0],
  path: string,
  query?: URLSearchParams
): NextResponse {
  const onVercel = process.env.VERCEL === "1";
  const fwdHost = onVercel ? req.headers.get("x-forwarded-host") : null;
  const fwdProto = onVercel ? req.headers.get("x-forwarded-proto") : null;
  const origin = fwdHost
    ? `${fwdProto === "http" ? "http" : "https"}://${fwdHost}`
    : req.nextUrl.origin;
  const url = new URL(path, origin);
  if (query) url.search = query.toString();
  const res = NextResponse.redirect(url);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const { pathname } = req.nextUrl;

  // Ref-token redirect: handled here (not in the ISR-cached /p/[slug] page)
  // because a redirect() call from inside a page using `revalidate` can be
  // unreliable — Next.js's ISR caching for that route doesn't consistently
  // honor a searchParams-conditional redirect. Middleware runs before any
  // page-level caching, so it's the reliable place for this.
  if (pathname.startsWith("/p/") && req.nextUrl.searchParams.has("ref")) {
    const slug = pathname.slice("/p/".length);
    const params = new URLSearchParams({
      token: req.nextUrl.searchParams.get("ref")!,
      slug,
    });
    const name = req.nextUrl.searchParams.get("name");
    const company = req.nextUrl.searchParams.get("company");
    if (name) params.set("name", name);
    if (company) params.set("company", company);
    return redirectTo(req, "/api/ref", params);
  }

  // OAuth consent (/oauth/authorize): the query string carries the client's
  // request, so a sign-in round trip must preserve it — the generic branch
  // below only keeps the pathname.
  if (pathname.startsWith("/oauth/")) {
    if (!isLoggedIn) {
      return redirectTo(
        req,
        "/auth/signin",
        new URLSearchParams({ callbackUrl: pathname + req.nextUrl.search })
      );
    }
    return NextResponse.next();
  }

  // Always allow: marketing root, auth pages, public pages, crawler files,
  // discovery documents (robots/sitemap/llms/OG images, OAuth metadata under
  // .well-known), and all API routes (they self-protect).
  if (
    pathname === "/" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/llms.txt" ||
    pathname.startsWith("/.well-known/") ||
    pathname.startsWith("/opengraph-image") ||
    pathname.startsWith("/twitter-image") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/features") ||
    pathname.startsWith("/use-cases") ||
    pathname.startsWith("/examples") ||
    pathname.startsWith("/pricing") ||
    pathname.startsWith("/legal")
  ) {
    // Authenticated users hitting the marketing root get sent straight to the app
    if (pathname === "/" && isLoggedIn) {
      return redirectTo(req, "/dashboard");
    }
    return NextResponse.next();
  }

  // Allow onboarding pages only for authenticated users
  if (pathname.startsWith("/onboarding")) {
    if (!isLoggedIn) {
      return redirectTo(req, "/auth/signin", new URLSearchParams({ callbackUrl: pathname }));
    }
    return NextResponse.next();
  }

  // Redirect unauthenticated users to sign-in
  if (!isLoggedIn) {
    return redirectTo(req, "/auth/signin", new URLSearchParams({ callbackUrl: pathname }));
  }

  // NOTE: Onboarding check is handled in server components (not middleware)
  // to avoid stale-JWT redirect loops. See dashboard page.tsx.

  return NextResponse.next();
});

export const config = {
  matcher: [
    /*
     * Match all request paths except static files and Next.js internals.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
