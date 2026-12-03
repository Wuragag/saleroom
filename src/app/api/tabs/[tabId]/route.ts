import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { checkPageAccess } from "@/lib/team-auth";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { parseTabContent, parseTabName } from "@/lib/tab-input";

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

  const body = await safeJson<{ name?: unknown; content?: unknown }>(request);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updateData: { name?: string; content?: string } = {};
  if (body.name !== undefined) {
    const name = parseTabName(body.name);
    if (!name.ok) return NextResponse.json({ error: name.error }, { status: 400 });
    updateData.name = name.value;
  }
  if (body.content !== undefined) {
    const content = parseTabContent(body.content);
    if (!content.ok) return NextResponse.json({ error: content.error }, { status: 400 });
    updateData.content = content.value;
  }

  const tab = await prisma.tab.update({
    where: { id: tabId },
    data: updateData,
  });

  // Bust ISR cache so buyers see the latest content immediately
  if (existingTab.page.slug) {
    revalidatePath(`/p/${existingTab.page.slug}`);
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

  return new NextResponse(null, { status: 204 });
});
