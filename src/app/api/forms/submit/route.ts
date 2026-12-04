import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import {
  collectSyncedBlockIds,
  findFormBlockSchema,
  missingRequiredFields,
} from "@/lib/form-submission-validation";

const limiter = rateLimit({ limit: 5, window: "60s", prefix: "forms-submit" });

const MAX_FORM_ID_LENGTH = 64;

/** Max total size of the serialised form data (bytes). */
const MAX_DATA_SIZE = 16_384; // 16 KB

export const POST = withErrorHandler(async (req: Request) => {
  // Rate limit: 5 form submissions per minute per IP
  const ip = getClientIp(req);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await safeJson<{ pageId?: unknown; formId?: unknown; data?: unknown }>(req);
  const pageId = body?.pageId;
  const formId = body?.formId;
  const data = body?.data;

  if (
    typeof pageId !== "string" ||
    !pageId ||
    typeof formId !== "string" ||
    !formId ||
    formId.length > MAX_FORM_ID_LENGTH ||
    typeof data !== "object" ||
    data === null ||
    Array.isArray(data)
  ) {
    return NextResponse.json(
      { error: "pageId, formId, and data are required" },
      { status: 400 }
    );
  }

  // Only a published page accepts submissions — an unpublished draft (or an
  // arbitrary page id) must not be a write path into a seller's inbox.
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: {
      id: true,
      published: true,
      teamId: true,
      content: true,
      tabs: { select: { content: true } },
    },
  });
  if (!page?.published) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  // The form must actually be on the page: in its own content, or inside a
  // team synced block it embeds (resolved at render time, so look there too).
  const pageDocs = [page.content, ...page.tabs.map((tab) => tab.content)];
  let formSchema = findFormBlockSchema(pageDocs, formId);
  const embeddedBlockIds = collectSyncedBlockIds(pageDocs);
  if (!formSchema && page.teamId && embeddedBlockIds.length > 0) {
    // Only blocks this page embeds — not every block the team owns.
    const synced = await prisma.syncedBlock.findMany({
      where: { id: { in: embeddedBlockIds }, teamId: page.teamId },
      select: { content: true },
    });
    formSchema = findFormBlockSchema(synced.map((b) => b.content), formId);
  }
  if (!formSchema) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  {
    const missingFields = missingRequiredFields(formSchema.fields, data as Record<string, unknown>);
    if (missingFields.length > 0) {
      return NextResponse.json(
        {
          error: "Missing required fields",
          fields: missingFields,
        },
        { status: 400 }
      );
    }
  }

  // Cap data size to prevent oversized payloads
  const serialised = JSON.stringify(data);
  if (serialised.length > MAX_DATA_SIZE) {
    return NextResponse.json(
      { error: "Form data too large" },
      { status: 413 }
    );
  }

  const submission = await prisma.formSubmission.create({
    data: {
      pageId,
      formId,
      data: serialised,
    },
  });

  // Also track as a PageEvent for analytics
  await prisma.pageEvent.create({
    data: {
      pageId,
      type: "form_submission",
      meta: JSON.stringify({ formId }),
    },
  });

  return NextResponse.json({ ok: true, id: submission.id });
});
