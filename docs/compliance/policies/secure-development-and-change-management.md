# Secure Development and Change Management Policy

| Field | Value |
|---|---|
| Document ID | POL-03 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Engineering Lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Ensure that changes to the Dealbeam service are designed, built, tested,
reviewed and deployed in a controlled way that preserves security.

## 2. Scope

Application code, infrastructure and vendor configuration, database schema
migrations, dependencies, CI workflows, and the compliance documents in
`docs/compliance/`.

## 3. Roles

| Role | Responsibility |
|---|---|
| Author | Writes the change, tests, describes security impact |
| Reviewer | Independent engineer who approves the PR |
| Engineering Lead | Owns the pipeline, branch protection and emergency changes |
| Security Owner | Reviews security-sensitive changes (see §4.4) |

## 4. Policy statements

### 4.1 Source control

1. All code and configuration that can be kept in git is kept in the GitHub
   repository; production is deployed only from `main`.
2. `main` is protected: pull request required, at least one approving review
   from someone other than the author, required status checks (CI and Security
   workflows) passing, stale approvals dismissed on new commits, no force
   pushes or deletions, administrators included [DECISION].
3. Repository access follows `access-control-policy.md`.

### 4.2 Pipeline (implemented)

| Stage | Control | Evidence |
|---|---|---|
| Pre-commit | lint-staged runs the design-token linter and ESLint on staged files | `.husky/pre-commit` |
| Pre-push | Prisma generate, typecheck, tests | `.husky/pre-push` |
| CI (every PR and push to `main`) | Typecheck, ESLint, design tokens, vitest, `next build`; placeholder DB and secrets, never a real database | `.github/workflows/ci.yml` |
| Security CI | Production `npm audit` failing on high/critical, gitleaks secret scanning, CodeQL | `.github/workflows/security.yml` |
| Dependency updates | Weekly Dependabot PRs for npm and GitHub Actions | `.github/dependabot.yml` |
| Deploy | Vercel builds from git; `npm run build` runs `prisma migrate deploy` before `next build` on **production builds only** (`VERCEL_ENV=production`) or where `PRISMA_MIGRATE_ON_BUILD=1` marks an environment with its own database. Preview builds never migrate the production database | `scripts/build.mjs` |

Local hooks are a convenience; CI is the enforced gate.

### 4.3 Secure coding rules

Mandatory rules (from `CLAUDE.md`, enforced in review):

1. Page and deal authorization only through `checkPageAccess(For)` and
   `checkDealAccess(For)` and the `accessible*Where` scopes; never inline.
2. Route handlers wrap in `withErrorHandler` (`src/lib/api-error.ts`) and
   parse bodies with `safeJson`; validate types and sizes of every field
   (pattern: `src/lib/page-update-input.ts`; zod where available).
3. Database access only through Prisma; no `$queryRawUnsafe` /
   `$executeRawUnsafe`; raw SQL only as tagged templates.
4. Published-page HTML only via `src/lib/pub-html.ts`; never import it into
   client code; do not bump `dompurify` or `happy-dom` without running
   `src/lib/__tests__/pub-html.test.ts`.
5. Resource caps use `withResourceLock` + `assertCanCreate*Tx`
   (`src/lib/plan-limits.ts`).
6. Secrets are stored hashed (SHA-256 for high-entropy tokens, bcrypt for
   passwords) or encrypted (`src/lib/secret-box.ts`); never logged.
7. Uploaded files are identified by content (`src/lib/image-sniff.ts`), not
   client MIME type; Vercel Blob is public and holds public data only.
8. Text from buyers or documents that reaches an LLM is treated as untrusted
   (`src/lib/untrusted.ts`, `ai-usage-and-llm-security.md`).
9. New MCP tools gate through the `*For` ACLs, wrap in `guard()`, and are added
   to `src/lib/__tests__/mcp-server.test.ts`.
10. New embed providers: extend the CSP `frame-src` (`next.config.mjs`) and the
    embed allowlist together.

### 4.4 Security-sensitive changes

The following need review by the Security Owner (or a second designated
reviewer) and a note in the PR describing the security impact: changes to
`src/auth.ts`, `src/lib/*-auth.ts`, `src/lib/mfa.ts`, `src/lib/totp.ts`,
`src/lib/secret-box.ts`, `src/lib/session-policy.ts`, `src/lib/oauth*.ts`,
`src/lib/api-keys.ts`, `src/lib/impersonation*.ts`, `src/lib/pub-html.ts`,
`src/lib/pub-nodes.ts`, `src/lib/safe-css.ts`, `src/lib/mcp/`,
`src/lib/retention.ts`, `next.config.mjs`, `.github/workflows/`, new
dependencies, new subprocessors, and destructive migrations. Enforce with a
`CODEOWNERS` file [DECISION].

### 4.5 Dependencies

New dependencies require a justification in the PR and a check of publisher,
repository, age, download volume and name similarity to popular packages
(typosquatting and AI-hallucinated "slopsquatting"). `package-lock.json` is
committed; CI installs with `npm ci`.

### 4.6 Database migrations

Schema changes are made only through Prisma migrations in `prisma/migrations/`,
reviewed in the PR. Destructive migrations (drop, type change, data rewrite)
require a documented rollback or restore plan and a Neon branch rehearsal.

### 4.7 Testing

Security logic in `src/lib/` has unit tests (e.g. `auth-hardening.test.ts`,
`team-auth.test.ts`, `deal-auth.test.ts`, `oauth.test.ts`, `pub-html.test.ts`,
`ai-output-safety.test.ts`). A change that alters an access rule updates the
corresponding test. No production data is used in development or tests
(`prisma/seed.ts` holds demo data).

### 4.8 Outsourced and AI-assisted development

Contractors follow this policy and sign confidentiality and IP terms. Code
generated with AI coding assistants is treated as untrusted contribution: the
author is accountable, it goes through the same review and CI, and suggested
package names are verified (§4.5). Customer data and production secrets are
never pasted into AI tools that are not approved for that data class
(`ai-usage-and-llm-security.md`).

### 4.9 Environments

Production and preview deployments use separate environment variables and
databases [DECISION: separate Neon project or branch for previews]. Production
secrets are never available to preview builds or forks.

### 4.10 Emergency changes

A fix for an active incident may be merged with post-hoc review: the Incident
Commander approves, CI must still pass, and an independent review is completed
within 2 business days and linked in the incident record.

### 4.11 Security reviews

Significant features get a lightweight threat model in the PR or a design note.
Periodic code security reviews are recorded in `docs/reviews/` with finding
status.

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually and after changes to the pipeline.

## 7. Mapping

ISO/IEC 27001 Annex A 5.8, 8.4, 8.25-8.33. SOC 2 CC8.1, CC5.2, CC7.1.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
