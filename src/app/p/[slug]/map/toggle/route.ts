import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { passesBuyerGates } from "@/lib/page-gate";

const limiter = rateLimit({ limit: 30, window: "60s", prefix: "map-toggle" });

/**
 * POST /p/[slug]/map/toggle — buyer toggles a MAP item (public, rate-limited,
 * gated like the page itself; see ../route.ts for why this lives under /p/).
 */
export const POST = withErrorHandler(async (
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) => {
  const { success } = await limiter.limit(getClientIp(req));
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { slug } = await params;
  const body = await safeJson<{ itemId?: unknown; completed?: unknown }>(req);
  const itemId = body?.itemId;
  const completed = body?.completed;
  if (typeof itemId !== "string" || !itemId || typeof completed !== "boolean") {
    return NextResponse.json(
      { error: "itemId (string) and completed (boolean) are required" },
      { status: 400 }
    );
  }

  const page = await prisma.page.findFirst({
    where: { slug, published: true },
    select: { id: true, password: true, requireEmail: true },
  });
  if (!page || !(await passesBuyerGates(page, await cookies()))) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  // Only buyer-owned items of THIS page's plan can be toggled; the scoped
  // updateMany makes the ownership check and the write one statement.
  const updated = await prisma.mapItem.updateMany({
    where: { id: itemId, ownerType: "buyer", map: { pageId: page.id } },
    data: { completed },
  });
  if (updated.count === 0) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  const item = await prisma.mapItem.findUnique({ where: { id: itemId } });
  return NextResponse.json({ item });
});
