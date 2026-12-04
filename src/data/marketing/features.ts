/**
 * Feature index + detail pages (/features, /features/[slug]).
 *
 * Everything listed here is built and documented in docs/FEATURES.md. What
 * isn't built (CRM sync, a Slack app, webhooks, SSO) is listed on the landing
 * page under "Not on this form", never implied here.
 */

export interface FeatureImage {
  src: string
  width: number
  height: number
  alt: string
  /** Show as the seller's carbon copy. */
  carbon?: boolean
}

export interface Feature {
  slug: string
  title: string
  /** Index-card description (also the meta description). */
  description: string
  /** Detail-page H1. */
  detailHeading: string
  detailBody: string[]
  highlights: string[]
  image: FeatureImage
  caption: string
}

const IMG = {
  editor: { src: "/marketing/editor.webp", width: 2400, height: 1500, alt: "The Dealbeam editor with the Northwind proposal open: toolbar, Add Element button, the page title and the tab bar with Overview, Pricing, Security, Timeline and Next steps." },
  buyer: { src: "/marketing/buyer-desktop.webp", width: 2400, height: 1500, alt: "The published Northwind proposal on the seller's brand, with the Pricing tab open." },
  analytics: { src: "/marketing/seller-visitors.webp", width: 2352, height: 1900, alt: "Buyer analytics for the Northwind proposal: per-tab engagement, five visitors and Maya Chen's per-tab breakdown and sessions.", carbon: true },
  timeline: { src: "/marketing/seller-timeline.webp", width: 2352, height: 1810, alt: "The activity timeline for the Northwind proposal: completed plan items, return visits, tab views, a file download and a call-to-action click, grouped by day and by person.", carbon: true },
  deal: { src: "/marketing/deal-committee.webp", width: 2400, height: 1154, alt: "The Northwind deal: AI deal brief, the linked page, the action plan and the buying committee." },
  pipeline: { src: "/marketing/pipeline.webp", width: 2400, height: 1267, alt: "The deals pipeline: New, Qualified, Proposal, Negotiation and Won columns with deal cards showing value, intent and time in stage." },
  dashboard: { src: "/marketing/dashboard.webp", width: 2400, height: 1500, alt: "The Dealbeam dashboard: page cards with views and time, and a recent-activity feed of buyer actions." },
} satisfies Record<string, FeatureImage>

