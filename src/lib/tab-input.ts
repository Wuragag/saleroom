/**
 * Validation for tab writes (create + update). Tab.content is a serialized
 * Tiptap document; before this, any JSON value of any size was stored as-is
 * (a non-string `content` made Prisma throw, an unbounded string bloated the
 * row every published render reads).
 */

export const MAX_TAB_NAME_LENGTH = 100;
/** Serialized doc size cap. Images/files are URLs, so real docs stay far below. */
export const MAX_TAB_CONTENT_BYTES = 4 * 1024 * 1024;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseTabName(raw: unknown): Parsed<string> {
  if (typeof raw !== "string") return { ok: false, error: "Tab name must be a string" };
  const name = raw.replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, error: "Tab name is required" };
  if (name.length > MAX_TAB_NAME_LENGTH) {
    return { ok: false, error: `Tab name must be at most ${MAX_TAB_NAME_LENGTH} characters` };
  }
  return { ok: true, value: name };
}

export function parseTabContent(raw: unknown): Parsed<string> {
  if (typeof raw !== "string") return { ok: false, error: "Tab content must be a string" };
  if (Buffer.byteLength(raw, "utf8") > MAX_TAB_CONTENT_BYTES) {
    return { ok: false, error: "Tab content is too large" };
  }
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Tab content must be a JSON document" };
  }
  if (!doc || typeof doc !== "object" || (doc as { type?: unknown }).type !== "doc") {
    return { ok: false, error: "Tab content must be a document" };
  }
  return { ok: true, value: raw };
}
