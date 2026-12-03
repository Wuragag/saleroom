import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/api-error";

export const GET = withErrorHandler(async (
  _request: Request,
  { params }: { params: Promise<{ pageId: string }> }
) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { pageId } = await params;

  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: {
      id: true,
      title: true,
      importStatus: true,
      importError: true,
      userId: true,
    },
  });

  if (!page) {
    // Page was deleted (AI write failure cleans up the page)
    return NextResponse.json({
      id: pageId,
      status: "error",
      error: "Page generation failed. Please try again.",
    });
  }

  // Only the owner can check import status
  if (page.userId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({
    id: page.id,
    title: page.title,
    status: page.importStatus ?? "complete",
    error: page.importError,
  });
});
