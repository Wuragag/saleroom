import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/api-error";
import { passesBuyerGates } from "@/lib/page-gate";

/**
 * GET /p/[slug]/map — the Mutual Action Plan of a published page (public,
 * buyer-facing).
 *
 * Lives under /p/ rather than /api/ on purpose: the email-gate ref cookie is
 * scoped to `path=/p/`, so only routes under /p/ receive it. A MAP endpoint
 * that can't see the gate cookies can't enforce the gates — which is exactly
 * how the old /api/map/[slug] leaked gated plans.
 */
export const GET = withErrorHandler(async (
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) => {
  const { slug } = await params;

  const page = await prisma.page.findFirst({
    where: { slug, published: true },
    select: { id: true, password: true, requireEmail: true },
  });
  // Same 404 for "no such page" and "gate not passed": don't confirm that a
  // gated page exists to someone who hasn't passed its gate.
  if (!page || !(await passesBuyerGates(page, await cookies()))) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const map = await prisma.mutualActionPlan.findUnique({
    where: { pageId: page.id },
    include: { items: { orderBy: { order: "asc" } } },
  });

  return NextResponse.json({ map: map ?? null });
});
