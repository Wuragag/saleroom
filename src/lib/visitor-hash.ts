import { createHash } from "crypto";

/**
 * Server-side: the stored BuyerVisitor key. The raw browser id never reaches
 * the database, and hashing with the page id keeps one browser unlinkable
 * across different sellers' pages.
 */
export function hashVisitorId(raw: string, pageId: string): string {
  return createHash("sha256").update(`${raw}:${pageId}`).digest("hex");
}

/** Browser ids are UUIDs; accept only short opaque tokens. */
export function isPlausibleVisitorId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9-]{8,64}$/.test(value);
}
