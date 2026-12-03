# Gap analysis: SOC 2 and ISO/IEC 27001:2022

Baseline date: 2026-12-03. Owner: Security Owner [OWNER]. Review: quarterly
until certification.

This is a readiness self-assessment, not an audit result. Status values:

| Status | Meaning |
|---|---|
| `Implemented (code)` | A technical control exists in the repository at the cited path. An auditor still has to test it, and the surrounding process may still need documenting. |
| `Partial` | Some of the requirement is met (in code or in a draft policy); the gap column says what is missing. |
| `Org action` | Organizational work (decision, process, record, contract, vendor evidence). Code cannot satisfy it. `Org action (inherited)` means the control is operated by a supplier and we must collect their report. |
| `N/A — justify` | Not applicable, with the justification given. |

Policy references point to drafts in [`policies/`](policies/), which are not in
force until approved. Paths are relative to the repository root.

---

## (a) SOC 2 — Trust Services Criteria (2017, rev. 2022 points of focus)

### Security — Common Criteria

| ID | Requirement (short) | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| CC1.1 | Commitment to integrity and ethical values | Org action | `policies/acceptable-use.md`, `policies/human-resources-security.md` | Adopt a code of conduct; annual signed acknowledgment by all personnel |
| CC1.2 | Board / oversight body independent of management exercises oversight | Org action | — | Name the oversight body (board or advisor) [DECISION]; minute at least an annual security briefing |
| CC1.3 | Structures, reporting lines, authorities and responsibilities | Partial | `policies/information-security-policy.md` §3 | Appoint Security Owner and Privacy Lead; publish org chart |
| CC1.4 | Attract, develop and retain competent people | Org action | `policies/human-resources-security.md` | Job descriptions with security duties; training records |
| CC1.5 | Hold individuals accountable for internal control | Org action | `policies/human-resources-security.md` (disciplinary) | Include security duties in performance reviews |
| CC2.1 | Obtain/generate relevant, quality information to support controls | Partial | `src/lib/audit-log.ts`, `docs/FEATURES.md`, `prisma/schema.prisma` | Write the SOC 2 system description; maintain asset inventory (`policies/asset-management.md`) |
| CC2.2 | Internal communication of objectives and responsibilities | Partial | `CLAUDE.md`, `docs/`, `policies/` | Publish approved policies; onboarding and annual training with acknowledgment |
| CC2.3 | Communication with external parties | Partial | `SECURITY.md`, `public/.well-known/security.txt`, `src/data/legal/documents.ts` (privacy policy, DPA), `src/data/legal/subprocessors.ts` | Status page; customer security-notification procedure (`policies/incident-response-plan.md`); fill TODOs in `src/data/legal/entity.ts` |
| CC3.1 | Objectives specified clearly enough to identify risks | Org action | `policies/information-security-policy.md` §4.1 | Approve measurable security objectives |
| CC3.2 | Identify and analyze risks to objectives | Partial | `risk-register.md`, `policies/risk-management.md` | Run, review and approve the first formal risk assessment |
| CC3.3 | Consider potential for fraud | Partial | `risk-register.md` R10, R14, R15; `src/lib/admin-auth.ts`; `src/app/api/webhooks/stripe/route.ts` | Add fraud scenarios (billing manipulation, admin subscription edits) to the assessment; review admin audit entries monthly |
| CC3.4 | Identify and assess changes that could impact controls | Org action | `policies/risk-management.md` §4.5 | Operate trigger-based reassessment (new vendor, new data type, major feature) |
| CC4.1 | Ongoing and/or separate evaluations of controls | Partial | `.github/workflows/ci.yml`, `.github/workflows/security.yml`, `docs/reviews/2026-12-03-code-review.md` | Internal audit, third-party penetration test, monthly control checks |
| CC4.2 | Evaluate and communicate deficiencies timely | Partial | `docs/reviews/2026-12-03-code-review.md` (findings with open/fixed status) | Track findings in a ticket system with owner and due date; report to management review |
| CC5.1 | Select and develop control activities that mitigate risk | Partial | This document; `statement-of-applicability.md` | Approve SoA and risk treatment plan |
| CC5.2 | Select and develop general controls over technology | Partial | `.github/workflows/ci.yml`, `src/lib/team-auth.ts`, `next.config.mjs` | Enforce branch protection and MFA on infrastructure accounts (`org-action-plan.md`) |
| CC5.3 | Deploy controls through policies and procedures | Partial | `policies/` (drafts) | Approve policies; write runbooks (deploy, rollback, restore, key rotation, offboarding) |
| CC6.1 | Logical access security software, infrastructure and architecture | Implemented (code) | Tenant ACL `src/lib/team-auth.ts`, `src/lib/deal-auth.ts`; admin `src/lib/admin-auth.ts`; MFA `src/lib/mfa.ts`, `src/lib/totp.ts`; sessions `src/auth.ts`, `src/lib/session-policy.ts`; API keys `src/lib/api-keys.ts`; OAuth `src/lib/oauth.ts`, `src/lib/oauth-server.ts` | Infrastructure side (GitHub, Vercel, Neon, Stripe, Resend, Upstash, Anthropic consoles) needs SSO/MFA and an access inventory |
| CC6.2 | Register and authorize new users; remove access when no longer needed | Partial | App: sign-up + `src/lib/email-verification.ts`; invites with hashed tokens (`TeamInvite.tokenHash` in `prisma/schema.prisma`); member removal reassigns content (`docs/FEATURES.md` §15) | Workforce: onboarding/offboarding checklist, removal within 24 h (`policies/access-control-policy.md`) |
| CC6.3 | Role-based access, least privilege, modification and removal of access | Partial | Team roles OWNER/MEMBER (`src/lib/team-auth.ts` `requireTeamOwner`); OAuth `read`/`write` scopes, read-only fail-closed (`src/lib/mcp/server.ts` `restrictToReadOnly`); impersonated sessions refused admin (`src/lib/admin-auth.ts`) and sensitive actions (`src/lib/impersonation-guard.ts`) | Quarterly review of `isAdmin` users and infrastructure roles; documented role matrix |
| CC6.4 | Restrict physical access to facilities and protected assets | Org action (inherited) | — | Collect Vercel, Neon and AWS SOC 2 Type II reports; no company data centre |
| CC6.5 | Discontinue protections only after data is removed from physical assets | Partial | Data: `src/lib/account-deletion.ts`, `src/lib/retention.ts`; media in data centres inherited | Laptop wipe procedure at disposal (`policies/asset-management.md`) |
| CC6.6 | Logical access measures against threats from outside the system boundary | Implemented (code) | `next.config.mjs` (CSP, HSTS, X-Frame-Options, frame-ancestors, COOP, referrer policy); `src/lib/rate-limit.ts`; sign-in failure limits in `src/auth.ts`; MCP limits `src/app/api/mcp/route.ts`; OAuth limits `src/lib/oauth-http.ts` | CSP still allows `script-src 'unsafe-inline'` (`next.config.mjs`); evaluate nonces. Document Vercel firewall/DDoS settings |
| CC6.7 | Restrict transmission, movement and removal of information | Partial | HSTS (`next.config.mjs`); TLS terminated by Vercel; Neon `sslmode=require` (comment in `prisma/schema.prisma`); share-email confirmation and daily cap (`src/lib/mcp/share-confirm.ts`, `src/lib/page-share.ts`) | Confirm production `DATABASE_URL` uses `sslmode=require`; staff data-transfer rules (`policies/data-classification-and-handling.md`) |
| CC6.8 | Prevent or detect unauthorized or malicious software | Partial | `.github/workflows/security.yml` (npm audit, gitleaks, CodeQL); `.github/dependabot.yml`; `npm ci` from `package-lock.json`; upload sniffing `src/lib/image-sniff.ts`; decompression-bomb guard `src/lib/document-parser.ts` | Endpoint protection and MDM on staff laptops |
| CC7.1 | Detect configuration changes and newly discovered vulnerabilities | Partial | `.github/workflows/security.yml`, `.github/dependabot.yml`, config in git (`next.config.mjs`, `vercel.json`, `prisma/migrations/`) | Vulnerability SLAs tracked (`policies/vulnerability-and-patch-management.md`); baseline of console-only settings (Vercel, Neon) |
| CC7.2 | Monitor components for anomalies indicative of malicious acts | Partial | `src/lib/audit-log.ts` (sign-in success/failure, privileged actions, actor/IP/user agent); sanitizer canary logs (`src/lib/pub-html.ts`); rate limiting | No alerting in code: only `console.error` to Vercel runtime logs. Add log drain with retention and alerts (`policies/logging-and-monitoring.md`) |
| CC7.3 | Evaluate security events to determine whether they are incidents | Org action | `policies/incident-response-plan.md` §5 | Name on-call; operate triage |
| CC7.4 | Respond to identified incidents | Org action | `policies/incident-response-plan.md` | Tabletop exercise; contact list; customer notification templates |
| CC7.5 | Recover from identified incidents | Partial | `policies/backup-and-business-continuity.md`; Vercel deployment rollback; Neon point-in-time restore | Restore test; post-mortem records |
| CC8.1 | Authorize, design, develop, test, approve and implement changes | Partial | GitHub PRs; `.github/workflows/ci.yml` (typecheck, lint, design tokens, tests, build); `.husky/pre-commit`, `.husky/pre-push`; `prisma/migrations/` | Branch protection on `main`: required review, required status checks, no direct push; emergency change procedure (`policies/secure-development-and-change-management.md`) |
| CC9.1 | Risk mitigation for business disruption | Partial | `policies/backup-and-business-continuity.md` | Approve RPO/RTO; BC plan test |
| CC9.2 | Assess and manage vendor and business-partner risk | Partial | `src/data/legal/subprocessors.ts`; `policies/vendor-and-subprocessor-management.md` | Collect SOC 2 / ISO reports and DPAs; annual vendor review |

