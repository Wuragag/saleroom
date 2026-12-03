# Organizational action plan

What the organization (not the code) must do to reach a SOC 2 Type II report and
ISO/IEC 27001:2022 certification. Dates are relative to the start date
[DATE]. Owners are placeholders until the Security Owner is appointed.

Code-side gaps that remain are listed at the end so they are tracked in the
same plan.

## Phase 0-30 days: foundations

| # | Action | Output / evidence | Owner |
|---|---|---|---|
| 0.1 | Appoint a **Security Owner / ISMS Manager** and a Privacy Lead; decide whether a DPO is legally required | Appointment record; RACI in `policies/information-security-policy.md` §3 | CEO [OWNER] |
| 0.2 | Confirm ISMS scope and SOC 2 categories (Security + Availability + Confidentiality proposed) | Signed scope statement (`README.md`) | CEO, Security Owner |
| 0.3 | Resolve every `[DECISION]` marker in `docs/compliance/` | Decision log | Security Owner |
| 0.4 | **Enforce MFA and SSO** on GitHub, Vercel, Neon, Stripe, Resend, Upstash, Anthropic, domain registrar/DNS and Google Workspace [DECISION]; phishing-resistant factors for admins; remove unused accounts | Screenshots / exports of MFA enforcement settings | Engineering Lead |
| 0.5 | **Branch protection on `main`**: PR required, >= 1 approving review by non-author, required status checks (CI + Security workflows), dismiss stale approvals, no force push, include admins; add `CODEOWNERS` for security-sensitive paths | GitHub ruleset export | Engineering Lead |
| 0.6 | Restrict production env vars and Neon production credentials to named admins; set `MFA_ENCRYPTION_KEY` and `CRON_SECRET` in production | Access list; Vercel env screenshot (names only) | Engineering Lead |
| 0.7 | Move outbound email from `onboarding@resend.dev` to a verified company domain with SPF, DKIM, DMARC | DNS records; Resend domain status | Engineering Lead |
| 0.8 | Build the **asset inventory** (systems, vendors, data stores, devices) | Asset register (`policies/asset-management.md`) | Security Owner |
| 0.9 | Request vendor assurance packages and sign DPAs (see table below) | Vendor evidence folder | Security Owner |
| 0.10 | Publish `SECURITY.md`; align `public/.well-known/security.txt` (contact, Policy URL, Expires) | Live URLs | Engineering Lead |
| 0.11 | Decide whether to use a compliance automation platform (Vanta, Drata, Secureframe; optional) | Decision record; if yes, platform connected to GitHub, Vercel, IdP, MDM | CEO, Security Owner |

## Phase 30-90 days: design and operate the controls

| # | Action | Output / evidence | Owner |
|---|---|---|---|
| 1.1 | **Approve policies** in `policies/`; publish; collect acknowledgments from all personnel | Signed approvals; acknowledgment records | CEO, Security Owner |
| 1.2 | **Risk assessment** using `policies/risk-management.md`; risk owners accept residual risk; approve the SoA | Approved `risk-register.md`, treatment plan, `statement-of-applicability.md` | Security Owner, CEO |
| 1.3 | **Security awareness training** for everyone; secure-coding training for engineers | Completion records | Security Owner |
| 1.4 | **Background checks** for staff with production access (where lawful); NDAs and security clauses in all contracts | HR records (status only) | People lead [OWNER] |
| 1.5 | Joiner/mover/leaver checklists; offboarding within 24 h | Completed checklists | People lead, Security Owner |
| 1.6 | First **quarterly access review** (all in-scope systems incl. `isAdmin` users) | Review record with changes | Security Owner |
| 1.7 | MDM on all laptops (encryption, screen lock, updates, endpoint protection) | MDM compliance report | Engineering Lead |
| 1.8 | Log drain with 12-month retention; alerts from `policies/logging-and-monitoring.md` §4.6; on-call rota | Alert configuration; test alert record | Engineering Lead |
| 1.9 | Document Neon PITR window; write restore, rollback and secret-rotation runbooks; **restore test** | Restore test record with achieved RPO/RTO | Engineering Lead |
| 1.10 | **BC/DR plan** approved (`policies/backup-and-business-continuity.md`) | Approved plan | CEO |
| 1.11 | **Incident response tabletop** | Exercise report and actions | Security Owner |
| 1.12 | Vulnerability tracking with SLAs (`policies/vulnerability-and-patch-management.md`); monthly report | Tracker export | Engineering Lead |
| 1.13 | Records of processing, DPIAs (session replay, engagement scoring, AI import), counsel review of `src/data/legal/` and completion of `entity.ts` | RoPA, DPIAs, counsel sign-off | Privacy Lead |
| 1.14 | Configuration baseline for console-only settings (Vercel, Neon, Stripe webhooks, Upstash, Resend) | Baseline document, reviewed quarterly | Engineering Lead |
| 1.15 | Public status page | URL | Engineering Lead |

