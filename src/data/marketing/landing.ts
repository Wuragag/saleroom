/**
 * Landing-page copy (/). Pure data so the sections in src/components/marketing/
 * stay presentational.
 *
 * Copy rules:
 * - Every claim maps to something built and documented in docs/FEATURES.md.
 *   The numbers in SCORE_ROWS, INTENT_ROWS and COUNTING_RULES are pinned to
 *   src/lib/engagement-score.ts by src/lib/__tests__/marketing-claims.test.ts.
 * - Nouns, verbs and numbers. No "seamless", "supercharge", "unlock",
 *   "effortless", no "it's not X, it's Y", no rhetorical questions.
 * - What is not built is said plainly (NOT_BUILT), never implied.
 */
import type { FaqEntry } from "@/lib/seo"
import { MIN_SCORED_TAB_SECONDS } from "@/lib/engagement-score"
import { PRICING_TIERS } from "./pricing"
import { SHOTS } from "./shots"

export const HERO = {
  title: ["Send the deal as one page.", "See who reads it."],
  lead:
    "Put the proposal, the pricing and the plan on one page with your brand on it. Your buyer opens a link, with no account to make. You see who read which part, for how long, and who they passed it to.",
  cta: { label: "Make a page, free", href: "/auth/signup" },
  secondary: { label: "See how reads are counted", href: "/#analytics" },
  terms: ["Free plan, no card", "No sign-up for your buyer", "$79 a month for the whole team"],
}

/** The hero window's two views. Images are real screenshots of the product. */
export const HERO_VIEWS = [
  {
    id: "buyer",
    tab: "What your buyer opens",
    bar: "dealbeam.com/p/northwind-dock-scheduling",
    image: SHOTS.buyer,
    alt: "A published Dealbeam page for Northwind Logistics on the seller's brand: a green band with the title, a contact card for Ana Ortega, tiles showing the next step (IT security review), plan progress at 50% and the target close date, then the tab bar with Overview, Pricing, Security, Timeline and Next steps.",
  },
  {
    id: "seller",
    tab: "What you see",
    bar: "Dealbeam · Northwind proposal · Analytics",
    image: SHOTS.visitors,
    alt: "Dealbeam buyer analytics for the Northwind page: time spent per tab, five visitors with sessions, time spent, score and intent, and Maya Chen's row expanded to show per-tab reading and her three sessions.",
  },
] as const

/** What the buyer gets. */
export const BUYER_FIELDS: { label: string; value: string }[] = [
  { label: "Account the buyer needs", value: "None. It is a link." },
  { label: "Opens on", value: "Any browser, phones included." },
  {
    label: "What's on it",
    value:
      "Your contact card and the next step at the top. Under them, tabs that each have their own link: pricing tables, metrics, forms, and embeds from YouTube, Vimeo, Loom, Google Docs, Airtable and Calendly.",
  },
  { label: "The plan", value: "A mutual action plan on a dated timeline, with an owner on each step. Either side can tick a step off." },
  { label: "Doors, if you want them", value: "A password (Pro and Team), an email gate, or a personal link for each person." },
  { label: "A link you retire", value: "Shows a short notice that the page is unavailable." },
  { label: "Session recording", value: "Off unless you turn it on. Then the buyer is asked first, and form inputs are never captured." },
]

/** How reads are counted. */
export const COUNTING_RULES: { title: string; body: string }[] = [
  { title: "Visible time only.", body: "A page left open in a background tab earns nothing." },
  { title: "Three seconds, or it didn't happen.", body: "A tab counts as read after 3 seconds of visible time. Flicking through four tabs in two seconds scores nothing." },
  { title: "Crawlers are dropped.", body: "Search crawlers, link-preview fetchers and HTTP libraries are filtered by user agent before anything is stored." },
  { title: "Totals only grow.", body: "A late or out-of-order heartbeat can add time. It can never shrink a total." },
  { title: "The browser doesn't grade itself.", body: "Every score input is recomputed on the server from stored rows. Flags the page sends about itself are ignored." },
]

/**
 * The session score, line by line. Pinned to computeSessionScore() by
 * marketing-claims.test.ts: if the weights change there, this table must too.
 */
export const SCORE_ROWS: { signal: string; points: string }[] = [
  { signal: "Opened the page", points: "+10" },
  { signal: "Read a tab (up to four, pricing excluded)", points: "+5 each" },
  { signal: "Read the pricing tab", points: "+15" },
  { signal: "Clicked a call to action", points: "+20" },
  { signal: "Downloaded a file", points: "+15" },
  { signal: "1 minute of visible time / 3 minutes", points: "+5 / +10" },
  { signal: "Came back for another visit", points: "+10" },
]
export const SCORE_FOOTNOTE =
  "A session tops out at 100. A visitor's score is their best session, plus 5 for each extra session up to 10."