### Availability

| ID | Requirement (short) | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| A1.1 | Maintain and monitor capacity to meet objectives | Partial | Serverless autoscaling (Vercel); Neon `connection_limit=5` (`prisma/schema.prisma` comment); rate limits `src/lib/rate-limit.ts`; plan limits `src/lib/plan-limits.ts`; AI credits `src/lib/ai-credits.ts` | Define availability target [DECISION]; usage alerts on Vercel, Neon compute/storage, Upstash, Anthropic spend |
| A1.2 | Environmental protections, software, backup and recovery infrastructure | Partial | Neon PITR (window [DECISION]); Vercel immutable deployments; inherited data-centre controls | Document backup configuration; collect vendor reports |
| A1.3 | Test recovery plan procedures | Org action | `policies/backup-and-business-continuity.md` §4.4 | Annual restore test into a Neon branch, with recorded RTO/RPO achieved |

### Confidentiality

| ID | Requirement (short) | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| C1.1 | Identify and maintain confidential information | Partial | `policies/data-classification-and-handling.md`; ACL (`src/lib/team-auth.ts`); hashed secrets (`src/lib/api-keys.ts`, `src/lib/auth-tokens.ts`, `src/lib/oauth-server.ts`); encrypted MFA secrets (`src/lib/secret-box.ts`); replays kept out of public Blob (`docs/FEATURES.md` §13) | Data inventory mapping models in `prisma/schema.prisma` to classes |
| C1.2 | Dispose of confidential information | Implemented (code) | `src/lib/retention.ts`, `src/app/api/cron/retention/route.ts`; `src/lib/account-deletion.ts`; Blob deletion limited to owned paths (`docs/FEATURES.md` §19) | Backups age out only with the Neon PITR window; document. Failed imports keep `Page.importText` (`src/lib/import-processor.ts` clears it on success only) |

