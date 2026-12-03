/**
 * Buyer event vocabulary + metadata hygiene — pure, no DB access.
 *
 * Buyer events are posted by an unauthenticated browser, so every field is
 * untrusted: it lands in Postgres, in the seller's timeline and — via the MCP
 * `get_recent_activity` tool — in an AI assistant's context. Metadata is
 * therefore reduced to a per-type whitelist of short, typed, control-char-free
 * fields on write (`sanitizeEventMetadata`) and mapped to a display shape on
 * read (`buyerEventDetail`), which also bounds rows stored before the write
 * side was hardened.
 */

export const BUYER_EVENT_TYPES = [
  "PAGE_LOAD",
  "TAB_VIEW",
  "SCROLL_25",
  "SCROLL_50",
  "SCROLL_75",
  "SCROLL_100",
  "CTA_CLICK",
  "LINK_CLICK",
  "FILE_DOWNLOAD",
  "SESSION_END",
] as const;

export type BuyerEventType = (typeof BUYER_EVENT_TYPES)[number];

const TYPE_SET: ReadonlySet<string> = new Set(BUYER_EVENT_TYPES);

export function isBuyerEventType(type: unknown): type is BuyerEventType {
  return typeof type === "string" && TYPE_SET.has(type);
}

export type EventMetadata = Record<string, string | number | boolean | null>;

const SCROLL_DEPTHS = new Set([25, 50, 75, 100]);

/** Trim, drop control characters and collapse whitespace, then cap length. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return cleaned || null;
}

/**
 * Keep http(s)/mailto/tel URLs only, without query string or fragment —
 * those can carry tokens, emails and other PII.
 */
export function cleanHref(value: unknown, max = 200): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const u = new URL(value);
    if (!["http:", "https:", "mailto:", "tel:"].includes(u.protocol)) return null;
    if (u.protocol === "mailto:" || u.protocol === "tel:") {
      return `${u.protocol}${u.pathname}`.slice(0, max);
    }
    u.search = "";
    u.hash = "";
    return u.toString().slice(0, max);
  } catch {
    return null;
  }
}

/** Last path segment of a URL, URI-decoded ("Q3%20Proposal.pdf" → "Q3 Proposal.pdf"). */
export function fileNameFromHref(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const last = new URL(href).pathname.split("/").filter(Boolean).pop();
    if (!last) return null;
    let decoded = last;
    try { decoded = decodeURIComponent(last); } catch { /* keep raw */ }
    return cleanText(decoded, 120);
  } catch {
    return null;
  }
}

function put(out: EventMetadata, key: string, value: string | number | boolean | null) {
  if (value !== null && value !== undefined) out[key] = value;
}

/**
 * Write-side whitelist. Unknown keys are dropped; known keys are typed and
 * capped. Legacy client field names (`text` for a CTA/link label) are
 * accepted and normalised to `label`.
 */
export function sanitizeEventMetadata(type: BuyerEventType, raw: unknown): EventMetadata {
  const m = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const out: EventMetadata = {};
  const tabId = cleanText(m.tabId, 64);
  const tabName = cleanText(m.tabName, 120);

  switch (type) {
    case "PAGE_LOAD":
      if (typeof m.isReturn === "boolean") out.isReturn = m.isReturn;
      break;
    case "TAB_VIEW":
      put(out, "tabId", tabId);
      put(out, "tabName", tabName);
      break;
    case "SCROLL_25":
    case "SCROLL_50":
    case "SCROLL_75":
    case "SCROLL_100": {
      // depth is implied by the type; never trust a free-form number
      out.depth = Number(type.slice("SCROLL_".length));
      put(out, "tabId", tabId);
      put(out, "tabName", tabName);
      break;
    }
    case "CTA_CLICK":
      put(out, "label", cleanText(m.label ?? m.text, 80));
      put(out, "href", cleanHref(m.href));
      put(out, "tabId", tabId);
      break;
    case "LINK_CLICK":
      put(out, "label", cleanText(m.label ?? m.text, 60));
      put(out, "href", cleanHref(m.href));
      put(out, "tabId", tabId);
      break;
    case "FILE_DOWNLOAD": {
      const href = cleanHref(m.href);
      put(out, "href", href);
      put(out, "fileName", cleanText(m.fileName, 120) ?? fileNameFromHref(href));
      put(out, "tabId", tabId);
      break;
    }
    case "SESSION_END":
      break;
  }
  return out;
}

/** True when a SCROLL_* depth value is one of the tracked milestones. */
export function isScrollDepth(n: number): boolean {
  return SCROLL_DEPTHS.has(n);
}

/**
 * Read-side mapping of a stored event to the timeline/activity `detail`
 * shape. Re-sanitizes, so rows written before the whitelist existed (raw
 * client JSON) are bounded too.
 */
export function buyerEventDetail(type: string, metadataJson: string): Record<string, string> {
  let raw: unknown = {};
  try { raw = JSON.parse(metadataJson); } catch { /* malformed → empty */ }
  if (!isBuyerEventType(type)) return {};
  const meta = sanitizeEventMetadata(type, raw);
  const detail: Record<string, string> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (k === "tabId") continue; // internal id, not display data
    if (v !== null) detail[k] = String(v);
  }
  return detail;
}

/**
 * How far through a content element the reader has got, in percent: the
 * share of the element that is above the viewport's bottom edge. Measuring
 * the active tab's panel (not the whole document) keeps a short tab under a
 * tall header/footer from reading 0% — or a long footer from reading 100%.
 * A tab that fits on screen counts as fully read.
 */
export function contentScrollPercent(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number
): number {
  if (!(rectHeight > 0)) return 0;
  const seen = (viewportHeight - rectTop) / rectHeight;
  return Math.max(0, Math.min(100, Math.round(seen * 100)));
}
