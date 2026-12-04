# Dealbeam compliance documentation

This directory holds the information security management system (ISMS)
documentation set used to prepare Dealbeam for:

- a **SOC 2 Type II** examination against the AICPA Trust Services Criteria
  (2017, with the revised 2022 points of focus), and
- **ISO/IEC 27001:2022** certification.

## Status statement

**Dealbeam is not SOC 2 attested and not ISO/IEC 27001 certified.** This set is
a readiness baseline, not evidence of compliance. Specifically:

- A SOC 2 report can only be issued by an independent licensed CPA firm after
  it has tested the controls (Type I: design at a point in time; Type II:
  operating effectiveness over an observation window, typically 3-12 months).
- ISO/IEC 27001 certification can only be granted by an accredited
  certification body after a Stage 1 (documentation) and Stage 2
  (implementation) audit, followed by annual surveillance audits.
- The policies in `policies/` are **drafts**. They take effect only once the
  named owner approves them and the organization actually operates them.
- Many required controls are organizational (governance, HR, vendor management,
  training, access reviews, incident drills). Code cannot provide these; they
  are tracked in [`org-action-plan.md`](org-action-plan.md).

Placeholders: `[OWNER]`, `[DATE]`, `[DOMAIN]` must be filled in. Items marked
`[DECISION]` are defaults proposed here that management must confirm or change.

## Scope

**In-scope system ("the Dealbeam service")**

| Component | Description | Evidence |
|---|---|---|
| Application | Next.js 15 App Router app: authenticated app (dashboard, editor, deals, analytics, settings), admin console, public buyer pages (`/p/[slug]`), REST API (`src/app/api/`), MCP server (`/api/mcp`), OAuth 2.1 authorization server | `src/`, `docs/FEATURES.md`, `docs/MCP.md` |
| Hosting / compute | Vercel (serverless functions, edge network, cron) | `next.config.mjs`, `vercel.json` |
| Database | PostgreSQL on Neon, accessed only through Prisma 5 | `prisma/schema.prisma`, `prisma/migrations/` |
| File storage | Vercel Blob, public-read; images only (avatars, logos, covers) | `src/app/api/account/avatar/route.ts`, `src/app/api/pages/[id]/logo/route.ts`, `src/app/api/pages/[id]/cover/route.ts`, `src/app/api/team/brand/logo/route.ts` |
| Rate limiting | Upstash Redis | `src/lib/rate-limit.ts` |
| Email | Resend (transactional) | `src/lib/email.ts` |
| Billing | Stripe (Checkout, Billing Portal, webhooks) | `src/lib/stripe.ts`, `src/app/api/webhooks/stripe/route.ts` |
| AI | Anthropic Claude API (AI Write, document import) | `src/lib/ai-page-generation.ts`, `src/lib/import-processor.ts` |
| Source / CI | GitHub repository, GitHub Actions, Dependabot | `.github/workflows/ci.yml`, `.github/workflows/security.yml`, `.github/dependabot.yml` |

**In-scope organization:** all personnel and contractors with access to the
above, the corporate identity provider and email (`[DECISION]` Google
Workspace), and endpoints used to administer production.

**Out of scope (default, `[DECISION]`):** the marketing site content
(`src/app/(marketing)/`) except where it shares the production deployment;
customers' own AI assistants connected through MCP/OAuth (the customer's
choice and the customer's processor); embedded third-party content a seller
places on a page (YouTube, Vimeo, Loom, Google Docs, Airtable, Calendly).

**Proposed SOC 2 categories (`[DECISION]`):** Security (required), Availability,
Confidentiality. Processing Integrity and Privacy are mapped in the gap analysis
but recommended for a later report.

## How to use this set

| Document | Use it to |
|---|---|
| [`gap-analysis.md`](gap-analysis.md) | See, per SOC 2 criterion and ISO 27001 clause/control, what exists, where the evidence is, and what is missing |
| [`statement-of-applicability.md`](statement-of-applicability.md) | Draft ISO 27001 SoA (clause 6.1.3 d) for the 93 Annex A controls |
| [`risk-register.md`](risk-register.md) | Seeded risk register; basis for the risk assessment (ISO 6.1.2, SOC 2 CC3) |
| [`org-action-plan.md`](org-action-plan.md) | Phased plan of organizational work up to the audits, plus the evidence auditors will request |
| [`policies/`](policies/) | Policy drafts to approve, publish to staff, and operate |
| [`../../SECURITY.md`](../../SECURITY.md) | Public vulnerability disclosure policy |