## Phase 90-180 days: assurance and readiness

| # | Action | Output / evidence | Owner |
|---|---|---|---|
| 2.1 | **Third-party penetration test** (web app, API, OAuth/MCP, tenant isolation, LLM prompt injection); fix findings within SLA; retest | Report, remediation evidence, retest letter | Security Owner |
| 2.2 | Second quarterly access review; quarterly risk-register update | Records | Security Owner |
| 2.3 | Annual vendor review completed for Tier 1/2 vendors | Vendor review records | Security Owner |
| 2.4 | **Internal audit** (ISO 9.2) by someone independent of the audited area (external consultant if needed) | Internal audit report, nonconformities | Internal auditor [OWNER] |
| 2.5 | **Management review** (ISO 9.3) covering all 9.3.2 inputs | Minutes with decisions | CEO |
| 2.6 | Corrective actions from 2.1, 2.4, 2.5 tracked to closure | Corrective-action register | Security Owner |
| 2.7 | Write the SOC 2 system description (services, infrastructure, software, people, data, processes, CUECs, subservice organizations) | Draft system description | Security Owner |
| 2.8 | **Auditor selection**: CPA firm for SOC 2 (licensed, independent of any readiness consultant); accredited certification body for ISO 27001 (check accreditation by e.g. UKAS, ANAB, DAkkS, TÜRKAK) | Engagement letters | CEO |
| 2.9 | Optional readiness assessment by the auditor or a consultant | Readiness report | Security Owner |

## Audit phase

| Step | Description | Typical timing |
|---|---|---|
| SOC 2 Type I | Auditor tests design of controls at a point in time | After 2.1-2.8; fieldwork 2-6 weeks |
| SOC 2 Type II observation window | Controls must operate and leave evidence continuously; first window commonly 3-6 months, later reports 12 months [DECISION] | Starts when controls are operating, ideally right after Type I |
| SOC 2 Type II report | Auditor tests operating effectiveness over the window | Fieldwork after the window closes; report a few weeks later |
| ISO 27001 Stage 1 | Documentation and readiness review (scope, SoA, risk assessment, policies, internal audit, management review) | Once the ISMS has run long enough to show records (commonly about 3 months) |
| ISO 27001 Stage 2 | Implementation audit; certification decision if no major nonconformities | Weeks after Stage 1, once Stage 1 findings are addressed |
| Surveillance / recertification | ISO surveillance audits in years 2 and 3, recertification in year 3; SOC 2 Type II annually | Ongoing |

Neither outcome is guaranteed; exceptions in a SOC 2 report or nonconformities
in an ISO audit are possible and must be remediated.

## Vendor evidence to collect

