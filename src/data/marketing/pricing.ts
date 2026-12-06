/**
 * Pricing copy. Limits mirror PLAN_LIMITS in src/lib/plan-limits.ts and are
 * pinned to it by src/lib/__tests__/marketing-claims.test.ts. Prices are
 * display strings; Stripe prices are the billing truth.
 */

export type PlanKey = "FREE" | "PRO" | "TEAM"

export interface PricingTier {
  key: PlanKey
  name: string
  price: string
  /** Whole-dollar monthly price for structured data (0 = free). */
  priceMonthly: number
  period: string
  /** One plain sentence: who this plan is for. */
  fits: string
  cta: string
}

export const PRICING_TIERS: PricingTier[] = [
  { key: "FREE", name: "Free", price: "$0", priceMonthly: 0, period: "for good", fits: "One live deal, one person.", cta: "Start free" },
  { key: "PRO", name: "Pro", price: "$29", priceMonthly: 29, period: "a month", fits: "Every deal on its own page, up to three people.", cta: "Start Pro" },
  { key: "TEAM", name: "Team", price: "$79", priceMonthly: 79, period: "a month", fits: "The whole team on one bill, however many you are.", cta: "Start Team" },
]

/**
 * The plan table, one row per limit. `values` are in PRICING_TIERS order
 * (Free, Pro, Team); `short` is the label on phones, where the table keeps
 * all three plans side by side. Pinned to PLAN_LIMITS by marketing-claims.test.ts.
 */
export const PRICING_ROWS: { label: string; short?: string; values: [string, string, string] }[] = [
  { label: "Deal pages", values: ["1", "Unlimited", "Unlimited"] },
  { label: "Tabs per page", values: ["3", "Unlimited", "Unlimited"] },
  { label: "People in the workspace", short: "People", values: ["1", "3", "Unlimited"] },
  { label: "Open deals in the pipeline", short: "Open deals", values: ["5", "Unlimited", "Unlimited"] },
  { label: "AI credits each month", short: "AI credits a month", values: ["20", "300", "1,000"] },
  { label: "Synced blocks", values: ["None", "20", "Unlimited"] },
  { label: "Password-protected pages", short: "Password pages", values: ["No", "Yes", "Yes"] },
  { label: "Remove the Dealbeam badge", short: "Badge removed", values: ["No", "Yes", "Yes"] },
  { label: "Buyer analytics, alerts and digest", short: "Analytics and alerts", values: ["Yes", "Yes", "Yes"] },
  { label: "Email gates and personal links", short: "Gates, personal links", values: ["Yes", "Yes", "Yes"] },
  { label: "Claude and ChatGPT connector", short: "Claude, ChatGPT", values: ["Yes", "Yes", "Yes"] },
]

/**
 * The per-seat comparison. The range is list prices for per-seat plans on
 * public pricing pages of tools in this category, checked December 2026.
 */
export const SEAT_MATH = {
  seats: 10,
  ours: "$79",
  perSeatLow: 35,
  perSeatHigh: 75,
  source: "Per-seat range: monthly list prices on public pricing pages of digital sales room and proposal tools, checked December 2026.",
}

export const FAQ: { question: string; answer: string }[] = [
  {
    question: "Can I try it before paying?",
    answer:
      "Yes. Free has no time limit and needs no card: one page, three tabs, full buyer analytics and 20 AI credits a month. Upgrade when the second deal needs a page.",
  },
  {
    question: "What happens at the Free page limit?",
    answer:
      "Your page keeps working and stays shared. To make another, upgrade or delete the one you no longer need.",
  },
  {
    question: "Is anything per seat?",
    answer:
      "No. Pro and Team are flat monthly prices for the workspace. Pro allows three people; Team has no limit.",
  },
  {
    question: "Can I cancel?",
    answer:
      "Any time, from Settings. There is no contract and no cancellation fee. Stripe handles billing.",
  },
  {
    question: "What is an AI credit?",
    answer:
      "AI Write drafts, document imports and deal briefs spend credits from the monthly pool. A job is claimed once, so a double click never charges twice.",
  },
  {
    question: "Do buyers count toward anything?",
    answer:
      "No. Buyers are never members and never need an account, so there is nothing to count.",
  },
]
