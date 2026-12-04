import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getUserTeamId } from "@/lib/team-auth";
import { withErrorHandler, safeJson } from "@/lib/api-error";

// ---------------------------------------------------------------------------
// GET /api/templates
// Returns all templates ordered by usageCount desc.
// Optionally filter by ?category=post-call
// ---------------------------------------------------------------------------
export const GET = withErrorHandler(async (request: Request) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");

  // Only return global/default templates plus templates owned by the caller's
  // team. User-saved templates must never leak across tenants.
  const teamId = await getUserTeamId(session.user.id);
  const scope = teamId
    ? { OR: [{ isDefault: true }, { teamId }] }
    : { isDefault: true };

  const templates = await prisma.template.findMany({
    where: category ? { AND: [{ category }, scope] } : scope,
    orderBy: { usageCount: "desc" },
  });

  return NextResponse.json(templates);
});

// ---------------------------------------------------------------------------
// POST /api/templates
// Body: { name, description, category, pageId }
// Fetches page + tabs, creates a Template record, returns { id }
// ---------------------------------------------------------------------------
export const POST = withErrorHandler(async (request: Request) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await safeJson<Record<string, unknown>>(request)) ?? {};
  const str = (v: unknown, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : "";
  const name = str(body.name, 120);
  const description = str(body.description, 500);
  const category = str(body.category, 60);
  const pageId = str(body.pageId, 64);

  if (!name || !category || !pageId) {
    return NextResponse.json(
      { error: "name, category, and pageId are required" },
      { status: 400 }
    );
  }

  // A saved template is owned by the creator's team so it stays private to it.
  const teamId = await getUserTeamId(session.user.id);
  if (!teamId) {
    return NextResponse.json(
      { error: "You need a team to save templates." },
      { status: 400 }
    );
  }

  // The page must be the caller's own AND belong to the team the template is
  // saved into (or be a legacy teamless page) — otherwise a rep could copy a
  // page from a team they've left into their new team's template library.
  const page = await prisma.page.findFirst({
    where: {
      id: pageId,
      userId: session.user.id,
      OR: [{ teamId }, { teamId: null }],
    },
    include: { tabs: { orderBy: { order: "asc" } } },
  });

  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  // Build tabs array — each tab maps to { label, content }
  const tabs = page.tabs.map((tab) => ({
    label: tab.name,
    content: JSON.parse(tab.content),
    // Keep the seller's explicit pricing-tab choice (omitted = infer)
    ...(typeof tab.isPricing === "boolean" ? { isPricing: tab.isPricing } : {}),
  }));

  const template = await prisma.template.create({
    data: {
      name,
      description: description || "",
      category,
      icon: "📄",
      tabs: JSON.stringify(tabs),
      isDefault: false,
      usageCount: 0,
      teamId,
    },
  });

  return NextResponse.json({ id: template.id }, { status: 201 });
});