Policies:

| Policy | ISO 27001 Annex A focus | SOC 2 focus |
|---|---|---|
| [Information security policy](policies/information-security-policy.md) | 5.1-5.4, 5.31, 5.35-5.37 | CC1, CC2, CC5 |
| [Access control](policies/access-control-policy.md) | 5.15-5.18, 8.2-8.5 | CC6.1-CC6.3 |
| [Secure development and change management](policies/secure-development-and-change-management.md) | 8.4, 8.25-8.33 | CC8.1, CC7.1 |
| [Vulnerability and patch management](policies/vulnerability-and-patch-management.md) | 8.8, 8.7, 8.19 | CC7.1, CC6.8 |
| [Logging and monitoring](policies/logging-and-monitoring.md) | 8.15-8.17 | CC7.2, CC7.3 |
| [Incident response plan](policies/incident-response-plan.md) | 5.24-5.28, 6.8 | CC7.3-CC7.5 |
| [Data classification and handling](policies/data-classification-and-handling.md) | 5.12-5.14, 8.11, 8.12 | C1.1 |
| [Data retention and disposal](policies/data-retention-and-disposal.md) | 5.33, 8.10 | C1.2, P4 |
| [Encryption and key management](policies/encryption-and-key-management.md) | 8.24 | CC6.1, CC6.7 |
| [Backup and business continuity](policies/backup-and-business-continuity.md) | 5.29, 5.30, 8.13, 8.14 | A1.2, A1.3, CC9.1 |
| [Vendor and subprocessor management](policies/vendor-and-subprocessor-management.md) | 5.19-5.23 | CC9.2 |
| [Risk management](policies/risk-management.md) | Clause 6.1, 8.2, 8.3 | CC3 |
| [Asset management](policies/asset-management.md) | 5.9-5.11, 7.9, 7.10, 7.14, 8.1 | CC6.1, CC6.5 |
| [Human resources security](policies/human-resources-security.md) | 6.1-6.7 | CC1.4, CC1.5, CC2.2 |
| [Acceptable use](policies/acceptable-use.md) | 5.10, 6.7, 7.7, 8.1 | CC1.1, CC2.2 |
| [Privacy and data protection](policies/privacy-and-data-protection.md) | 5.34, 5.31 | P1-P8, C1 |
| [AI usage and LLM security](policies/ai-usage-and-llm-security.md) | 5.23, 8.26-8.28 | CC6.6, CC7.2, CC9.2 |

Conventions:

- File paths are relative to the repository root unless they are links.
- "Implemented (code)" means the control exists in the repository at the cited
  path. It does not mean it has been tested by an auditor, and most SOC 2
  criteria also need a documented, operated process around the code.
- Evidence that lives outside the repository (vendor reports, tickets, HR
  records, screenshots of console settings) is listed in
  [`org-action-plan.md`](org-action-plan.md#evidence-an-auditor-will-ask-for).

## Maintenance cadence

| Activity | Frequency | Owner |
|---|---|---|
| Review and re-approve every policy | Annually, and after any major change to the system or organization | Security Owner [OWNER] |
| Update the risk register | Quarterly; full risk assessment annually | Security Owner [OWNER] |
| Update gap analysis and SoA | Quarterly until certification; then annually and after each audit | Security Owner [OWNER] |
| Subprocessor list review | Quarterly, and before adding a vendor | Security Owner [OWNER] / Privacy Lead [OWNER] |
| Access reviews | Quarterly | Security Owner [OWNER] |
| Internal audit (ISO 9.2) | Annually, before the certification / surveillance audit | Independent internal auditor [OWNER] |
| Management review (ISO 9.3) | Annually, and after each external audit | Top management [OWNER] |
| Re-verify every code citation in this directory | With every release that touches a cited file, and at least quarterly | Engineering Lead [OWNER] |

Changes to these documents go through the same pull-request process as code
(see [secure development policy](policies/secure-development-and-change-management.md));
the git history is the document change log.

| Version | Date | Author | Change |
|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft |
