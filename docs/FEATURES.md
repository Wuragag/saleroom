# Dealbeam — Feature Documentation

> Codename: **dealbeam** / **saleroom**. User-facing brand: **Dealbeam**.
> A multi-tenant sales-enablement platform where reps build branded, trackable
> deal pages — proposals, mutual action plans, onboarding hubs — share them as a
> single link, and see exactly how buyers engage.

This document describes what is **actually implemented** in the codebase. Where
the marketing site claims capabilities that are not yet built, they are listed
under [Roadmap / Not Yet Built](#roadmap--not-yet-built) rather than mixed in.

**Stack:** Next.js 15 (App Router) · React 18 · NextAuth v5 (JWT sessions) ·
Prisma 5 + PostgreSQL (Neon) · Stripe billing · Vercel Blob storage · Upstash
rate limiting · Tiptap editor · Anthropic (Claude) for AI · Resend for email.

---

## Table of Contents

1. [Plans & Limits](#1-plans--limits)
2. [Accounts & Authentication](#2-accounts--authentication)
3. [Onboarding & Product Tour](#3-onboarding--product-tour)
4. [The Page Builder](#4-the-page-builder)
5. [Content Blocks](#5-content-blocks)
6. [Tabs (Multi-Section Pages)](#6-tabs-multi-section-pages)
7. [Templates](#7-templates)
8. [Synced Blocks](#8-synced-blocks)
9. [AI Writing & Document Import](#9-ai-writing--document-import)
10. [Publishing, Sharing & Access Gates](#10-publishing-sharing--access-gates)
11. [Mutual Action Plans](#11-mutual-action-plans)
12. [Forms & Submissions](#12-forms--submissions)
13. [Analytics & Buyer Intelligence](#13-analytics--buyer-intelligence)
14. [Deals & Pipeline](#14-deals--pipeline)
15. [Teams & Collaboration](#15-teams--collaboration)
16. [Billing](#16-billing)
17. [Admin Console](#17-admin-console)
18. [Marketing Site](#18-marketing-site)
19. [Security & Platform](#19-security--platform)
20. [MCP Server & API Keys](#20-mcp-server--api-keys)
21. [Privacy & Compliance](#21-privacy--compliance-gdpr--uk-gdpr--kvkk--us-state-laws)
22. [Roadmap / Not Yet Built](#roadmap--not-yet-built)

---

## 1. Plans & Limits

Three flat-rate plans (no per-seat billing). Limits are enforced server-side at
every resource-creation point.

| Capability            | FREE | PRO         | TEAM      |
|-----------------------|------|-------------|-----------|
| Price                 | $0   | $29/mo      | $79/mo    |
| Pages                 | 1    | Unlimited   | Unlimited |
| Tabs per page         | 3    | Unlimited   | Unlimited |
| Team members          | 1    | 3           | Unlimited |
| Synced blocks         | 0    | 20          | Unlimited |
| Deals (open)          | 5    | Unlimited   | Unlimited |
| Password protection   | —    | ✓           | ✓         |
| Team invites          | —    | ✓           | ✓         |
| AI content & import   | ✓    | ✓           | ✓         |
| Analytics             | ✓    | ✓           | ✓         |

Source of truth: [`src/lib/plan-limits.ts`](../src/lib/plan-limits.ts). Plans map
to Stripe prices in [`src/lib/stripe.ts`](../src/lib/stripe.ts). A team's plan is
resolved from its active/trialing `Subscription`; no subscription = FREE.

---

## 2. Accounts & Authentication

Email/password authentication via NextAuth v5 with a JWT session strategy.

- **Sign up** ([`/auth/signup`](../src/app/auth/signup/page.tsx)) — creates a user
  (bcrypt-hashed password) and a personal team. Onboarding starts immediately.
- **Sign in** ([`/auth/signin`](../src/app/auth/signin/page.tsx)) — only *failed*
  attempts count: 5 per email+IP per 15 min, 20 per email per hour, 50 per day
  (so a stranger can't lock an account out from one IP). Unknown emails still
  run a bcrypt compare, so timing doesn't reveal registration. `callbackUrl`
  must resolve same-origin ([`safe-redirect`](../src/lib/safe-redirect.ts)).
- **Email verification** (`User.emailVerifiedAt`, `EmailVerificationToken`) — a
  confirmation link is sent at sign-up and can be resent from Settings; it is
  required to accept a team invite (not to sign in). Existing accounts were not
  backfilled. A completed password reset also counts as verification.
- **Forgot / reset password** — single-use, 1-hour reset tokens emailed via
  Resend, stored only as SHA-256 hashes (`PasswordResetToken.tokenHash`). The
  request does its work after the response, so neither body nor latency
  reveals whether the email exists.
- **Account settings** ([`/settings`](../src/app/settings/page.tsx)) — update
  name/company/profile, change password (requires current password,
  rate-limited), and upload an avatar (JPEG/PNG/WebP, ≤2 MB, stored in Vercel
  Blob). **Changing the email** needs the current password and only takes
  effect when the new address clicks its confirmation link; the old address
  is notified.
- **Session revocation** — `User.sessionVersion` is stamped into the JWT and
  re-checked every 5 minutes. Password change/reset, an admin reset and an
  email change bump it, signing out every session (the settings page signs
  the current tab straight back in). Reset also revokes the account's OAuth
  grants.
- **Two-factor authentication (TOTP)** — Settings → Account. Setup re-checks
  the password, shows a setup key / `otpauth://` link, and turns on with the
  first valid code; 10 single-use recovery codes are shown once and stored as
  SHA-256 hashes. The seed is sealed with AES-256-GCM
  ([`secret-box`](../src/lib/secret-box.ts); key `MFA_ENCRYPTION_KEY`, else
  HKDF from `AUTH_SECRET`; previous keys via `MFA_ENCRYPTION_KEY_PREVIOUS` /
  `AUTH_SECRET_PREVIOUS`, re-sealed on next sign-in), used time steps can't be replayed, and sign-in
  asks for the code after a correct password (`mfa_required` /
  `mfa_invalid`). Turning MFA on/off needs password + code and signs every
  session out. Required for the admin console.
  [`totp`](../src/lib/totp.ts), [`mfa`](../src/lib/mfa.ts),
  [`/api/account/mfa`](../src/app/api/account/mfa/route.ts).
- **Password policy** — 10–200 characters, not on a common-password list,
  can't contain the email's local part (NIST 800-63B style; no composition
  rules or forced rotation) ([`password-policy`](../src/lib/password-policy.ts)).
- **Session lifetime** — 12-hour idle timeout (rolling JWT, refreshed at most
  every 15 min) and a 7-day absolute lifetime, after which the user signs in
  again ([`session-policy`](../src/lib/session-policy.ts)).
- **Session enrichment** — the JWT carries `teamId`, `teamRole`, `plan`,
  `planLimits`, and `isAdmin`. Admin status is always re-read from the database
  for privileged actions, never trusted from the token alone.

Key files: [`src/auth.ts`](../src/auth.ts),
[`src/lib/team-auth.ts`](../src/lib/team-auth.ts),
[`src/lib/admin-auth.ts`](../src/lib/admin-auth.ts).

---

## 3. Onboarding & Product Tour

- **Onboarding flow** ([`/onboarding`](../src/app/onboarding/page.tsx)) — collects
  the user's role and brand details after signup; gated in server components to
  avoid stale-JWT redirect loops.
- **Product tour** — an interactive, spotlight-style guided tour of the app for
  first-time users (`hasSeenTour` flag), with a welcome dialog, step tooltips, and
  a completion state. See [`src/components/tour/`](../src/components/tour/).

---

## 4. The Page Builder

A Notion-style block editor (Tiptap) that turns a deal into a polished, branded
web page. Editor: [`/editor/[id]`](../src/app/editor/[id]/page.tsx).

- **Block-based editing** with a slash (`/`) command menu to insert any block.
- **Rich text**: headings, lists, blockquotes, tables, code, links, text color,
  images (Tiptap StarterKit + extensions).
- **Auto-save** — debounced background saving with a live save-status indicator;
  pending edits are flushed on tab switch and on unmount (via `keepalive` fetch)
  ([`src/hooks/use-auto-save.ts`](../src/hooks/use-auto-save.ts)).
- **Branding & theming** (per page): body + heading font pairing, accent color
  (drives a derived, contrast-guarded color ramp — see
  [`src/lib/pub-color.ts`](../src/lib/pub-color.ts)), layout width, background,
  tab placement, corner radius & depth scales, logo, cover image (with height
  options and a title-on-cover overlay layout), hero eyebrow and subtitle. See
  [`src/lib/page-styles.ts`](../src/lib/page-styles.ts) and the
  [style panel](../src/components/editor/style-panel.tsx).
- **Team brand kit** (Settings → Branding): primary + secondary brand colors,
  logo, font pairing, default background, corners/depth, and a PRO+ "hide
  Dealbeam branding" toggle. New pages inherit the kit; the editor offers brand
  swatches and a one-click "Apply brand kit"
  ([`src/lib/brand-kit.ts`](../src/lib/brand-kit.ts),
  [`src/app/api/team/brand/route.ts`](../src/app/api/team/brand/route.ts)).
- **Cover image & logo** upload (Vercel Blob, rate-limited); legacy base64
  page logos still render.
- **Links editor** — a set of page-level links (e.g. resources, social).
- **Tags** for organizing pages on the dashboard.
- **Page visibility**: `TEAM` (any team member can view/edit) or `PRIVATE`
  (creator-only).
- **Edit locking** — a team member can lock a page so only they can edit it,
  preventing concurrent-edit clobbering.
- **Duplicate** — clone a page (and all its tabs); copies start unpublished and
  unprotected.

The dashboard ([`/dashboard`](../src/app/(app)/dashboard/page.tsx)) lists pages
with drag-to-reorder, card/row views, thumbnails, and per-page actions.

---

## 5. Content Blocks

Beyond rich text, the editor ships custom blocks (Tiptap node extensions in
[`src/components/editor/extensions/`](../src/components/editor/extensions/)):

| Block            | Purpose |
|------------------|---------|
| **Embed**        | Video / calendar / doc embeds — YouTube, Vimeo, Loom, Google Docs, Airtable, Calendly (allowlisted providers). |
| **CTA Button**   | A prominent call-to-action button with a link. |
| **Logo Grid**    | A "trusted by" grid of customer/partner logos. |
| **Form**         | An inline lead-capture form (see [Forms](#12-forms--submissions)). |
| **Contact Card** | One or more named contacts with title, email, phone, and photo. |
| **Banner**       | A highlighted callout strip with emoji, style, and optional link. |
| **Synced Block** | A reference to shared, team-managed content (see [Synced Blocks](#8-synced-blocks)). |
| **Testimonial**  | A pull-quote with author and role. |
| **Metrics**      | A row of headline numbers (value + label). |
| **Spacer**       | Vertical spacing control (sm/md/lg/xl). |

All blocks render on the public page through one server-side pipeline
([`src/lib/pub-html.ts`](../src/lib/pub-html.ts) over the shared block schema in
[`src/lib/pub-nodes.ts`](../src/lib/pub-nodes.ts)): Tiptap JSON → HTML →
DOMPurify, per tab, at request time. The client receives finished HTML, so the
buyer bundle carries no editor schema and the first paint is already fully
themed. Block types the running build doesn't know (e.g. content written on a
newer deploy) are dropped and logged instead of failing the page. Embed URLs
are normalized to their embeddable form (YouTube/Loom share links → `/embed/`)
on render, matching the editor.

---

## 6. Tabs (Multi-Section Pages)

A page can be split into ordered **tabs** (e.g. *Overview · Solution · Pricing ·
Next Steps*), each with its own Tiptap content.

- Reorder via drag-and-drop; rename inline.
- Tab placement (top / side) is part of page theming.
- Buyers' time and views are tracked **per tab** (see Buyer Intelligence).
- Tab count per page is plan-limited (FREE: 3).
- **Deep links** — every tab has a URL anchor derived from its name
  (`/p/acme-renewal#pricing`); switching tabs updates the hash, and a shared
  anchor opens that tab directly (tracked as the first tab view). The tab bar
  follows the WAI-ARIA tabs pattern (roving focus, arrow keys)
  ([`src/lib/tab-anchor.ts`](../src/lib/tab-anchor.ts)).

Models: `Tab`. UI: [`tab-sidebar`](../src/components/editor/tab-sidebar.tsx),
[`tabbed-page-view`](../src/components/tabbed-page-view.tsx).

---

## 7. Templates

Start a page from a pre-built layout instead of a blank canvas.

- **8 built-in templates** (seeded), spanning post-call, proposal, deal-room, and
  onboarding categories — e.g. Call Recap, Business Proposal, Mutual Action Plan,
  Competitor Battle Card, Customer Onboarding, QBR, Executive One-Pager, ROI Case
  Study. See [`prisma/seed.ts`](../prisma/seed.ts).
- **Save as template** — turn any of your pages into a reusable template. Saved
  templates are **scoped to your team** (private to it); built-in templates are
  global.
- **Create from template** — instantiate a new multi-tab page from any template
  your team can access. Tracks a `usageCount` per template.

API: [`/api/templates`](../src/app/api/templates/route.ts),
[`/api/pages/from-template`](../src/app/api/pages/from-template/route.ts).
UI: [`template-picker`](../src/components/template-picker.tsx).

---

## 8. Synced Blocks

Reusable content blocks managed once and embedded across many pages — when the
source changes, every page that references it reflects the update.

- Team-scoped library of named blocks (`SyncedBlock`).
- Insert into any page via the synced-block picker; edit centrally.
- Plan-limited (FREE: 0, PRO: 20, TEAM: unlimited).

API: [`/api/synced-blocks`](../src/app/api/synced-blocks/route.ts). UI:
[`synced-block-library`](../src/components/synced-block-library.tsx),
[`synced-block-picker`](../src/components/editor/synced-block-picker.tsx).

---

## 9. AI Writing & Document Import

Two AI-powered ways to create a page, both using Claude (Haiku).

- **AI Write** ([`/ai`](../src/app/ai/[[...pageId]]/page.tsx),
  [`/api/ai-chat/[pageId]`](../src/app/api/ai-chat/[pageId]/route.ts)) —
  describe the sales page you want in chat. The workspace creates a draft page,
  plans the buyer journey (title, hero eyebrow + subtitle, style, tabs, CTA,
  action plan), builds tabs one at a time, persists generated tab content
  server-side for reload durability, and applies the result through the live
  editor. Existing pages can be edited with the same chat via `/ai/{pageId}`
  (scoped ops incl. `setHero`). Generated forms always get a submittable id
  and embed URLs are normalized; the summary flags a CTA that has no link yet.
- **Document Import** ([`/api/import`](../src/app/api/import/route.ts)) — upload a
  **PDF, DOCX, or PPTX** (≤10 MB); text is extracted server-side
  ([`src/lib/document-parser.ts`](../src/lib/document-parser.ts)) and Claude
  converts it into a structured page.
- Both paths are **rate-limited per user**, **plan-limited**, and governed by
  monthly AI credits. Uploads are guarded against decompression bombs.

UI: [`ai-workspace`](../src/components/ai/ai-workspace.tsx),
[`ai-chat-panel`](../src/components/ai/ai-chat-panel.tsx),
[`import-document-modal`](../src/components/import-document-modal.tsx).

---

## 10. Publishing, Sharing & Access Gates

- **Public pages** — published pages are served at
  [`/p/[slug]`](../src/app/p/[slug]/page.tsx) with a unique, human-readable slug.
  Buyers need **no account** to view.
- **Deal-room layout** — every published page (and the preview and editor,
  which share [`PageShell`](../src/components/page-shell.tsx)) opens on a brand
  hero band derived from the accent with contrast guards
  ([`src/lib/pub-room-color.ts`](../src/lib/pub-room-color.ts)), then:
  - a **"Your contact" card** with the page owner's name, email and avatar and
    a tracked "Email" CTA ([`pub-rep`](../src/components/pub-rep.tsx)); the
    seller can hide it per page (Design → Contact card, `Page.showContact`);
  - when the page has a mutual action plan, **deal-at-a-glance tiles**: next
    step, plan progress and target close
    ([`pub-bento`](../src/components/pub-bento.tsx)), derived by
    [`src/lib/map-summary.ts`](../src/lib/map-summary.ts) and updated live as
    the buyer ticks steps;
  - on phones, a **sticky next-step bar** ([`pub-next-bar`](../src/components/pub-next-bar.tsx));
  - sticky **pill tabs**, or a left rail from 768px up when tab placement is "Left".
- **Share modal** — copy the link, manage publish state, and (Pro+) set a password.
- **Password protection** (Pro+) — gate a page behind a password
  ([`/p/[slug]/password`](../src/app/p/[slug]/password/page.tsx)).
- **Email gate** (`requireEmail`) — require a visitor to enter their email before
  viewing; captured visitors become `PageContact` records.
- **Per-recipient tracking links** — share a page with a specific contact via a
  unique `ref` token so engagement is attributed to a named person
  ([`/api/ref`](../src/app/api/ref/route.ts), `PageContact.refToken`).
- **Preview** ([`/preview/[id]`](../src/app/preview/[id]/page.tsx)) — see the page
  as a buyer would before publishing.
- **Placeholder guard** — publishing a page that still contains unfilled
  placeholders (`[Company Name]`, `[PLACEHOLDER: …]`, `[your@email.com]`) asks
  for confirmation first ([`src/lib/page-placeholders.ts`](../src/lib/page-placeholders.ts)).
- **Dead links** — an unpublished, deleted or renamed page shows a buyer-facing
  "link unavailable" screen ([`/p/[slug]/not-found`](../src/app/p/[slug]/not-found.tsx))
  rather than the app 404.
- The "Powered by Dealbeam" footer badge links back to the marketing site with
  UTM tags (hidden for white-label plans).

---

## 11. Mutual Action Plans

A shared, trackable close plan embedded in a deal page (`MutualActionPlan` +
`MapItem`).

- Ordered checklist items, each with an **owner side** (seller / buyer), owner
  name, optional **due date**, and completion state.
- An overall plan title and target **close date**.
- Drag-to-reorder; buyers can watch progress in real time.
- Buyers see a **dated timeline** (one segment per step, a "today" marker,
  due-soon / overdue states) over the step list; the current step is the
  first open one. Dates are compared as UTC calendar days against the
  server render time, the same instant the tiles above use.

API: [`/api/pages/[id]/map`](../src/app/api/pages/[id]/map/route.ts) and
`/map/items` (seller). Buyers read and tick their items through
[`/p/[slug]/map`](../src/app/p/[slug]/map/route.ts) and `/p/[slug]/map/toggle`,
which apply the page's password/email gates (they live under `/p/` because
that's where the gate cookies are scoped) and only toggle buyer-owned items. Hook: [`src/hooks/use-map.ts`](../src/hooks/use-map.ts). Viewer:
[`map-viewer`](../src/components/map-viewer.tsx).

---

## 12. Forms & Submissions

- **Form block** — embed a lead-capture form directly in a page.
- **Submissions** are stored per page (`FormSubmission`) and surfaced in a
  dashboard at [`/submissions`](../src/app/submissions/page.tsx).
- A page event is recorded on each submission for the activity timeline.

API: [`/api/forms/submit`](../src/app/api/forms/submit/route.ts),
[`/api/forms/submissions`](../src/app/api/forms/submissions/route.ts). UI:
[`published-form`](../src/components/published-form.tsx),
[`submissions-table`](../src/components/submissions-table.tsx).

---

## 13. Analytics & Buyer Intelligence

Two layers of tracking: lightweight page analytics and rich per-buyer intelligence.

### Page Analytics ([`/analytics`](../src/app/analytics/page.tsx))
- **Page views** with duration (`PageView`) and a **views-over-time chart**.
- **True attention time** — duration counts only visible-tab time via a shared
  tracker ([`src/lib/visible-time.ts`](../src/lib/visible-time.ts)); background
  tabs don't accrue. Server writes are monotonic (`GREATEST`), so late or
  out-of-order sends never shrink recorded durations.
- **Page events** (`PageEvent`) — typed interactions (CTA clicks, downloads,
  shares — a `share` event is recorded when a page is shared with contacts).
- Per-page stat cards and a sortable table.
- A non-blocking client tracker
  ([`analytics-tracker`](../src/components/analytics-tracker.tsx)) records views and
  dwell time; write endpoints are rate-limited, only track **published** pages,
  and skip known bots ([`src/lib/bot-detect.ts`](../src/lib/bot-detect.ts)).
  Clicked-link URLs are stored without query strings/fragments (PII hygiene).

### Buyer Intelligence
Deep, identity-aware engagement on published pages:
- **Visitors** (`BuyerVisitor`) — deduped by a visitor hash, with first/last seen,
  session count, a computed **engagement score**, and CTA-clicked /
  pricing-viewed flags. Linked to a named `PageContact` when known.
- **Sessions** (`BuyerSession`) — visible-time duration, return-visit detection,
  per-session engagement score. Sessions resumed within 30 minutes are seeded
  with their accumulated duration/tab state so heartbeats never reset totals.
  Starting a session returns a write token (HMAC of the session id,
  [`buyer-write-token`](../src/lib/buyer-write-token.ts)) that heartbeats, event
  batches and replay chunks must send as `x-buyer-token`, so a known session id
  alone can't be written to. Writes stop once the page is unpublished.
- **Buyer alerts** — one alert vocabulary for every channel
  ([`src/lib/buyer-alerts-format.ts`](../src/lib/buyer-alerts-format.ts), pure +
  tested; dispatch in [`src/lib/buyer-alerts.ts`](../src/lib/buyer-alerts.ts),
  post-response via `after()`):
  - *Engaged view* — once a visit is real (≥10s visible and ≥10s wall-clock, or
    a CTA click), claimed once per session (`BuyerSession.notifiedAt`). Names the
    contact when known, the visit number and the signals so far.
  - *High intent* — a visitor's first CTA click (`BuyerVisitor.ctaAlertedAt`),
    sent even when the session's view alert already went out.
  - *Link forwarded* / *New stakeholder* — see buyer signals below.
  Owner **email** when the page's view notifications are on (`Page.notifyOnView`,
  toggle in the share modal). **Slack** (Settings → Integrations,
  `SlackIntegration`): an incoming-webhook URL per team (team OWNER edits;
  teamless users own theirs) with per-kind toggles (engaged visits /
  high-intent actions / new people; a view alert that carries a first CTA click
  also passes on the high-intent toggle), Block Kit message with an "Open
  analytics" button, "Send test" button. **PRIVATE pages never post to the team
  channel.** Throttles per page per hour: routine view alerts 5 emails / 30
  Slack; key alerts (first CTA, forwarded, new stakeholder) have their own
  budget (30 / 60) so a busy room can't swallow them. Only genuine
  `https://hooks.slack.com/services/…` URLs are accepted (no SSRF), the URL is
  shown masked, and all buyer text is mrkdwn-escaped (a buyer named
  `<!channel>` can't ping a channel).
- **Buyer signals** (`BuyerSignal`) — people the seller didn't know about:
  - `FORWARDED` — a contact's personal (`?ref=`) link opened in a browser that
    hasn't seen the page before while that contact already has a visitor there
    ([`/api/buyer/session`](../src/app/api/buyer/session/route.ts)).
  - `NEW_STAKEHOLDER` — someone new identifies at the email gate (created as a
    `PageContact` with `source = "GATE"`; internal team viewers excluded).
  Both appear in the activity timeline, raise an alert, and feed the daily
  digest and the deal's buying committee.
- **Daily digest** ([`/api/cron/digest`](../src/app/api/cron/digest/route.ts),
  Vercel cron 07:00 UTC in [`vercel.json`](../vercel.json)) — one email per
  seller on days their published pages had buyer activity: per-page visitors
  with intent (hottest first), new people, forwarded links, and engaged buyers
  who just went quiet for 14 days. Skipped entirely on empty days. Pure builder +
  escaped renderer in [`src/lib/digest.ts`](../src/lib/digest.ts) (tested),
  queries in [`src/lib/digest-queries.ts`](../src/lib/digest-queries.ts). Opt
  out in Settings → Notifications (`User.digestEmails`); `User.lastDigestAt`
  claims each send so overlapping cron runs can't double-send; a failed send
  releases the claim. Least-recently-digested users go first, in concurrent
  chunks under a time budget, so a run that stops short never starves the same
  users twice. The endpoint
  requires `Authorization: Bearer $CRON_SECRET` (503 when unset).
- **Per-tab views** (`BuyerTabView`) — which tabs a buyer spent time on.
- **Per-section engagement** — expand any visitor row in the buyer panel to see a
  per-tab breakdown: dwell time, share of total time, view count, and deepest
  scroll reached in that section. Scroll depth is tracked per-section (the
  tracker tags `SCROLL_*` events with the active tab and resets milestones on tab
  switch); aggregation is a pure, tested function
  ([`src/lib/section-engagement.ts`](../src/lib/section-engagement.ts)).
- **Events** (`BuyerEvent`) — granular in-session actions.
- **Engagement scoring & intent** — visitor activity rolls up into an engagement
  score and an intent label via
  [`src/lib/engagement-score.ts`](../src/lib/engagement-score.ts):
  *High Intent* (CTA click, pricing view or 70+), *Warm* (30+), *Cooling*
  (was engaged, quiet 14–30 days) and *Cold* (light, or quiet 30+ days).
  Every input is **derived server-side** from stored rows (tab dwell ≥3s
  validated against the page's real tabs, `CTA_CLICK`/`FILE_DOWNLOAD` events,
  visible time clamped to wall-clock) — the browser's own booleans are ignored
  ([`src/lib/buyer-engagement.ts`](../src/lib/buyer-engagement.ts)). The
  pricing tab is the one the seller marks with the "$" chip in the editor tab
  bar (`Tab.isPricing`), else detected from a multilingual name pattern
  (Pricing / Fiyatlandırma / Investment / Preise …). Every surface counts
  "high intent" with the same `highIntentVisitorWhere()` (active in the last
  14 days).
- **Activity timeline** — a reverse-chronological feed of buyer activity for a page
  ([`/api/buyer/timeline/[pageId]`](../src/app/api/buyer/timeline/[pageId]/route.ts)),
  plus a per-buyer analytics panel.
- **Session replay** — opt-in per page (`Page.recordingEnabled`, toggle in the
  share modal): records DOM + mouse/scroll activity via
  [rrweb](https://github.com/rrweb-io/rrweb)
  ([`session-recorder`](../src/components/session-recorder.tsx), lazy-loaded so
  non-recording pages never download it), all text inputs masked. Chunks flush
  every ~20s to `SessionRecording` rows in Postgres (not Blob — keeps the same
  authenticated-read-only privacy model as the rest of buyer analytics; this
  project's Blob store is public-only). Capped at 120 chunks (~40 min) per
  session. Watch a replay from a visitor's session list in the buyer panel
  ([`session-replay-player`](../src/components/session-replay-player.tsx)).

> Access control: analytics and buyer data follow the page's visibility — team
> members see TEAM pages; PRIVATE-page intelligence is creator-only.

UI: [`buyer-analytics-panel`](../src/components/buyer-analytics-panel.tsx),
[`activity-timeline`](../src/components/activity-timeline.tsx),
[`views-chart`](../src/components/views-chart.tsx).

---

## 14. Deals & Pipeline

A deliberately lightweight deal layer on top of rooms — the first simple place a
no-CRM team's deals live. **Not a CRM**: no custom fields, no automation, no
reporting beyond the open-pipeline total, no external logging or integrations.

- **Deal object** (`Deal`) — name, company, optional value (whole USD), a
  stage, status (open / won / lost with `closedAt`), expected close date, and
  an owner (a team member). Deals are team-visible; delete is owner/team-OWNER
  only ([`src/lib/deal-auth.ts`](../src/lib/deal-auth.ts)).
- **Custom pipeline columns** (`PipelineStage`) — any team member can add,
  rename, reorder, and delete board columns (max 8, min 1; defaults **New →
  Qualified → Proposal → Negotiation** seeded on first use). Deleting a column
  moves its deals to the neighboring one — stated in the confirm, nothing lost.
  **Won/Lost are fixed status columns**, never customizable. Helpers:
  [`src/lib/pipeline-stages.ts`](../src/lib/pipeline-stages.ts); API under
  [`/api/deals/stages`](../src/app/api/deals/stages/route.ts).
- **Pipeline** ([`/deals`](../src/app/deals/page.tsx)) — a drag-and-drop board
  (custom columns plus Won/Lost; dnd-kit) with a list/table alternative,
  warmth/close-date/owner/stage filters, search, and the **total open value**
  as the only aggregate. Cards show company, value, close date, owner, the
  **deal pulse** (see below), and **time in stage** (`stageEnteredAt` — resets
  on stage moves and reopen; no stage-duration history by design).
- **Comments** (`DealComment`) — team-only notes on the deal detail page (never
  buyer-visible). Post + delete your own; the deal owner / team OWNER can
  moderate. No mentions, threads, or edits.
- **Room linking** — a room belongs to at most one deal (`Page.dealId`,
  `SetNull`); a deal can hold many rooms. Link/unlink from the deal page, create
  a deal from a room ("Add to deal…" on the dashboard), or spin up a new room
  from a deal. Both linking and unlinking require edit access on the page as
  well as the deal. Rooms and pages are fully unaffected for users who ignore
  Deals. Rooms the viewer can't open themselves (another member's PRIVATE room)
  surface only their title + engagement summary on the deal — contacts,
  action-plan contents, and room links stay behind the page ACL
  (`canViewLinkedPage` in [`src/lib/deal-auth.ts`](../src/lib/deal-auth.ts)).
- **Deal-level engagement rollup** — the existing buyer intelligence rolled up
  across linked rooms (no new tracking): last buyer activity + an intent label
  reusing `getIntentLabel`/`highIntentVisitorWhere()` (with recency decay) and the **stored**
  visitor scores. Pure fold in
  [`src/lib/deal-engagement.ts`](../src/lib/deal-engagement.ts) (tested), batched
  queries in [`src/lib/deal-queries.ts`](../src/lib/deal-queries.ts). No
  deal-level visitor counts by design (visitors are page-scoped rows).
- **Stakeholders** (`DealStakeholder`) — buyer-side people (name, email,
  optional title), unique per deal+email. Engagement is matched through
  `PageContact` email on linked rooms; room contacts are offered as one-click
  suggestions.
- **Deal detail** ([`/deals/[id]`](../src/app/deals/[id]/page.tsx)) — header
  fields (inline editable), linked rooms with per-room engagement, stakeholders,
  and read-only **mutual action plan** summaries from linked rooms.
- **Buying committee** — who on the buyer side is engaged, silent, or new:
  stakeholders matched to room contacts by email (engaged / not engaged), plus
  engaged room contacts not on the deal ("discovered", flagged when they came in
  through the email gate or a forwarded link), and the anonymous-visitor count.
  Coverage bar "x of y stakeholders engaged". Non-stakeholder contacts only from
  rooms the viewer can open. Pure fold in
  [`src/lib/deal-committee.ts`](../src/lib/deal-committee.ts) (tested).
- **AI deal brief** — "Summarize" on the deal page
  ([`POST /api/deals/[id]/summary`](../src/app/api/deals/[id]/summary/route.ts),
  1 AI credit): a plain-text brief (Where it stands / Momentum / Risks / Next
  steps) built from deal facts — stage age, committee coverage, room engagement,
  overdue action-plan items and the last 14 days of buyer activity
  ([`src/lib/deal-summary.ts`](../src/lib/deal-summary.ts),
  [`src/lib/deal-activity.ts`](../src/lib/deal-activity.ts)). Buyer text is
  fenced as untrusted data in the prompt. One generation per deal at a time
  (`Deal.aiSummaryStartedAt` claim), result cached on `Deal.aiSummary` with the
  rooms it covered (`Deal.aiSummaryRoomIds`): the cached brief is shown only to
  viewers who can open every one of those rooms. The credit is refunded when
  the model call fails or returns nothing. The
  same facts are exposed to assistants by the MCP tool `get_deal_activity`.
- **Plan limits** — open-deal cap enforced atomically
  (`assertCanCreateDealTx` + `dealLockKey` in
  [`src/lib/plan-limits.ts`](../src/lib/plan-limits.ts)); FREE 5 open deals,
  paid unlimited. Closing a deal frees a slot; reopening re-checks the cap.
  Ownership reassignment is restricted to the deal owner or a team OWNER (so a
  member can't self-assign and inherit the owner's delete privilege).

### Contacts & Companies

Canonical buyer-side entities, reachable from the Deals sub-tabs (**Pipeline ·
Contacts · Companies**). They **auto-populate from activity the product already
captures** — no list to maintain by hand:

- **Contacts** (`Contact`, [`/deals/contacts`](../src/app/deals/contacts/page.tsx))
  — name, email (unique per team), role/title, company. Created or enriched
  whenever a room is shared with someone, a visitor clears an email gate, or a
  stakeholder is added to a deal
  (`upsertContactFromActivity` in [`src/lib/contacts.ts`](../src/lib/contacts.ts) —
  fire-safe and merge-safe: it fills blanks and never overwrites curated
  values). The table shows deal participation plus **last activity and intent**,
  matched to the existing buyer intelligence by lowercased email.
- **Companies** (`Company`, [`/deals/companies`](../src/app/deals/companies/page.tsx))
  — name (unique per team), with contact count, open deals, **open value**, and
  warmth rolled up from its deals' rooms. `Deal.companyId` replaces the old
  free-text company string; typing a new name on a deal creates the company.
  Deleting a company keeps its deals and contacts (FK `SetNull`).

Tracking tables (`PageContact`, `BuyerVisitor`) are deliberately **not** rewired
— the canonical layer joins to them by email, so engagement capture is
untouched. No CSV import, dedup-merge UI, or contact/company detail pages yet.

API: [`/api/deals`](../src/app/api/deals/route.ts), `/api/deals/[id]`,
`/api/deals/[id]/rooms`, `/api/deals/[id]/stakeholders`,
`/api/deals/[id]/comments`, `/api/deals/stages`,
[`/api/deals/contacts`](../src/app/api/deals/contacts/route.ts),
[`/api/deals/companies`](../src/app/api/deals/companies/route.ts). UI:
[`src/components/deals/`](../src/components/deals/); queries in
[`deal-queries.ts`](../src/lib/deal-queries.ts) and
[`contact-queries.ts`](../src/lib/contact-queries.ts).

---

## 15. Teams & Collaboration

- **Teams** with two roles: **OWNER** and **MEMBER** (`Team`, `TeamMember`).
- **Email invites** (Pro+) — invite by email with a unique, expiring, single-use
  token (stored hashed, never returned by the API); the invitee must be signed
  in with the **invited, verified email** to accept. A user belongs to one team,
  so the invite page shows what happens to their current one: leaving a shared
  team hands their pages/deals to its owner; a personal workspace with content
  is deleted only after explicit consent; accepting is refused while that
  workspace has a live paid subscription or while they own a team with other
  members ([`team-membership`](../src/lib/team-membership.ts)).
- **Member management** — owners can remove members and manage the roster; seat
  count is plan-limited and enforced atomically on accept. A removed member's
  pages and deals in the team are reassigned to the owner (edit locks
  released), and they lose access to the team's data immediately.
- **Shared resources** — TEAM-visibility pages, the team template library, and
  synced blocks are shared across the team.

API: [`/api/team`](../src/app/api/team/route.ts), `/api/team/invite`,
`/api/team/members`. Settings UI:
[`team-settings`](../src/components/team-settings.tsx). Invite acceptance:
[`/invite/[token]`](../src/app/invite/[token]/page.tsx).

---

## 16. Billing

Stripe-powered subscriptions, owner-gated.

- **Checkout** ([`/api/billing/checkout`](../src/app/api/billing/checkout/route.ts))
  — team owners start a PRO/TEAM subscription via Stripe Checkout.
- **Billing portal** ([`/api/billing/portal`](../src/app/api/billing/portal/route.ts))
  — owners manage payment method, change plan, or cancel.
- **Webhooks** ([`/api/webhooks/stripe`](../src/app/api/webhooks/stripe/route.ts))
  — signature-verified handling of checkout completion, subscription
  updates/cancellation, and payment success/failure; keeps the local
  `Subscription` (plan, status, period) in sync. Fields that moved in Stripe
  API 2025-03-31 (item-level billing periods, `invoice.parent`
  subscription id) are read in either shape
  ([`stripe-fields`](../src/lib/stripe-fields.ts)).
- **Status** ([`/api/billing/status`](../src/app/api/billing/status/route.ts)) and
  in-app [`billing-settings`](../src/components/billing-settings.tsx) /
  [`upgrade-prompt`](../src/components/upgrade-prompt.tsx).

Subscription statuses tracked: `ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELED`,
`INCOMPLETE`, `UNPAID`.

---

## 17. Admin Console

A back-office at [`/admin`](../src/app/admin/page.tsx), gated by a database-backed
`isAdmin` check on every request.

- **Metrics** — platform-wide usage/health figures.
- **Users** — list, edit, delete, and reset passwords.
- **Teams** — list teams and manually adjust subscriptions.
- **Imports** — monitor document-import jobs and retry failures.
- **Impersonation** — sign in as a target user via a short-lived, signed,
  **single-use** token; an impersonation banner is shown throughout the session.
  Admin accounts can't be impersonated; impersonated sessions end after 1 hour
  or as soon as the impersonator loses admin; while impersonating, email and
  password changes, API-key minting, OAuth consent, account deletion and the
  admin console itself are refused
  ([`impersonation-guard`](../src/lib/impersonation-guard.ts)).
- **Audit log** (`AuditLog`, admin tab "Audit log") — append-only trail of
  sign-ins (success, bad password, bad second factor, recovery-code use),
  password/email/MFA changes, API-key and OAuth-app changes, team invites,
  member removal and team edits, Stripe subscription changes, account
  erasure and data export, page/deal deletion, every admin action and each
  retention run. Rows carry actor, team, IP and user agent; secret-looking
  meta keys are redacted. Team owners read their team's rows via
  `GET /api/team/audit-log` ([`audit-log`](../src/lib/audit-log.ts)).
- **MFA required** — the console redirects admins without two-factor
  authentication to Settings to enrol (`requireAdmin`).

API under [`/api/admin/`](../src/app/api/admin/). Helpers:
[`admin-auth`](../src/lib/admin-auth.ts),
[`impersonation`](../src/lib/impersonation.ts).

---

## 18. Marketing Site

Public, statically-rendered marketing pages under
[`src/app/(marketing)/`](../src/app/(marketing)/), styled by
[`marketing.css`](../src/app/(marketing)/marketing.css), independent of the
app-chrome tokens. The look: a warm cream canvas, deep forest-green panels
with one lime accent, white cards with soft shadows and large radii, and the
real product shown in rounded window frames. The greens are taken from the
deal room buyers open, so screenshots and site read as one. Bricolage
Grotesque for headings, Instrument Sans for everything else. Light only.

- **Landing page** — a centred hero with one product window and a view switch
  ([`HeroStage.tsx`](../src/components/marketing/HeroStage.tsx), WAI-ARIA
  tabs: *What your buyer opens* / *What you see*), standing on a green base
  with four product facts read from the code (`HERO_FACTS`). Then: the
  buyer's page (phone capture + what's on it), your analytics on a green
  panel (the counting rules, the score table and the intent labels printed in
  full), alerts, the deal, writing it (editor / AI Write / MCP transcript),
  pricing cards, *What Dealbeam doesn't do yet* (the roadmap below) and
  questions. It closes with a card
  ([`VisitReceipt.tsx`](../src/components/marketing/VisitReceipt.tsx)) that
  scores the reader's own visit in the browser with the product's
  `computeSessionScore` / `getIntentLabel` and `createVisibleTimeTracker`;
  nothing is stored or sent.
- **Features** index (tiles with a screenshot each) + seven detail pages,
  **Pricing** (plan cards, the rows every plan shares, per-seat math, then
  every limit side by side), **Use cases**, **Templates** (`/examples`) and
  the legal pages, built from the shared pieces in
  [`shared.tsx`](../src/components/marketing/shared.tsx) (`PageHero`,
  `SectionHead`, `Shot`, `Plans`, `PlanTable`, `QuestionList`, `Closing`).
- **Screenshots are the product** (WebP in `public/marketing/`), taken from a
  demo workspace; no drawn mock-ups. They are registered once in
  [`shots.ts`](../src/data/marketing/shots.ts); each screen has a phone-width
  capture that [`ArtImage.tsx`](../src/components/marketing/ArtImage.tsx)
  serves under 720px (`<picture>` through the Next image optimizer). The
  assistants feature page shows the connector transcript instead of a
  screen. When a screenshot is replaced, give the file a new name so cached
  copies of the old one aren't served.
- **Style tokens** — `marketing.css` defines the palette (`--bg`, `--forest`,
  `--lime`, `--green`, `--mint`, `--sand`, three ink levels), four radii
  (10 / 16 / 24 / 32px), three shadows, a nine-step spacing scale
  (4 → 96px), text sizes (13 / 15 / 17px plus fluid lead and headings) and
  two button heights (52 / 40px, pill-shaped). New marketing UI uses these
  rather than new values. Resets sit in `:where()` so component rules always
  win.
- **Claims are pinned to the code** —
  [`marketing-claims.test.ts`](../src/lib/__tests__/marketing-claims.test.ts)
  fails when the score weights, intent thresholds, per-tab minimum,
  `PLAN_LIMITS`, MCP tool names/count or seeded template tabs drift from what
  the site prints.
- **Motion** — a short rise on the hero, a cross-fade on the view switch,
  hover lifts, and sections easing in on scroll where the browser supports
  scroll-driven animations (CSS only). All of it is off under
  `prefers-reduced-motion`.
- **SEO / GEO** — `metadataBase` + canonical / OpenGraph / Twitter metadata,
  a generated social card ([`opengraph-image.tsx`](../src/app/(marketing)/opengraph-image.tsx)),
  [`robots.ts`](../src/app/robots.ts), [`sitemap.ts`](../src/app/sitemap.ts),
  [`public/llms.txt`](../public/llms.txt) for AI crawlers, and JSON-LD
  (Organization, WebSite, SoftwareApplication with offers, FAQPage,
  BreadcrumbList) built by the pure helpers in [`src/lib/seo.ts`](../src/lib/seo.ts)
  (tested). The auth middleware allowlists the crawler files.

Content is data-driven from [`src/data/marketing/`](../src/data/marketing/)
and describes **only built features** — the roadmap items below are listed on
the site only as not built.

---

## 19. Security & Platform

- **Multi-tenant authorization** — page access is centralized in
  `checkPageAccess()` (PRIVATE = creator-only; TEAM = members, with edit-locking);
  admin actions re-verify `isAdmin` from the DB.
- **Rate limiting** — Upstash (with an in-memory dev fallback) on auth, uploads,
  AI/import, forms, and analytics write endpoints
  ([`src/lib/rate-limit.ts`](../src/lib/rate-limit.ts)).
- **Atomic plan-limit enforcement** — resource-creation limits are enforced inside
  advisory-locked transactions so concurrent requests can't exceed caps.
- **Input handling** — page HTML sanitized with DOMPurify; uploads are type/size
  validated and guarded against zip decompression bombs.
- **HTTP hardening** — CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, and
  a referrer policy set in [`next.config.mjs`](../next.config.mjs); embeds limited
  to an allowlist of providers.
- **Secrets & billing** — Stripe webhooks are signature-verified; impersonation
  tokens are HMAC-signed, short-lived, and single-use; API keys and OAuth
  tokens are stored hashed and act strictly as their user (see §20).
- **Credential and session revocation** — a password change, reset or admin
  reset revokes every API key and OAuth grant
  ([`src/lib/credential-revocation.ts`](../src/lib/credential-revocation.ts));
  signing out records the session's id so a copied cookie is refused at the
  next 5-minute recheck ([`src/auth.ts`](../src/auth.ts),
  [`src/lib/single-use.ts`](../src/lib/single-use.ts)). Signup answers the same
  way for new and existing addresses and emails the existing owner instead (no
  account enumeration).
- **Sanitizer canary** — DOMPurify's behaviour depends on the DOM it runs in,
  and a DOMPurify ≥ 3.4.7 / happy-dom pairing has been observed to return input
  *unsanitized* while reporting `isSupported`. `renderPubHtml` therefore pushes
  a known-bad fragment through the pipeline once per process
  (`isSanitizerHealthy()` in [`src/lib/pub-html.ts`](../src/lib/pub-html.ts));
  if any dangerous scheme or handler survives, every published page renders
  the safe fallback and the failure is logged. `pub-html.test.ts` pins the
  behaviour. DOMPurify ≥ 3.4.8 needs the `Node.prototype.nodeName` shim in
  `pub-html.ts` under happy-dom (its base getter returns ""). **Do not bump
  `dompurify` or `happy-dom` without running that suite.**
- **Vulnerability disclosure** — `/.well-known/security.txt` (RFC 9116) names
  the security contact; `npm audit` is part of the release checklist
  (production dependencies are kept free of critical/high advisories that
  affect code paths in use; remaining transitive advisories are DoS/ReDoS
  class in build tooling).
- **Data retention** — a daily Vercel cron (`vercel.json`,
  [`/api/cron/retention`](../src/app/api/cron/retention/route.ts), needs
  `CRON_SECRET`) deletes session replays after 90 days, buyer sessions and
  page views/events after 730 days, audit rows after 400 days, OAuth codes 1
  day and tokens 30 days after expiry/revocation, and expired single-use
  tokens ([`retention`](../src/lib/retention.ts)). Customer content stays until
  the customer deletes it.
- **Security CI** — [`.github/workflows/security.yml`](../.github/workflows/security.yml):
  production `npm audit` (fails on high/critical), registry signature check,
  gitleaks over the full history, CodeQL (`security-extended`); weekly
  Dependabot ([`.github/dependabot.yml`](../.github/dependabot.yml)).
- **Compliance** — SOC 2 / ISO 27001 gap analysis, statement of
  applicability, policy drafts, risk register and the organization's action
  plan live in [`docs/compliance/`](compliance/README.md).
- **Account erasure** — `DELETE /api/account` re-checks the password, is
  rate-limited (5/min/user), and deletes only Blob files whose path proves
  ownership (`avatars/{userId}-`, `logos/{pageId}-`, `covers/{pageId}-`,
  `brand-logos/{teamId}-` for teams being erased) — never a URL a user merely
  pasted into a page. JWT sessions re-verify that the user row still exists at
  most every 5 minutes, so an erased account loses access on every device.

Data model: [`prisma/schema.prisma`](../prisma/schema.prisma).

---

## 20. MCP Server & API Keys

AI assistants can work inside a rep's workspace through a
[Model Context Protocol](https://modelcontextprotocol.io) server — full guide in
[`docs/MCP.md`](./MCP.md).

- **Endpoint** `/api/mcp` (Streamable HTTP, stateless JSON) —
  [`src/app/api/mcp/route.ts`](../src/app/api/mcp/route.ts). One server per
  request, bound to the calling user, so it runs on serverless with no session
  store.
- **Works as a connector in claude.ai and ChatGPT** — the app is its own OAuth
  2.1 authorization server ([`src/lib/oauth.ts`](../src/lib/oauth.ts),
  [`oauth-server.ts`](../src/lib/oauth-server.ts)): RFC 8414 / 9728 discovery
  under `/.well-known/`, dynamic client registration, a consent page at
  [`/oauth/authorize`](../src/app/oauth/authorize/page.tsx), PKCE-only code
  exchange and rotating refresh tokens at `/api/oauth/*`. Users paste the
  endpoint URL into the assistant's Connectors settings, sign in, approve, and
  manage grants under *Connected apps* (`OAuthClient` / `OAuthAuthorizationCode`
  / `OAuthToken` models, hashes only).
- **Personal API keys** (Settings → Integrations, `ApiKey` model) — `dbk_…`
  secrets stored only as a SHA-256 hash with a display prefix, shown once,
  revocable, max 10 per user, rate-limited per key; creating one emails the
  owner ([`src/lib/api-keys.ts`](../src/lib/api-keys.ts),
  [`api-keys-settings`](../src/components/api-keys-settings.tsx)). The settings
  tab includes ready-to-paste snippets for Claude Code, Cursor-style JSON
  configs and Claude Desktop (via `mcp-remote`).
- **24 tools** ([`src/lib/mcp/`](../src/lib/mcp/)): workspace orientation,
  recent buyer activity, pages (list/get/analytics/create/add tab/write
  markdown/update settings/share tracked links/action plan), deals
  (list/get/activity/create/update/comment/stakeholder/link page), contacts & companies,
  plus `search` / `fetch` (the pair ChatGPT's connector mode requires).
  Reads carry `readOnlyHint`; results come back as text + `structuredContent`.
- **Markdown in, Tiptap out** —
  [`src/lib/markdown-to-doc.ts`](../src/lib/markdown-to-doc.ts) converts a
  strict markdown subset to editor JSON, then `sanitizeDoc` (the AI composer's
  whitelist) runs on it.
- **Same permissions as the app** — every tool uses the session-free ACL
  variants `checkPageAccessFor` / `checkDealAccessFor` and the shared list
  scopes, and the atomic plan-limit asserts. Not exposed: password protection,
  ownership reassignment, deletes, billing, team management, AI generation.

---

## 21. Privacy & Compliance (GDPR · UK GDPR · KVKK · US state laws)

What exists in the product today, verified against the code. Legal wording
lives in [`src/data/legal/`](../src/data/legal/) and renders at `/legal/*`;
counsel review and the TODO fields in [`entity.ts`](../src/data/legal/entity.ts)
(legal name, address, country, representatives, VERBİS) are required before
launch.

**Roles.** Dealbeam is the controller for account holders and website
visitors, and a processor for the buyers a seller tracks on a shared page.

**Legal pages** ([`documents.ts`](../src/data/legal/documents.ts)): Privacy
Policy (incl. a US state privacy notice at `#us-state-privacy` and a buyer
section at `#buyers`), Terms of Service, Cookies & storage (table generated
from [`cookies.ts`](../src/data/legal/cookies.ts)), Data Processing Addendum
(Art. 28 terms + sub-processor table from
[`subprocessors.ts`](../src/data/legal/subprocessors.ts)), and a Turkish
KVKK Aydınlatma Metni (Art. 10 disclosure + Art. 11 rights + application
procedure). Linked from the marketing footer, the sign-up form, the buyer
page footer, the sitemap and `llms.txt`; allowlisted in the middleware.

**Consent and transparency on buyer pages**
([`buyer-privacy-notice.tsx`](../src/components/buyer-privacy-notice.tsx),
[`src/lib/buyer-consent.ts`](../src/lib/buyer-consent.ts), tested):
- A notice bar tells every reader that the sender sees how the page is read,
  with a link to the buyer section of the policy. Dismissal is remembered per
  page (`db_privacy_notice_{pageId}`).
- **Session replay is opt-in for the buyer.** When a seller enables recording,
  the bar asks "Allow recording / No thanks"; the rrweb recorder mounts only
  after "granted" (`db_replay_consent_{pageId}`), and the tracker re-checks
  on every answer. A **Global Privacy Control** signal is honoured as a
  standing "no" (the question is not asked). rrweb masks all inputs and,
  via `maskTextClass: "sr-mask"`, the personalised "Made for …" / "Hi …" text.
- The `Powered by` footer now carries a **Privacy** link that stays on
  white-label pages.
- YouTube embeds render from `youtube-nocookie.com`; `db_ref_*` cookies are
  `secure` in production.

**Data-subject rights for account holders** (Settings → Account):
- **Export** — `GET /api/account/export` returns a JSON file with profile,
  memberships, pages (tabs, contacts, action plan, submissions, engagement
  counts), deals and comments (Art. 15/20; CCPA right to know).
- **Delete** — `DELETE /api/account` with password + typed `DELETE`
  ([`account-deletion.ts`](../src/lib/account-deletion.ts), tested): erases
  the user and cascades pages, buyer data, recordings, contacts, deals and
  comments; deletes teams where the user is the only member and cancels their
  Stripe subscription first; refuses (409) when the user owns a team with
  other members until ownership is transferred.

**Cookies.** Website and app: strictly necessary (Auth.js session/CSRF) and
functional (theme, view prefs) only → no consent banner. Buyer pages: the
random `db_visitor_id` (hashed with the page id server-side), `db_ref_*` (30
days) for personal links, and the two notice/consent keys. No advertising or
third-party analytics anywhere.

**Known gaps (not yet built)** — flagged for prioritisation:
- Automatic retention covers buyer analytics (2 years), recordings (90
  days), audit rows and expired tokens (§19); form submissions and uploaded
  blobs are still deleted only with their page/contact/account.
- Google Fonts is loaded from `fonts.googleapis.com` at runtime on
  published pages (the website and app self-host); self-hosting the buyer
  fonts would remove that transfer.
- Share emails to buyers carry no unsubscribe header (they are
  transactional, sent on the seller's behalf).
- Rate-limit keys in Upstash use raw IPs / emails (short-lived); hashing
  them would be cleaner.
- Team OWNER transfer is required before an owner can delete their account;
  there is no in-app "transfer ownership" action yet (owners must promote a
  member and demote themselves via team settings).

---

## Roadmap / Not Yet Built

The following are **not implemented** in the current codebase and are not
claimed on the marketing site. Treat them as roadmap/aspirational:

- **CRM sync** (Salesforce, HubSpot) — no integration code exists.
- **Microsoft Teams / Slack app (OAuth)** — Slack alerts use an incoming
  webhook only; no Teams channel, no interactive Slack app.
- **Zapier / public webhooks** — no outbound webhook system.
- **SSO & SCIM provisioning** — auth is email/password (+ optional TOTP) only today.
- **Team-enforced MFA** — owners can't yet require two-factor authentication
  for every member; it is per user (mandatory only for admins).
- **Calendar integrations beyond embeds** — Calendly/Cal.com are supported only as
  iframe embeds, not as booking integrations.
- **Multi-language AI / brand-voice learning** — AI generation is single-pass and
  not yet personalized to per-team "best performing" content.

---

*Generated from a review of the codebase. For the authoritative behavior of any
feature, the linked source files are the source of truth.*