### Processing Integrity

| ID | Requirement (short) | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| PI1.1 | Define and communicate processing objectives and data specifications | Partial | `docs/FEATURES.md`, `prisma/schema.prisma` | Define PI objectives (analytics accuracy, billing state sync) if PI is put in scope [DECISION] |
| PI1.2 | Input controls for completeness and accuracy | Implemented (code) | `src/lib/page-update-input.ts`, `src/lib/page-style-validation.ts`, `src/lib/tab-input.ts`, `src/lib/form-submission-validation.ts`, zod schemas on MCP tools (`src/lib/mcp/*-tools.ts`) | Runtime body validation is not yet repo-wide (`docs/reviews/2026-12-03-code-review.md`, "Hardening") |
| PI1.3 | Processing controls | Implemented (code) | Monotonic duration writes (`GREATEST`, `src/lib/visible-time.ts`); atomic plan caps (`withResourceLock` in `src/lib/plan-limits.ts`); atomic AI credit spend (`src/lib/ai-credits.ts`); atomic job claim (`src/lib/import-processor.ts`); Stripe sync (`src/app/api/webhooks/stripe/route.ts`) | Alert on stuck/failed import and AI jobs |
| PI1.4 | Output controls | Implemented (code) | Sanitized published HTML with fail-closed canary (`src/lib/pub-html.ts`); AI output `sanitizeDoc` (`src/lib/ai-page-generation.ts`) | — |
| PI1.5 | Storage of inputs, in-process items and outputs | Partial | Postgres via Prisma; schema changes by migration (`prisma/migrations/`) | Backup integrity checks during restore tests |

### Privacy (criterion level)

Dealbeam is a controller for account-holder and website-visitor data and a
processor for customer content and buyer data (`docs/FEATURES.md` §21). The
Privacy category is recommended for a later report [DECISION].

