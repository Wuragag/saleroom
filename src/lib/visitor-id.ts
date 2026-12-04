/**
 * Browser-side anonymous visitor id (localStorage). Shared by the buyer
 * tracker and the email gate so the gate can tie the email a buyer types to
 * the visitor record their earlier anonymous visits created. Client-only.
 */

export const VISITOR_ID_KEY = "db_visitor_id";
// Legacy key (pre-Dealbeam rebrand) — migrate so returning visitors keep identity.
const LEGACY_VISITOR_ID_KEY = "sr_visitor_id";

export function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const stored =
      localStorage.getItem(VISITOR_ID_KEY) ?? localStorage.getItem(LEGACY_VISITOR_ID_KEY);
    if (stored) {
      // Persist under the new key so the legacy one can eventually be dropped.
      localStorage.setItem(VISITOR_ID_KEY, stored);
      return stored;
    }
    const id = crypto.randomUUID();
    localStorage.setItem(VISITOR_ID_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