export const INTENT_ROWS: { label: string; rule: string }[] = [
  { label: "High Intent", rule: "Clicked a call to action, read pricing, or scored 70 or more. Active in the last 14 days." },
  { label: "Warm", rule: "Scored 30 or more. Active in the last 14 days." },
  { label: "Cooling", rule: "Was High Intent or Warm, then quiet for 14 to 30 days." },
  { label: "Cold", rule: "Scored under 30, or quiet for more than 30 days." },
]

/** What reaches you without opening the app. */
export const ALERTS: { when: string; what: string }[] = [
  { when: "A visit becomes real", what: "10 seconds of visible reading, or a click on your call to action. One alert per visit, naming the person when you know them." },
  { when: "Someone clicks your call to action", what: "Sent the first time, even if the visit already alerted you." },
  { when: "A personal link opens somewhere new", what: "Maya's link opened in a browser that has never seen the page. Someone forwarded it." },
  { when: "A stranger clears the email gate", what: "A new person on their side. They show on the deal as discovered." },
  { when: "07:00 UTC, on days with activity", what: "One digest email: who read what, who is new, who went quiet. Nothing on quiet days." },
]
export const ALERT_CHANNELS = "Alerts go to email, to a Slack channel through an incoming webhook, or both. Private pages never post to the team channel."

/** The deal. */
export const DEAL = {
  title: "Who on their side has read it, and who hasn't.",
  body: [
    "Link a page to a deal and Dealbeam matches its readers against the people you listed on the deal. The committee bar says how many have engaged. People who arrived through a forwarded link or the email gate show up as discovered.",
    "Summarize writes a short brief from the deal's own facts: stage age, who has read what, overdue plan items and the last 14 days of activity. It costs one AI credit.",
  ],
  limits:
    "The pipeline is small on purpose: stages you name, owners, values, close dates and team comments. No custom fields, no automation, no CRM sync. If you already have a CRM, keep it.",
  image: SHOTS.deal,
  imageAlt:
    "A Dealbeam deal page for Northwind: an AI deal brief card, the linked proposal page, the action plan at 3 of 6, and a buying committee with four stakeholders and their intent.",
}

/** Three ways to start a page. */
export const WAYS_IN: { title: string; body: string }[] = [
  { title: "Type", body: "A block editor with slash commands. Tabs, pricing tables, embeds, forms. Eight templates if you want a head start." },
  { title: "Describe or upload", body: "One line to AI Write, or a PDF, DOCX or PPTX up to 10 MB. You get a draft with tabs and pricing to cut down. Drafts spend credits from a monthly pool." },
  { title: "Ask your assistant", body: "Add Dealbeam as a connector in Claude or ChatGPT. It writes pages from Markdown and answers questions about who read them, with your permissions and nothing more." },
]

/**
 * A representative connector session. Tool names are the real MCP tools
 * (src/lib/mcp/*-tools.ts, pinned in marketing-claims.test.ts).
 */
export const MCP_TRANSCRIPT: ({ who: "you"; text: string } | { who: "tool"; name: string; note: string } | { who: "assistant"; text: string })[] = [
  { who: "you", text: "Turn my Northwind call notes into a proposal page. Overview, Pricing, Next steps. Share it with Maya." },
  { who: "tool", name: "create_page", note: "Northwind Logistics: Dock scheduling proposal" },
  { who: "tool", name: "set_tab_content", note: "Overview, Pricing, Next steps, from Markdown" },
  { who: "tool", name: "share_page", note: "maya.chen@northwind.co. Waits for you to confirm the new recipient" },
  { who: "you", text: "Friday. Who has read it?" },
  { who: "tool", name: "get_page_analytics", note: "5 visitors, 1 high intent" },
  { who: "assistant", text: "Maya Chen came back three times, 10m 48s in total, mostly on Pricing, and clicked Book 20 minutes. Tom Becker, the CFO, read Pricing twice and downloaded the questionnaire." },
]

/** Built-in honesty. Mirrors "Roadmap / Not Yet Built" in docs/FEATURES.md. */
export const NOT_BUILT: { item: string; detail: string }[] = [
  { item: "CRM sync", detail: "No Salesforce or HubSpot integration." },
  { item: "A Slack or Teams app", detail: "Slack alerts use an incoming webhook. There is no interactive Slack app and no Microsoft Teams." },
  { item: "Webhooks and Zapier", detail: "Nothing is sent outward except email and Slack alerts." },
  { item: "SSO and SCIM", detail: "Email and password, with optional authenticator-app MFA." },
  { item: "Team-wide MFA", detail: "Each person turns on MFA for themselves. An owner can't require it yet." },
  { item: "Calendar booking", detail: "Calendly and Cal.com work as embeds, not as integrations." },
]