export const FEATURES: Feature[] = [
  {
    slug: "page-builder",
    title: "Page builder",
    description:
      "A block editor for deal pages. Rich text, pricing tables, embeds, forms and metrics, split into tabs that each have their own link.",
    detailHeading: "Write the deal as a page.",
    detailBody: [
      "Type a slash to insert a block: headings, tables, pricing, video and calendar embeds, lead forms, contact cards, testimonials, metrics and banners. Split the page into tabs, and each tab gets a link a buyer can forward on its own.",
      "Drafts save as you type. Preview shows the page exactly as the buyer will see it, and the publish check warns you about placeholders you forgot to fill in.",
    ],
    highlights: [
      "Slash-command block editor",
      "Tabs with their own links",
      "Embeds: YouTube, Vimeo, Loom, Google Docs, Airtable, Calendly",
      "Pricing tables, metrics, testimonials, contact cards, banners, forms",
      "Per-page fonts, accent, cover, logo and width",
      "Auto-save, preview, duplicate, tags",
    ],
    image: IMG.editor,
    caption: "The Northwind proposal in the editor.",
  },
  {
    slug: "sharing",
    title: "Sharing and access",
    description:
      "One link on your brand. Add a password or an email gate, or give each stakeholder a personal link so every read has a name.",
    detailHeading: "One link. No account for the buyer.",
    detailBody: [
      "Publish to a plain URL. Buyers open it in any browser without signing up. When the page needs a door, add a password (Pro and Team) or an email gate. When you need names, share a personal link per person, so a read belongs to Maya and not to an IP address.",
      "If you unpublish or rename a page, old links show a short notice that the page is unavailable.",
    ],
    highlights: [
      "Public link, buyers never sign up",
      "Password protection (Pro and Team) and email gates",
      "A personal tracked link per recipient",
      "Publish check for unfilled placeholders",
      "Remove the Dealbeam badge (Pro and Team)",
      "A notice page for retired links",
    ],
    image: IMG.buyer,
    caption: "What the buyer opens. No sign-in, no download.",
  },
  {
    slug: "analytics",
    title: "Buyer analytics",
    description:
      "Who opened, which tab held them, how far they scrolled, who they forwarded it to. Visible time only, scored on the server.",
    detailHeading: "Know who read what, and for how long.",
    detailBody: [
      "Only time on a visible tab counts, a tab needs 3 seconds to count as read, and crawlers are filtered out. Each visitor gets a score and an intent label: High Intent, Warm, Cooling or Cold. Open a row to see time and scroll depth per tab, and every session.",
      "When a personal link opens in a browser that has never seen the page, Dealbeam marks it as forwarded. When someone new clears the email gate, they appear as a new stakeholder. Alerts go to email or Slack, and a digest arrives at 07:00 UTC on days with activity.",
      "Session replay is off by default. If you turn it on, the buyer is asked first, and form inputs are never recorded.",
    ],
    highlights: [
      "Visible-tab time only, 3-second minimum per tab",
      "Score and intent per visitor, recomputed on the server",
      "Time and scroll depth per tab",
      "Forwarded-link and new-stakeholder detection",
      "Email and Slack alerts, daily digest",
      "Session replay with buyer consent, inputs masked",
    ],
    image: IMG.timeline,
    caption: "The activity timeline for the Northwind proposal.",
  },
  {
    slug: "ai-content",
    title: "AI Write and import",
    description:
      "Describe the deal in a line, or upload the PDF, DOCX or PPTX you already have. You get a draft with tabs and pricing to edit.",
    detailHeading: "A first draft from one line.",
    detailBody: [
      "Tell AI Write what the deal is. It plans the page (title, tabs, pricing, next steps, a call to action) and writes each tab into the editor, where you cut it down to what is true.",
      "Already have a document? Import a PDF, DOCX or PPTX up to 10 MB and it becomes a page with the same structure. Jobs run in the background and spend credits from a monthly pool. A job is claimed once, so a double click never charges twice.",
    ],
    highlights: [
      "Drafting by chat, straight into the editor",
      "Plans title, tabs, pricing and next steps",
      "Import PDF, DOCX and PPTX up to 10 MB",
      "Edit an existing page by chat",
      "20, 300 or 1,000 credits a month by plan",
    ],
    image: IMG.editor,
    caption: "Drafts land in the same editor, with AI Edit in the toolbar.",
  },
  {
    slug: "action-plans",
    title: "Action plans and deals",
    description:
      "A close plan both sides can see, and a small pipeline that shows who on their side has engaged.",
    detailHeading: "A plan both sides can see.",
    detailBody: [
      "Put the mutual action plan on the page: ordered steps, an owner on each side, due dates and a target close. Either side can tick a step off, and you see it in your timeline.",
      "Behind it sits a small pipeline: stages you name, owners, values, close dates, time in stage and team comments. Link pages to a deal and the buying committee shows who has engaged, who hasn't, and who turned up uninvited. Summarize writes a short brief for one credit. There is no CRM sync.",
    ],
    highlights: [
      "Mutual action plan on the buyer's page",
      "Owner side, due date and completion per step",
      "Drag-and-drop pipeline with custom stages",
      "Buying committee with coverage",
      "AI deal brief (1 credit)",
      "Stakeholders, comments, time in stage",
    ],
    image: IMG.deal,
    caption: "The Northwind deal: committee, plan and the linked page.",
  },
  {
    slug: "assistants",
    title: "Claude and ChatGPT",
    description:
      "Add Dealbeam as a connector. Your assistant writes pages from Markdown and answers questions about who read them, with your permissions.",
    detailHeading: "Run your deal pages from a chat.",
    detailBody: [
      "Dealbeam is an MCP server with its own OAuth sign-in. Paste the address into the connector settings of claude.ai or ChatGPT, sign in and approve. Claude Code, Cursor and Claude Desktop connect with a personal API key from Settings.",
      "The assistant gets 24 tools: read your workspace and recent activity, create pages and tabs from Markdown, update settings, share tracked links, manage deals, stakeholders and action plans. It acts as you and sees only what you can. It can't delete anything, change billing or set passwords, and emailing a new recipient waits for your confirmation.",
    ],
    highlights: [
      "Connector for claude.ai and ChatGPT (OAuth 2.1, PKCE)",
      "Personal API keys for Claude Code and Cursor",
      "24 tools across pages, analytics, deals and contacts",
      "Markdown in, sanitized page content out",
      "Same access rules as the app",
      "New recipients need your confirmation",
    ],
    image: IMG.dashboard,
    caption: "Pages made by an assistant land on the same dashboard.",
  },
  {
    slug: "collaboration",
    title: "Teams and brand",
    description:
      "A brand kit every page inherits, synced blocks that update everywhere, and templates the whole team can use.",
    detailHeading: "One brand, many pages.",
    detailBody: [
      "Set the brand once (colors, logo, fonts, corners) and every new page starts from it. Write the pricing table as a synced block and every page that uses it changes when you do. Save any page as a team template.",
      "Team pages are visible to the whole team. Someone editing a page can lock it so nobody overwrites their work. There are two roles, owner and member.",
    ],
    highlights: [
      "Team brand kit",
      "Synced blocks: edit once, update everywhere",
      "Team templates",
      "Team or private visibility per page",
      "Edit locking",
      "Flat price, nothing per seat",
    ],
    image: IMG.pipeline,
    caption: "The team's pipeline, with each owner on their cards.",
  },
]
