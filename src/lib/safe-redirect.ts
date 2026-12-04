/**
 * Reduce a user-supplied post-login redirect (`?callbackUrl=`) to a path on
 * this site, or `fallback`.
 *
 * Prefix checks aren't enough: "/\evil.com" starts with "/" and not "//",
 * yet browsers (and the URL parser) normalise the backslash and resolve it to
 * https://evil.com/ — and Next's router hard-navigates to foreign origins.
 * So the value is resolved against a placeholder origin and accepted only if
 * it stays on that origin; what's returned is the normalised path.
 */
const PLACEHOLDER_ORIGIN = "https://dealbeam.invalid";

export function safeCallbackPath(raw: string | null | undefined, fallback = "/"): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.length > 2048) return fallback;
  // Control characters (tab/newline are stripped by URL parsers) can hide "//".
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  let url: URL;
  try {
    url = new URL(raw, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