| Vendor | Request | Notes |
|---|---|---|
| Vercel | SOC 2 Type II, ISO 27001 certificate, DPA, pentest summary, CUEC list | Inherited physical/hosting controls (7.x, CC6.4) |
| Neon | SOC 2 Type II, ISO 27001 certificate, DPA, backup/PITR documentation | Inherited database/backup controls |
| AWS | SOC 2 / ISO reports referenced by Vercel and Neon (via AWS Artifact if needed) | Subservice organization of Vercel and Neon |
| Stripe | SOC 2 Type II, PCI DSS Attestation of Compliance, DPA | Card data scope delegated to Stripe |
| Resend | SOC 2 Type II report or security questionnaire, DPA | Email content includes links and names |
| Upstash | SOC 2 Type II report, DPA | IP/email counters |
| Anthropic | SOC 2 Type II, ISO 27001 / ISO 42001 certificates, DPA, commercial terms on training and data retention | See `policies/ai-usage-and-llm-security.md` §4.1 |
| GitHub | SOC 2 Type II, DPA | Source and CI |
| Google Workspace (or chosen IdP) | SOC 2 / ISO, DPA | Corporate identity |

## Evidence an auditor will ask for

| Evidence | Where it comes from |
|---|---|
| Approved policies with version history and staff acknowledgments | `docs/compliance/policies/` + approval records + HR/compliance platform |
| Org chart, role appointments, job descriptions | HR |
| Risk assessment, risk register, treatment plan, SoA | `risk-register.md`, `statement-of-applicability.md` with approvals |
| System description and data-flow / architecture diagram | To be written (2.7) |
| Asset and vendor inventory | Asset register; `src/data/legal/subprocessors.ts` |
| Vendor SOC 2 / ISO reports, DPAs, annual vendor reviews | Vendor evidence folder |
| MFA/SSO enforcement on all in-scope systems | Console screenshots / exports (GitHub, Vercel, Neon, Stripe, IdP) |
| User access lists and quarterly access reviews | Exports + review records |
| Onboarding and offboarding records (24 h removal) | HR tickets / checklists |
| Background check completion, NDAs, signed contracts | HR |
| Training completion | Training platform |
| Change management: sample of PRs with review, CI results, deploy records | GitHub (PRs, Actions runs, rulesets), Vercel deployments |
| Branch protection configuration | GitHub ruleset export |
| CI and security scanning configuration and results | `.github/workflows/ci.yml`, `.github/workflows/security.yml`, `.github/dependabot.yml`, Actions history |
| Vulnerability tickets and SLA adherence | Issue tracker |
| Penetration test report and remediation | Pentest vendor; PRs |
| Application access control design | `src/lib/team-auth.ts`, `src/lib/deal-auth.ts`, `src/lib/admin-auth.ts`, tests in `src/lib/__tests__/` |
| Authentication settings (MFA, password policy, session limits, brute force) | `src/lib/mfa.ts`, `src/lib/totp.ts`, `src/lib/password-policy.ts`, `src/lib/session-policy.ts`, `src/auth.ts`; screenshots of Settings -> Account |
| Encryption in transit and at rest | `next.config.mjs` (HSTS), TLS scan of the domain, Neon/Vercel reports, `src/lib/secret-box.ts` |
| Audit log samples (admin, impersonation, auth events) and monthly review records | Admin console "Audit log" tab; `GET /api/team/audit-log`; review sign-offs |
| Monitoring and alert configuration, sample alerts and responses | Log/alert tool |
| Incident register, post-mortems, tabletop report | Incident tracker |
| Backup configuration and restore test results | Neon console screenshots; restore test record |
| Retention job configuration and run history | `vercel.json`, `src/lib/retention.ts`, cron logs |
| Data subject request log; RoPA; DPIAs | Privacy Lead records |
| Internal audit report and management review minutes (ISO) | ISMS records |
| Endpoint compliance (encryption, screen lock, updates) | MDM report |

## Code-side items still open (track with the plan)

| Item | Reference |
|---|---|
| CSP `script-src` allows `'unsafe-inline'`; evaluate nonces | `next.config.mjs` |
| Repo-wide runtime validation of request bodies | `docs/reviews/2026-12-03-code-review.md` |
| Buyer session creation not bound to page gates | `docs/reviews/2026-12-03-code-review.md` |
| Pin GitHub Actions to commit SHAs | `.github/workflows/*.yml` |
| Decide on MFA requirement for team owners | `src/lib/mfa.ts` |

| Version | Date | Author | Change |
|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft |
