import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { put, del } from "@vercel/blob";
import { rateLimit } from "@/lib/rate-limit";
import { withErrorHandler } from "@/lib/api-error";
import { IMAGE_EXTENSION, sniffImageType } from "@/lib/image-sniff";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 2 * 1024 * 1024; // 2MB

const avatarLimiter = rateLimit({ limit: 20, window: "60s", prefix: "avatar" });

export const POST = withErrorHandler(async (request: Request) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { success } = await avatarLimiter.limit(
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
        { error: "File size must be under 2 MB" },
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
    const filename = `avatars/${session.user.id}-${Date.now()}.${ext}`;

    // Upload to Vercel Blob
    const blob = await put(filename, buffer, {
      access: "public",
      contentType: sniffed,
    });

    // Best-effort cleanup of old avatar blob
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { avatarUrl: true },
    });
    if (user?.avatarUrl && user.avatarUrl.startsWith("https://")) {
      del(user.avatarUrl).catch(() => {});
    }

    await prisma.user.update({
      where: { id: session.user.id },
      data: { avatarUrl: blob.url },
    });

    return NextResponse.json({ url: blob.url });
  } catch (err) {
    console.error("Avatar upload error:", err);
    // Internal error details stay in the server log.
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 }
    );
  }
});
