/**
 * Runtime validation for PUT /api/pages/[id] fields that aren't covered by
 * page-style-validation.ts.
 *
 * The handler used to copy `body.x` straight into the Prisma update, so a
 * non-string slug or a 50 MB `links` string reached the database, and any
 * editor could point `logoUrl` / `coverImage` at an arbitrary host — loaded
 * by every buyer's browser (tracking pixel / IP logging on a page that
 * carries the seller's brand) and by every teammate opening the editor.
 */

import { MAX_TAB_CONTENT_BYTES } from "./tab-input";

export const MAX_TITLE_LENGTH = 200;
export const MAX_LINKS = 20;
export const MAX_TAGS = 30;
export const MAX_TAG_LENGTH = 50;
export const MAX_PAGE_PASSWORD_LENGTH = 200;

/** Lowercase letters, digits and single hyphens; 3–80 chars. */
const SLUG_RE = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,79}$/;

const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

/** An https URL on our Vercel Blob store (where every upload route writes). */
export function isTrustedBlobUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 2048) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname.endsWith(BLOB_HOST_SUFFIX) && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Schemes a buyer-facing link button may use. */
export function isSafeLinkUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 2048) return false;
  try {
    const u = new URL(raw);
    return ["https:", "http:", "mailto:", "tel:"].includes(u.protocol);
  } catch {
    return false;
  }
}

function parseJsonArray(raw: unknown, maxBytes: number): unknown[] | null {
  if (typeof raw !== "string" || Buffer.byteLength(raw, "utf8") > maxBytes) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export interface PageUpdateCurrent {
  logoUrl: string;
  coverImage: string;
}

export type PageUpdateCheck = { ok: true } | { ok: false; field: string; error: string };

const fail = (field: string, error: string): PageUpdateCheck => ({ ok: false, field, error });

/**
 * Check every field the update route copies through. `current` lets an
 * unchanged legacy value (e.g. an old inline base64 logo) be re-sent by the
 * editor without tripping the image-host rule.
 */
export function validatePageUpdate(
  body: Record<string, unknown>,
  current: PageUpdateCurrent
): PageUpdateCheck {
  if (body.title !== undefined) {
    if (typeof body.title !== "string") return fail("title", "Title must be a string");
    if (body.title.length > MAX_TITLE_LENGTH) {
      return fail("title", `Title must be at most ${MAX_TITLE_LENGTH} characters`);
    }
  }

  if (body.slug !== undefined && (typeof body.slug !== "string" || !SLUG_RE.test(body.slug))) {
    return fail("slug", "Slug must be 3–80 lowercase letters, numbers and hyphens");
  }

  if (body.content !== undefined) {
    if (typeof body.content !== "string") return fail("content", "Content must be a string");
    if (Buffer.byteLength(body.content, "utf8") > MAX_TAB_CONTENT_BYTES) {
      return fail("content", "Content is too large");
    }
  }

  for (const field of ["published", "notifyOnView", "recordingEnabled", "requireEmail"]) {
    if (body[field] !== undefined && typeof body[field] !== "boolean") {
      return fail(field, `${field} must be true or false`);
    }
  }

  if (body.visibility !== undefined && body.visibility !== "TEAM" && body.visibility !== "PRIVATE") {
    return fail("visibility", "Visibility must be TEAM or PRIVATE");
  }

  for (const field of ["logoUrl", "coverImage"] as const) {
    const value = body[field];
    if (value === undefined || value === "" || value === current[field]) continue;
    if (!isTrustedBlobUrl(value)) {
      return fail(field, "Images must be uploaded through Dealbeam");
    }
  }

  if (body.links !== undefined) {
    const links = parseJsonArray(body.links, 64 * 1024);
    if (!links || links.length > MAX_LINKS) return fail("links", "Invalid links");
    for (const link of links) {
      if (!link || typeof link !== "object") return fail("links", "Invalid links");
      const { id, label, url } = link as Record<string, unknown>;
      if (typeof id !== "string" || id.length > 64) return fail("links", "Invalid links");
      if (typeof label !== "string" || label.length > 80) return fail("links", "Invalid link label");
      // Empty while the seller is still typing; rendered only when set.
      if (url !== "" && !isSafeLinkUrl(url)) {
        return fail("links", "Links must be http(s), mailto: or tel: URLs");
      }
    }
  }

  if (body.tags !== undefined) {
    const tags = parseJsonArray(body.tags, 8 * 1024);
    if (!tags || tags.length > MAX_TAGS) return fail("tags", "Invalid tags");
    if (!tags.every((t) => typeof t === "string" && t.length <= MAX_TAG_LENGTH)) {
      return fail("tags", "Invalid tags");
    }
  }

  if (body.password !== undefined && body.password !== null) {
    if (typeof body.password !== "string") return fail("password", "Password must be a string");
    if (body.password.length > MAX_PAGE_PASSWORD_LENGTH) {
      return fail("password", `Password must be at most ${MAX_PAGE_PASSWORD_LENGTH} characters`);
    }
  }

  return { ok: true };
}
