/**
 * Shared display mapping for intent labels — one source so every surface
 * (visitor table, deals, contacts, companies, stakeholders, share modal)
 * colours the same label the same way.
 */
import type { IntentLabel } from "@/lib/engagement-score";

export type IntentBadgeVariant = "success" | "warning" | "info" | "neutral";

export const INTENT_BADGE_VARIANT: Record<IntentLabel, IntentBadgeVariant> = {
  "High Intent": "success",
  Warm: "warning",
  // Was hot/warm, quiet for 2–4 weeks — the "follow up now" bucket.
  Cooling: "info",
  Cold: "neutral",
};

export const INTENT_DESCRIPTION: Record<IntentLabel, string> = {
  "High Intent": "Clicked a CTA, viewed pricing or scored 70+ in the last 14 days",
  Warm: "Engaged (score 30+) in the last 14 days",
  Cooling: "Was engaged, but no activity for 14–30 days",
  Cold: "Light engagement, or no activity for 30+ days",
};
