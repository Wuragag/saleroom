import { NextResponse, after } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { checkPageAccess } from "@/lib/team-auth";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { rescorePage } from "@/lib/buyer-engagement";

export const PUT = withErrorHandler(async (
  request: Request,
  { params }: { params: Promise<{ tabId: string }> }
) => {
  const { tabId } = await params;

  const existingTab = await prisma.tab.findUnique({
    where: { id: tabId },
    include: { page: true },
  });
  if (!existingTab) {
    return NextResponse.json({ error: "Tab not found" }, { status: 404 });
  }

  // Use team-based auth via the parent page
  const access = await checkPageAccess(existingTab.page.id, "edit");
  if (!access.authorized) {
    const status = !access.session ? 401 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  const body = await safeJson<{ name?: unknown; content?: unknown; isPricing?: unknown }>(request);
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const updateData: { name?: string; content?: string; isPricing?: boolean | null } = {};
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return NextResponse.json({ error: "name must be a non-empty string" }, { status: 400 });
    }
    updateData.name = body.name.trim().slice(0, 120);
  }
  if (body.content !== undefined) {
    if (typeof body.content !== "string") {
      return NextResponse.json({ error: "content must be a string" }, { status: 400 });
    }
    updateData.content = body.content;
  }
  // true/false = seller's explicit pricing-tab choice; null = back to the
  // name heuristic (engagement-score.ts tabIsPricing).
  if (body.isPricing !== undefined) {
    if (body.isPricing !== null && typeof body.isPricing !== "boolean") {
      return NextResponse.json({ error: "isPricing must be a boolean or null" }, { status: 400 });
    }
    updateData.isPricing = body.isPricing;
  }

  const tab = await prisma.tab.update({
    where: { id: tabId },
    data: updateData,
  });

  // Bust ISR cache so buyers see the latest content immediately
  if (existingTab.page.slug) {
    revalidatePath(`/p/${existingTab.page.slug}`);
  }

  // Which tab is "pricing" changed (explicit flag, or a rename the name
  // heuristic sees): relabel the page's existing buyers, not only new ones.
  const pricingChanged =
    (updateData.isPricing !== undefined && updateData.isPricing !== existingTab.isPricing) ||
    (updateData.name !== undefined && updateData.name !== existingTab.name && tab.isPricing === null);
  if (pricingChanged) {
    const pageId = existingTab.pageId;
    after(async () => {
      try {
        await rescorePage(pageId);
      } catch (err) {
        console.error("[tabs rescore]", err);
      }
    });
  }

  return NextResponse.json(tab);
});

export const DELETE = withErrorHandler(async (
  request: Request,
  { params }: { params: Promise<{ tabId: string }> }
) => {
  const { tabId } = await params;

  // Find the tab to get its pageId
  const tab = await prisma.tab.findUnique({
    where: { id: tabId },
    include: { page: true },
  });

  if (!tab) {
    return NextResponse.json({ error: "Tab not found" }, { status: 404 });
  }

  // Use team-based auth via the parent page
  const access = await checkPageAccess(tab.page.id, "edit");
  if (!access.authorized) {
    const status = !access.session ? 401 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  // Atomic count-check + delete inside a transaction to prevent
  // concurrent requests from deleting the last tab (TOCTOU race).
  try {
    await prisma.$transaction(async (tx) => {
      const tabCount = await tx.tab.count({
        where: { pageId: tab.pageId },
      });

      if (tabCount <= 1) {
        throw new Error("LAST_TAB");
      }

      await tx.tab.delete({
        where: { id: tabId },
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "LAST_TAB") {
      return NextResponse.json(
        { error: "Cannot delete the last tab" },
        { status: 400 }
      );
    }
    throw err; // re-throw unexpected errors
  }

  // An explicit pricing choice dies with the tab (its views fall back to the
  // name heuristic) — relabel existing buyers accordingly.
  if (tab.isPricing !== null) {
    const pageId = tab.pageId;
    after(async () => {
      try {
        await rescorePage(pageId);
      } catch (err) {
        console.error("[tabs rescore]", err);
      }
    });
  }

  return new NextResponse(null, { status: 204 });
});
