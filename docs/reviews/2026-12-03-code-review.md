# Code review — 2026-12-03

Static review (code reading only, nothing exercised against a live deployment).
Baseline at review time: `tsc --noEmit` clean, 315/315 vitest passing,
`lint:design` clean. Not covered in this pass: AI/import pipeline, OAuth/MCP,
admin and upload routes.

Status legend: `[ ]` open · `[x]` fixed (add PR link)

## Important

- [ ] **1. Rate limiters share one counter in production.** `rateLimit()` defaults
  the Upstash prefix to `"rl"` (`src/lib/rate-limit.ts:127`), and the key is
  `prefix:IP:window`. 14 limiters (60s window, keyed by IP) share no prefix:
  analytics view/event, buyer session/events/heartbeat, forms submit, page
  password gate, email gate, MAP toggle, signup, forgot/reset password,
  sign-in, nextauth. Effect: the buyer tracker's own requests drain the 5/min
  form-submit budget, so an active buyer can get 429 on submit; worse behind a
  shared office IP. Invisible locally (in-memory fallback keeps one Map per
  limiter). Fix: give every limiter a unique prefix (or make `prefix` required).

- [ ] **2. MAP bypasses password / email gates.** `GET /api/map/[slug]` and
  `POST /api/map/[slug]/toggle` only check `published`
  (`src/app/api/map/[slug]/route.ts:11`). Anyone with the slug can read the
  Mutual Action Plan and toggle buyer items without passing the gate.

- [ ] **3. Email gate accepts any cookie value.** `src/app/p/[slug]/page.tsx:116`
  only checks that a `db_ref_<pageId>` cookie exists; it never validates the
  value against `PageContact.refToken`. `pageId` is already sent to the client
  as a gate prop. (Password gate is fine — HMAC-verified.)

- [ ] **4. Accepting an invite silently deletes the user's old workspace.**
  `src/app/api/team/invite/accept/route.ts:129-143` deletes all pages and deals
  of the personal team; `accept-invite-card.tsx` shows no warning. If the old
  team has an active Stripe subscription, the `Subscription` row cascades away
  but nothing cancels it in Stripe — the user keeps being billed.
  Needs a product decision: warn, migrate pages, or block when subscribed.

## Medium

- [ ] **5. Public write paths ignore publish state.**
  - `forms/submit` accepts submissions for unpublished pages and for a `formId`
    not present on the page (`src/app/api/forms/submit/route.ts:58`).
  - `pages/[id]/gate` writes a `PageContact` for pages that are unpublished or
    have no email gate (`route.ts:64`); the Contacts-book guard above it doesn't
    cover this upsert.

- [ ] **6. Stripe period dates may be stored as 1970.** The webhook reads
  `sub.current_period_start/end` (`src/app/api/webhooks/stripe/route.ts:85`),
  but in the installed SDK (stripe v20.4) these live only on subscription
  items. With `?? 0`, a subscription set to cancel shows "ends Jan 1, 1970".

## Minor

- [ ] 16 route handlers don't use `withErrorHandler` (billing, import, `map/*`,
  `tour`, `ai-chat`, `pages/[id]/auth`, …); `map/toggle` returns 500 on bad JSON.
- [ ] `tabs/[tabId]` PUT doesn't type-check `name` / `content`.
- [ ] `forms/submissions` re-implements `accessiblePageWhere` inline.
- [ ] ESLint warns on hex in `pub-gate.tsx` / `pub-cover.tsx` while
  `lint:design` exempts them — the two linters' exemption lists have drifted.
- [ ] `npm audit`: 28 vulnerabilities (2 critical, 10 high) — not yet triaged
  for runtime reachability.

Suggested order: 1, 2, 3 first (small, buyer-facing). 4 after the product call.

## Other

- [ ] **Migration history can't build a fresh database.**
  `prisma migrate deploy` on an empty Postgres fails at
  `20260730000001_contacts_companies` with `relation "PageContact" does not
  exist` — no migration ever creates `PageContact` (it was presumably
  `db push`-ed in prod). A new environment, staging, or disaster-recovery
  rebuild via `npm run build` would fail. Fix: add a baseline migration that
  creates `PageContact` before that one (or squash/re-baseline).

---

# Security test — 2026-12-03

## SQL injection

Verdict: **no SQL injection found.**

- All DB access goes through Prisma; no other driver (`pg`, `knex`, …) in use.
- No `$queryRawUnsafe` / `$executeRawUnsafe` / `Prisma.raw` outside the
  generated client.
- All 7 raw statements use Prisma's tagged template (parameterized):
  `buyer/session/[sessionId]` (3×), `analytics/view/[viewId]`,
  `app/analytics/page.tsx`, `plan-limits.ts` advisory lock, invite-accept
  advisory lock. Verified against a local Postgres: an injection string bound
  through a tagged `$queryRaw` is treated as a value.
- No user-controlled `orderBy` or dynamic column names (the one computed key in
  `buyer/timeline` is a hardcoded field name).

### Prisma operator injection (related class)

Tested against a local Postgres (Prisma 5.22):
- `findUnique({ where: { token: { not: "" } } })` → `PrismaClientValidationError`
  (unique-field inputs must be scalars). **Safe.**
- `findFirst` / `findMany` / `updateMany` / `count` accept an operator object,
  e.g. `{ id: { not: "" } }` matches every row.

Every request-derived value that reaches a filter query was traced: each one is
either `typeof`-checked (`ai-chat` tabId, deals/rooms `pageId`), validated by
zod (MCP tools), or first goes through a `findUnique`-based ACL check
(`checkPageAccess`) that rejects objects. `map/[slug]/toggle` passes an
unchecked `itemId` to `findFirst`, but it is scoped to that page's MAP and the
following `update` by unique id rejects objects (→ 500, no data impact).

- [ ] Hardening: many routes cast bodies with `as { … }` and never check types
  at runtime; non-string input surfaces as a 500 instead of a 400. Adopt zod
  (already a dependency, used by MCP) for public route bodies.
- [ ] `buyer/session/[sessionId]` PATCH writes `tabViews[].tabId` / `tabName`
  without type or length checks (parameterized, so not SQLi — but unbounded
  strings from an unauthenticated endpoint).