/**
 * Landing questions. Written as direct, self-contained answers so search
 * engines and assistants can quote them (FAQPage structured data).
 */
export const LANDING_FAQ: FaqEntry[] = [
  {
    question: "What is Dealbeam?",
    answer:
      "Dealbeam turns a proposal, its pricing and the next steps into one web page on the seller's brand, shared as a single link. The seller sees who opened it, which tabs they read, for how long, and whether they passed it on.",
  },
  {
    question: "Do my buyers need an account?",
    answer:
      "No. Buyers open a normal link in any browser. You can add a password or ask for an email address, and that is all they are ever asked for.",
  },
  {
    question: "Is it accurate?",
    answer:
      "Only visible-tab time counts, a tab needs 3 seconds of reading to count, crawlers and link-preview fetchers are filtered out, and every score is recomputed on the server. The scoring table on this page is the one the product uses.",
  },
  {
    question: "How much does it cost?",
    answer:
      "Free for one deal page with up to three tabs. Pro is $29 a month for up to three people. Team is $79 a month with no member limit. Prices are for the workspace, never per seat.",
  },
  {
    question: "Does it work with my CRM?",
    answer:
      "Not yet. Dealbeam has a small pipeline of its own and rolls buyer engagement up per deal, but there is no Salesforce or HubSpot sync.",
  },
  {
    question: "Can I use it from Claude or ChatGPT?",
    answer:
      "Yes. Dealbeam is an MCP server with OAuth, so you can add it as a connector in claude.ai or ChatGPT, or use a personal API key in Claude Code and Cursor. The assistant gets your permissions, and emailing a new recipient always waits for your confirmation.",
  },
]

/** Feature list for the SoftwareApplication structured data. */
export const FEATURE_LIST_FOR_SCHEMA = [
  "Block-based deal page editor with tabs and deep links",
  "Branded public link, no buyer login",
  "Password protection, email gates and per-recipient links",
  "Buyer analytics: visible-time dwell per tab, engagement score and intent",
  "Forwarded-link and new-stakeholder detection",
  "Email and Slack alerts, daily digest",
  "Opt-in session replay with buyer consent",
  "AI Write drafting and PDF/DOCX/PPTX import",
  "Mutual action plans",
  "Deals pipeline with buying committee and AI deal brief",
  "MCP server for Claude and ChatGPT",
]

/** The eight seeded templates and their real tab names (prisma/seed.ts), in the order they ship. */
export const LANDING_TEMPLATES: { title: string; kind: string; tabs: string[]; use: string }[] = [
  { title: "Call Recap", kind: "After a call", tabs: ["Recap"], use: "Send within the hour: what was said, what was agreed." },
  { title: "Business Proposal", kind: "Proposal", tabs: ["Overview", "Solution", "Pricing", "Proof", "Next Steps"], use: "Scope, price and dates for more than one reader." },
  { title: "Mutual Action Plan", kind: "Deal room", tabs: ["Action Plan"], use: "Every step to signature, with a name on each." },
  { title: "Competitor Battle Card", kind: "Deal room", tabs: ["Why Us", "Proof", "Pricing"], use: "When they are also talking to someone else." },
  { title: "Customer Onboarding", kind: "After the sale", tabs: ["Welcome"], use: "The first 30 days, and who to call." },
  { title: "Quarterly Business Review", kind: "After the sale", tabs: ["Results", "Wins", "Next Quarter", "Renewal"], use: "What they got for the money, and what's next." },
  { title: "Executive One-Pager", kind: "Proposal", tabs: ["Summary"], use: "For the person who reads one screen." },
  { title: "ROI Case Study", kind: "Deal room", tabs: ["Challenge", "Solution", "Results"], use: "Another customer's before and after." },
]

/** Four product facts under the hero. Each is read from the rule or limit it states. */
export const HERO_FACTS: { value: string; label: string }[] = [
  { value: "0", label: "accounts your buyer has to make" },
  { value: `${MIN_SCORED_TAB_SECONDS}s`, label: "of visible reading before a tab counts" },
  { value: String(LANDING_TEMPLATES.length), label: "templates to start from, on every plan" },
  { value: PRICING_TIERS.find((t) => t.key === "TEAM")?.price ?? "", label: "a month for the whole team, any size" },
]