| ID | Requirement (short) | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| P1 | Notice | Partial | `src/data/legal/documents.ts` (privacy policy, buyer section, KVKK notice); buyer notice bar `src/components/buyer-privacy-notice.tsx` | Counsel review; complete `src/data/legal/entity.ts` TODOs |
| P2 | Choice and consent | Partial | Session replay opt-in and GPC handling `src/lib/buyer-consent.ts` | Other buyer analytics are notice-based, not consent-gated; the seller (controller) owns the lawful basis. State this in the DPA |
| P3 | Collection | Partial | Query strings stripped from tracked URLs, bot filtering `src/lib/bot-detect.ts`, input masking in replay `src/components/session-recorder.tsx` | Data-minimisation review per model |
| P4 | Use, retention and disposal | Implemented (code) | `src/lib/retention.ts`; `src/lib/account-deletion.ts`; `policies/data-retention-and-disposal.md` | Customer-content retention is customer-driven; document |
| P5 | Access | Implemented (code) | `GET /api/account/export` (`src/app/api/account/export/route.ts`) | Buyer requests are routed via the customer (controller); procedure in `policies/privacy-and-data-protection.md` |
| P6 | Disclosure and notification | Partial | `src/data/legal/subprocessors.ts`; DPA in `src/data/legal/documents.ts`; `policies/incident-response-plan.md` §7 | Subprocessor change-notice process; disclosure log |
| P7 | Quality | Partial | Profile editing in Settings (`src/app/api/account/profile/route.ts`) | Correction requests for buyer data via the customer |
| P8 | Monitoring and enforcement | Org action | `privacy@` contact in `public/.well-known/security.txt` | Privacy complaint handling and annual privacy review |

---

## (b) ISO/IEC 27001:2022

### Clauses 4-10 (management system requirements)

| ID | Requirement (short) | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| 4.1 | Understanding the organization and its context (incl. climate change per Amd 1:2024) | Org action | `README.md` | Document internal/external issues (e.g. reliance on a small set of cloud vendors, AI regulation) |
| 4.2 | Needs and expectations of interested parties | Org action | — | List interested parties (customers, buyers, regulators, investors, vendors) and their requirements |
| 4.3 | Scope of the ISMS | Partial | `README.md` "Scope" | Approve scope statement |
| 4.4 | ISMS established, implemented, maintained, improved | Partial | This directory | Operate it (records, reviews) |
| 5.1 | Leadership and commitment | Org action | — | Top management signs the information security policy; allocates resources |
| 5.2 | Information security policy | Partial | `policies/information-security-policy.md` | Approve and communicate |
| 5.3 | Roles, responsibilities and authorities | Partial | `policies/information-security-policy.md` §3 | Appointment letters / RACI |
| 6.1.1 | Actions to address risks and opportunities (general) | Partial | `policies/risk-management.md` | Approve methodology |
| 6.1.2 | Information security risk assessment | Partial | `risk-register.md` | Formal assessment with named risk owners |
| 6.1.3 | Risk treatment and Statement of Applicability | Partial | `risk-register.md`, `statement-of-applicability.md` | Risk owners approve treatment plan and residual risk |
| 6.2 | Information security objectives and planning | Org action | `policies/information-security-policy.md` §4.1 | Measurable objectives with owners and dates |
| 6.3 | Planning of changes to the ISMS | Org action | `policies/risk-management.md` §4.5 | Change procedure for the ISMS itself |
| 7.1 | Resources | Org action | — | Budget for audits, pentest, tooling |
| 7.2 | Competence | Org action | `policies/human-resources-security.md` | Competence records for ISMS roles |
| 7.3 | Awareness | Org action | `policies/human-resources-security.md` §4.3 | Training completion records |
| 7.4 | Communication | Partial | `SECURITY.md`, `public/.well-known/security.txt` | Internal/external communication plan |
| 7.5 | Documented information (create, update, control) | Partial | Git history of `docs/compliance/` | Approval records; version tables kept current |
| 8.1 | Operational planning and control | Partial | `policies/` | Evidence that processes run as planned |
| 8.2 | Information security risk assessment (performed) | Org action | `risk-register.md` | Perform at planned intervals and on change |
| 8.3 | Information security risk treatment (performed) | Org action | `risk-register.md` | Track treatment actions to closure |
| 9.1 | Monitoring, measurement, analysis and evaluation | Org action | — | Define metrics (e.g. vuln SLA adherence, access-review completion, training completion) |
| 9.2 | Internal audit | Org action | — | Annual internal audit by someone independent of the audited area |
| 9.3 | Management review | Org action | — | Annual management review with minutes covering 9.3.2 inputs |
| 10.1 | Continual improvement | Org action | — | Improvement log |
| 10.2 | Nonconformity and corrective action | Partial | `docs/reviews/2026-12-03-code-review.md` (finding tracking) | Corrective-action register with root cause |

