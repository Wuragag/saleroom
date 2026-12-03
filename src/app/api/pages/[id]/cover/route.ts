import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { checkPageAccess } from "@/lib/team-auth";
import { put, del } from "@vercel/blob";
import { rateLimit } from "@/lib/rate-limit";
import { withErrorHandler } from "@/lib/api-error";
import { IMAGE_EXTENSION, sniffImageType } from "@/lib/image-sniff";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

const coverLimiter = rateLimit({ limit: 20, window: "60s", prefix: "cover" });

export const POST = withErrorHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { success } = await coverLimiter.limit(
    // Per user, not per user+IP: rotating IPs must not reset the budget.
    `user:${session.user.id}`
  );
  if (!success) {
    return NextResponse.json(
      { error: "Too many uploads. Please slow down." },
      { status: 429 }
    );
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("BLOB_READ_WRITE_TOKEN is not set");
    return NextResponse.json(
      { error: "Storage is not configured. Please contact support." },
      { status: 503 }
    );
  }

  const access = await checkPageAccess(id, "edit");
  if (!access.authorized) {
    const status = !access.session ? 401 : access.reason === "Page not found" ? 404 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, and WebP images are allowed" },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "File size must be under 5 MB" },
        { status: 400 }
      );
    }

    // Trust the bytes, not the declared type (see lib/image-sniff.ts).
    const buffer = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffImageType(buffer);
    if (!sniffed) {
      return NextResponse.json({ error: "File must be a JPEG, PNG or WebP image" }, { status: 400 });
    }
    const ext = IMAGE_EXTENSION[sniffed];
    const filename = `covers/${id}-${Date.now()}.${ext}`;

    // Upload to Vercel Blob
    const blob = await put(filename, buffer, {
      access: "public",
      contentType: sniffed,
    });

    // Best-effort cleanup of the old cover blob — only when this page owns it
    // (guards against shared URLs the way the logo route does)
    const page = await prisma.page.findUnique({
      where: { id },
      select: { coverImage: true },
    });
    if (page?.coverImage && page.coverImage.startsWith("https://")) {
      try {
        if (new URL(page.coverImage).pathname.startsWith(`/covers/${id}-`)) {
          del(page.coverImage).catch(() => {});
        }
      } catch {
        // unparsable URL — leave it alone
      }
    }

    return NextResponse.json({ url: blob.url });
  } catch (err) {
    console.error("Cover upload error:", err);
    // Internal error details stay in the server log.
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 }
    );
  }
});
