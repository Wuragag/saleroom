/**
 * Use cases (/use-cases). Each names who sends the page, what goes on it and
 * what the seller learns back. Only built features; see docs/FEATURES.md.
 */
export interface UseCase {
  title: string
  who: string
  description: string
  /** What the analytics tell the seller for this kind of page. */
  learn: string
  tabs: string[]
}

export const USE_CASES: UseCase[] = [
  {
    title: "Proposals",
    who: "Account executives",
    description: "Scope, pricing and dates on one page instead of a PDF that is out of date by Thursday.",
    learn: "Whether the CFO opened Pricing, and how often.",
    tabs: ["Overview", "Pricing", "Security", "Timeline"],
  },
  {
    title: "Mutual action plans",
    who: "Sales leads on longer deals",
    description: "Every step to signature with an owner on each side and a date. Either side ticks steps off.",
    learn: "Which steps are overdue, and whose they are.",
    tabs: ["Plan", "Owners", "Dates"],
  },
  {
    title: "Call recaps",
    who: "Anyone who just got off a call",
    description: "What was said, what was agreed, what happens next. Sent within the hour.",
    learn: "Whether your champion forwarded it, and to whom.",
    tabs: ["Summary", "Next steps"],
  },
  {
    title: "Security reviews",
    who: "Solutions engineers",
    description: "Questionnaire answers, the documents behind them and who to ask, in one place for the reviewer.",
    learn: "When the reviewer downloaded the pack, and which controls they read.",
    tabs: ["Overview", "Controls", "Documents"],
  },
  {
    title: "Onboarding",
    who: "Customer success",
    description: "Setup, training and the people to call, for the first 30 days after signature.",
    learn: "Who on the customer's side never opened it.",
    tabs: ["Welcome", "Setup", "Contacts"],
  },
  {
    title: "Quarterly reviews",
    who: "Account managers",
    description: "Results against what was promised, and what comes next. Shared ahead of the meeting.",
    learn: "Which executives read it before they walked in.",
    tabs: ["Results", "Roadmap"],
  },
  {
    title: "Founder-led sales",
    who: "Founders selling the first hundred deals",
    description: "A proper proposal without a sales-ops team. One person, one free page, then $29 a month.",
    learn: "Which part of the pitch held them, so the next one is shorter.",
    tabs: ["Why us", "Pricing", "Next steps"],
  },
]