### Annex A — 5 Organizational controls

| ID | Control | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| 5.1 | Policies for information security | Partial | `policies/` | Approve, publish, collect acknowledgments |
| 5.2 | Information security roles and responsibilities | Org action | `policies/information-security-policy.md` §3 | Appoint roles |
| 5.3 | Segregation of duties | Partial | Admins cannot impersonate admins (`src/auth.ts`); impersonated sessions get no admin rights (`src/lib/admin-auth.ts`) | Small team: required PR review by someone other than the author; audit log review by a second person |
| 5.4 | Management responsibilities | Org action | — | Management requires staff to follow policies (HR policy, contracts) |
| 5.5 | Contact with authorities | Org action | `policies/incident-response-plan.md` §9 | Maintain list (lead supervisory authority, KVKK Board, law enforcement) |
| 5.6 | Contact with special interest groups | Org action | — | Subscribe to GitHub Security Advisories, Next.js/Vercel, Prisma, Auth.js advisories |
| 5.7 | Threat intelligence | Partial | Dependabot / npm audit / CodeQL feeds (`.github/`) | Define sources and a monthly review |
| 5.8 | Information security in project management | Partial | Security reviews in `docs/reviews/` | Security checklist in PR template and feature specs |
| 5.9 | Inventory of information and other associated assets | Partial | `README.md` scope; `src/data/legal/subprocessors.ts`; `package-lock.json` | Asset register with owners (`policies/asset-management.md`) |
| 5.10 | Acceptable use of information and other associated assets | Org action | `policies/acceptable-use.md` | Approve; acknowledgment |
| 5.11 | Return of assets | Org action | `policies/human-resources-security.md` §4.5 | Offboarding checklist |
| 5.12 | Classification of information | Partial | `policies/data-classification-and-handling.md` | Apply to data inventory |
| 5.13 | Labelling of information | Partial | Schema doc comments mark secrets (e.g. `tokenHash` in `prisma/schema.prisma`) | Label internal documents (header classification) |
| 5.14 | Information transfer | Partial | TLS/HSTS (`next.config.mjs`); MCP share confirmation (`src/lib/mcp/share-confirm.ts`); daily email cap (`src/lib/page-share.ts`) | Staff transfer rules; DPAs cover transfers |
| 5.15 | Access control | Implemented (code) | `src/lib/team-auth.ts`, `src/lib/deal-auth.ts`, `policies/access-control-policy.md` | Approve policy; workforce side |
| 5.16 | Identity management | Partial | One account per email; email verification `src/lib/email-verification.ts` | Workforce identities in the IdP; no shared accounts |
| 5.17 | Authentication information | Implemented (code) | bcrypt cost 12 (`src/app/api/auth/signup/route.ts`); `src/lib/password-policy.ts`; hashed reset/verification tokens `src/lib/auth-tokens.ts`; MFA recovery codes hashed `src/lib/mfa.ts` | Password manager mandatory for staff |
| 5.18 | Access rights | Partial | Invite/remove/role-change audited (`src/lib/audit-log.ts`) | Quarterly access reviews with records |
| 5.19 | Information security in supplier relationships | Partial | `policies/vendor-and-subprocessor-management.md` | Supplier risk tiering |
| 5.20 | Addressing information security within supplier agreements | Org action | — | Executed DPAs / security terms for every subprocessor |
| 5.21 | Managing information security in the ICT supply chain | Partial | `package-lock.json`, `.github/dependabot.yml`, npm audit + gitleaks (`.github/workflows/security.yml`); exact pins for sensitive deps (`dompurify` 3.5.1, `prisma` 5.22.0 in `package.json`) | Pin GitHub Actions to commit SHAs; SBOM per release; review of new dependencies |
| 5.22 | Monitoring, review and change management of supplier services | Org action | — | Annual vendor review; watch vendor status pages and changelogs |
| 5.23 | Information security for use of cloud services | Partial | `policies/vendor-and-subprocessor-management.md` §4.4 | Shared-responsibility matrix per cloud vendor; exit plan |
| 5.24 | Information security incident management planning and preparation | Partial | `policies/incident-response-plan.md` | Approve; name roles |
| 5.25 | Assessment and decision on information security events | Org action | `policies/incident-response-plan.md` §5 | Operate triage |
| 5.26 | Response to information security incidents | Org action | `policies/incident-response-plan.md` §6 | Tabletop |
| 5.27 | Learning from information security incidents | Org action | `policies/incident-response-plan.md` §8 | Post-mortem records |
| 5.28 | Collection of evidence | Partial | Audit log with actor, IP, user agent (`src/lib/audit-log.ts`) | Log retention beyond Vercel defaults; evidence-handling steps |
| 5.29 | Information security during disruption | Org action | `policies/backup-and-business-continuity.md` | Approve BCP |
| 5.30 | ICT readiness for business continuity | Partial | Neon PITR; Vercel rollback | Restore test; RTO/RPO evidence |
| 5.31 | Legal, statutory, regulatory and contractual requirements | Partial | `src/data/legal/` (GDPR, UK GDPR, KVKK, US state notices) | Legal and contractual register |
| 5.32 | Intellectual property rights | Org action | `package.json` dependencies | Dependency licence scan; IP assignment in contracts |
| 5.33 | Protection of records | Partial | Audit log 400-day retention (`src/lib/retention.ts`); git history | Records retention schedule incl. ISMS records |
| 5.34 | Privacy and protection of PII | Partial | `src/app/api/account/export/route.ts`, `src/lib/account-deletion.ts`, `src/lib/buyer-consent.ts`, `policies/privacy-and-data-protection.md` | Records of processing (Art. 30), DPIA for session replay and engagement scoring |
| 5.35 | Independent review of information security | Org action | — | Third-party pentest; external audit |
| 5.36 | Compliance with policies, rules and standards | Org action | — | Internal audit and periodic control checks |
| 5.37 | Documented operating procedures | Partial | `CLAUDE.md` (commands), `docs/` | Runbooks: deploy, rollback, restore, secret rotation, offboarding, incident |

### Annex A — 6 People controls

| ID | Control | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| 6.1 | Screening | Org action | `policies/human-resources-security.md` §4.1 | Background checks where lawful |
| 6.2 | Terms and conditions of employment | Org action | `policies/human-resources-security.md` §4.2 | Security and confidentiality clauses in contracts |
| 6.3 | Information security awareness, education and training | Org action | `policies/human-resources-security.md` §4.3 | Onboarding + annual training; secure-coding training for engineers |
| 6.4 | Disciplinary process | Org action | `policies/human-resources-security.md` §4.6 | Approve |
| 6.5 | Responsibilities after termination or change of employment | Org action | `policies/human-resources-security.md` §4.5 | Exit reminders of ongoing confidentiality |
| 6.6 | Confidentiality or non-disclosure agreements | Org action | — | Signed NDAs for staff and contractors |
| 6.7 | Remote working | Org action | `policies/acceptable-use.md` §4.4 | Approve |
| 6.8 | Information security event reporting | Partial | `SECURITY.md`; `public/.well-known/security.txt` | Internal reporting channel (`#security` / `security@`) |

### Annex A — 7 Physical controls

Dealbeam runs no data centre and no servers of its own. Production compute,
storage and networking sit in Vercel and Neon infrastructure, both of which run
on AWS. Data-centre controls are inherited: collect the current SOC 2 Type II
and/or ISO 27001 certificates of Vercel, Neon (and the AWS reports they
reference), and review their complementary user entity controls (CUECs).
Office-specific controls depend on whether the company operates premises
(default: fully remote, no office holding in-scope assets [DECISION]).

| ID | Control | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| 7.1 | Physical security perimeters | Org action (inherited) | Vendor reports | Collect Vercel/Neon/AWS reports |
| 7.2 | Physical entry | Org action (inherited) | Vendor reports | As 7.1 |
| 7.3 | Securing offices, rooms and facilities | N/A — justify | — | No company premises hold in-scope assets [DECISION]; revisit if an office opens |
| 7.4 | Physical security monitoring | Org action (inherited) | Vendor reports | As 7.1 |
| 7.5 | Protecting against physical and environmental threats | Org action (inherited) | Vendor reports | As 7.1 |
| 7.6 | Working in secure areas | N/A — justify | — | No company-operated secure areas [DECISION] |
| 7.7 | Clear desk and clear screen | Org action | `policies/acceptable-use.md` §4.3 | Screen lock enforced by MDM |
| 7.8 | Equipment siting and protection | Org action (inherited) | Vendor reports; `policies/acceptable-use.md` §4.4 for home working | As 7.1 |
| 7.9 | Security of assets off-premises | Org action | `policies/asset-management.md` | Full-disk encryption, MDM, lost-device procedure |
| 7.10 | Storage media | Org action | `policies/asset-management.md` | No removable media for restricted data; DC media inherited |
| 7.11 | Supporting utilities | Org action (inherited) | Vendor reports | As 7.1 |
| 7.12 | Cabling security | Org action (inherited) | Vendor reports | As 7.1 |
| 7.13 | Equipment maintenance | Org action | Vendor reports; `policies/asset-management.md` | Laptop OS updates enforced by MDM |
| 7.14 | Secure disposal or re-use of equipment | Org action | `policies/asset-management.md` §4.6 | Wipe certificate per disposed laptop; DC disposal inherited |

### Annex A — 8 Technological controls

| ID | Control | Status | Evidence | Gap & next step |
|---|---|---|---|---|
| 8.1 | User endpoint devices | Org action | `policies/asset-management.md`, `policies/acceptable-use.md` | MDM with encryption, screen lock, OS updates |
| 8.2 | Privileged access rights | Partial | `isAdmin` re-read from DB (`src/lib/admin-auth.ts`); MFA required for admin console (`src/lib/mfa.ts`); impersonation: 5-min HMAC single-use token, 1-h session, admin targets refused (`src/lib/impersonation.ts`, `src/lib/impersonation-guard.ts`, `src/auth.ts`); admin actions audited | Inventory of infrastructure admins (Vercel, Neon, GitHub, Stripe); quarterly review |
| 8.3 | Information access restriction | Implemented (code) | `checkPageAccessFor`, `accessiblePageWhere` (`src/lib/team-auth.ts`); `checkDealAccessFor`, `accessibleDealWhere`, `canViewLinkedPage`, `sameTenant` (`src/lib/deal-auth.ts`); buyer write tokens (`src/lib/buyer-write-token.ts`); page gates (`src/lib/page-gate.ts`) | Keep `src/lib/__tests__/team-auth.test.ts` and `deal-auth.test.ts` current with every new route |
| 8.4 | Access to source code | Partial | GitHub repository | Private repo, SSO/MFA, branch protection, least-privilege roles, CODEOWNERS |
| 8.5 | Secure authentication | Implemented (code) | TOTP MFA with replay protection (`src/lib/totp.ts`, `src/lib/mfa.ts`, `src/app/api/account/mfa/route.ts`); failure-only sign-in limits and dummy bcrypt compare (`src/auth.ts`); session idle/absolute limits (`src/lib/session-policy.ts`); `sessionVersion` revocation (`src/auth.ts`); OAuth PKCE S256 (`src/lib/oauth.ts`) | MFA is optional for non-admin users; decide whether to require it for team owners [DECISION]. Workforce MFA on all vendor consoles |
| 8.6 | Capacity management | Partial | `src/lib/rate-limit.ts`, `src/lib/plan-limits.ts`, `src/lib/ai-credits.ts` | Usage/spend alerts on vendors |
| 8.7 | Protection against malware | Partial | Magic-byte sniffing (`src/lib/image-sniff.ts`); 10 MB cap and decompression-bomb guard (`src/app/api/import/route.ts`, `src/lib/document-parser.ts`) | Endpoint protection on staff devices |
| 8.8 | Management of technical vulnerabilities | Partial | `.github/workflows/security.yml`, `.github/dependabot.yml`; production `npm audit` clean on 2026-12-03 | SLA tracking; annual third-party pentest |
| 8.9 | Configuration management | Partial | `next.config.mjs`, `vercel.json`, `prisma/schema.prisma` in git | Record console-only settings (Vercel env/protection, Neon roles/IP allow, Stripe webhook config) as a baseline; review quarterly |
| 8.10 | Information deletion | Implemented (code) | `src/lib/retention.ts`, `src/app/api/cron/retention/route.ts`, `src/lib/account-deletion.ts` | See C1.2 notes |
| 8.11 | Data masking | Implemented (code) | Replay masks all inputs + personalised text (`src/components/session-recorder.tsx`); API keys shown by prefix only (`src/lib/api-keys.ts`); clicked-link query strings dropped (`docs/FEATURES.md` §13) | Avoid PII in application logs |
| 8.12 | Data leakage prevention | Partial | MCP new-recipient confirmation (`src/lib/mcp/share-confirm.ts`); 200 share emails/user/day (`src/lib/page-share.ts`); read-only OAuth scope (`src/lib/mcp/server.ts`); generic MCP errors (`src/lib/mcp/util.ts`); no private data in public Blob | Staff-side DLP (no customer data in personal tools) |
| 8.13 | Information backup | Partial | Neon PITR (retention [DECISION]) | Restore test; consider periodic logical dump to separate account [DECISION] |
| 8.14 | Redundancy of information processing facilities | Partial | Vercel multi-region edge (inherited) | Neon runs in one region; decide on read replica / cross-region recovery [DECISION] |
| 8.15 | Logging | Partial | `src/lib/audit-log.ts`; admin "Audit log" tab; `GET /api/team/audit-log` | Platform logs depend on Vercel retention; add log drain |
| 8.16 | Monitoring activities | Org action | — | Alerts on auth-failure spikes, 5xx rate, sanitizer canary failure, cron failure |
| 8.17 | Clock synchronization | Org action (inherited) | DB-side timestamps (`@default(now())` in `prisma/schema.prisma`) | Vendor NTP inherited; note in SoA |
| 8.18 | Use of privileged utility programs | Partial | No shell access to production (serverless) | Restrict `prisma studio` / direct DB credentials to named admins; log use |
| 8.19 | Installation of software on operational systems | Partial | Deployments built by Vercel from git with `npm ci` and `package-lock.json` | Restrict who can deploy to production; no manual deploys outside git |
| 8.20 | Networks security | Partial | Vercel edge (inherited); Neon TLS | Neon IP allowlist / private networking where plan allows [DECISION] |
| 8.21 | Security of network services | Partial | HSTS, TLS (`next.config.mjs`); vendor-managed | Collect vendor reports |
| 8.22 | Segregation of networks | Partial | Separate Vercel environments (production/preview) | Separate Neon project or branch for non-production; preview must never hold production secrets |
| 8.23 | Web filtering | Org action | — | Browser safe-browsing / DNS filtering on managed laptops [DECISION] |
| 8.24 | Use of cryptography | Implemented (code) | AES-256-GCM MFA secrets (`src/lib/secret-box.ts`); SHA-256 hashed tokens/keys; bcrypt; HMAC-signed tokens (`src/lib/impersonation.ts`, `src/lib/buyer-write-token.ts`, `src/lib/mcp/share-confirm.ts`, `src/lib/page-gate.ts`); TLS | Key rotation procedure (`policies/encryption-and-key-management.md`) |
| 8.25 | Secure development life cycle | Partial | `policies/secure-development-and-change-management.md`; CI; `docs/reviews/` | Approve; threat-model significant features |
| 8.26 | Application security requirements | Partial | Rules in `CLAUDE.md` (central ACL, `withErrorHandler`, sanitization, atomic limits) | Security requirements checklist in PR template |
| 8.27 | Secure system architecture and engineering principles | Implemented (code) | Server-only published-page rendering (`src/lib/pub-html.ts`); centralized ACL; stateless MCP bound to principal (`src/lib/mcp/server.ts`) | Architecture and data-flow diagram for the system description |
| 8.28 | Secure coding | Implemented (code) | TypeScript strict, ESLint, Prisma parameterized queries (no `$queryRawUnsafe`), CodeQL (`.github/workflows/security.yml`) | Secure-coding training records |
| 8.29 | Security testing in development and acceptance | Partial | Security unit tests (`src/lib/__tests__/auth-hardening.test.ts`, `team-auth.test.ts`, `deal-auth.test.ts`, `oauth.test.ts`, `pub-html.test.ts`, `ai-output-safety.test.ts`, `untrusted.test.ts`); CodeQL | Third-party pentest; DAST optional |
| 8.30 | Outsourced development | Org action | `policies/secure-development-and-change-management.md` §4.8 | Contractor terms; AI coding assistant rules |
| 8.31 | Separation of development, test and production environments | Partial | CI uses placeholder DB and secrets (`.github/workflows/ci.yml`) | Document env separation in Vercel/Neon; no production data in dev |
| 8.32 | Change management | Partial | PR + CI + migrations | Branch protection; approval evidence |
| 8.33 | Test information | Partial | Seed/demo data (`prisma/seed.ts`); tests mock Prisma (`src/lib/__tests__/mcp-server.test.ts`) | Rule: no production data in test; anonymise if ever needed |
| 8.34 | Protection of information systems during audit testing | Org action | — | Pentest rules of engagement; read-only auditor access |

---

## Summary of the largest gaps

1. **Governance not yet operating:** no appointed Security Owner, approved
   policies, risk assessment, internal audit or management review.
2. **Infrastructure identity:** MFA/SSO and access inventory on GitHub, Vercel,
   Neon, Stripe, Resend, Upstash, Anthropic and the email domain are not
   evidenced; branch protection on `main` is not evidenced.
3. **Detection:** no alerting or log retention beyond Vercel defaults.
4. **Resilience evidence:** Neon PITR window, RPO/RTO and a restore test are
   undocumented.
5. **Vendor evidence:** SOC 2 / ISO reports and DPAs not collected.
6. **People controls:** training, screening, NDAs, offboarding records.
7. **Email sender:** outbound mail is sent from `onboarding@resend.dev`
   (`EMAIL_FROM` in `src/lib/constants.ts`), Resend's shared onboarding domain,
   not a company domain with SPF/DKIM/DMARC. Move to a verified domain before
   production use.
