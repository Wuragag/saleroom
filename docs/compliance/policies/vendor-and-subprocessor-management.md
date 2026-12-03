# Vendor and Subprocessor Management Policy

| Field | Value |
|---|---|
| Document ID | POL-11 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Manage the security and privacy risk of third parties that process Dealbeam
data or support the service, and meet GDPR Art. 28 / KVKK obligations for
subprocessors.

## 2. Scope

All vendors that store, process or can access Confidential or Restricted data,
or whose failure affects availability; and corporate SaaS used by staff.

## 3. Roles

| Role | Responsibility |
|---|---|
| Security Owner | Due diligence, tiering, annual review, evidence collection |
| Privacy Lead | DPAs, transfer mechanisms, public subprocessor list, change notices |
| Requester | Business justification before onboarding |

## 4. Policy statements

### 4.1 Subprocessor list

Public list maintained in `src/data/legal/subprocessors.ts` (rendered in the
DPA). The two lists must agree; update both together.

| Vendor | Purpose | Data categories | Tier | Evidence to collect |
|---|---|---|---|---|
| Vercel | Hosting, serverless functions, cron, image optimisation, Vercel Blob storage | All data in transit through the app; request logs (IP, user agent); uploaded images (public) | 1 | SOC 2 Type II, ISO 27001 cert, DPA, pentest summary |
| Neon | Primary PostgreSQL database and backups | All account, customer content, contacts, deals, buyer analytics, session recordings, audit log, hashed/encrypted secrets | 1 | SOC 2 Type II, ISO 27001 cert, DPA, backup/PITR description |
| Stripe | Subscription billing | Account holder name, email, workspace id; payment data entered directly on Stripe | 1 | SOC 2 Type II, PCI DSS AOC, DPA |
| Resend | Transactional email | Recipient emails and names; email content (reset links, invites, share emails, view notifications) | 2 | SOC 2 Type II report, DPA |
| Upstash | Rate limiting (Redis) | Short-lived counters keyed by IP address or email | 2 | SOC 2 Type II report, DPA |
| Anthropic | AI Write and document import (Claude API) | Seller instructions, page content being edited, text of uploaded documents; no buyer analytics | 1 | SOC 2 Type II, ISO 27001 / ISO 42001 certs, DPA, commercial terms on training and retention |
| GitHub | Source code, CI (Actions), Dependabot, code scanning | Source code, CI logs; no production customer data | 2 | SOC 2 Type II (GitHub/Microsoft), DPA |

Also listed in `src/data/legal/subprocessors.ts` as data recipients on
published pages: **Google Fonts** (buyer browser IP/user agent when a seller's
font loads) and **embedded content providers** chosen by the seller (YouTube,
Vimeo, Loom, Google Docs, Airtable, Calendly). These are not Dealbeam
subprocessors for stored data but must stay disclosed; self-hosting buyer fonts
would remove the Google Fonts transfer (`docs/FEATURES.md` §21).

Corporate vendors (IdP/email, password manager, MDM, ticketing, log store,
compliance platform) are tracked in the asset register with the same tiering.

### 4.2 Tiering

| Tier | Criteria | Review |
|---|---|---|
| 1 | Holds or can access Confidential/Restricted data at scale, or outage stops the service | Before onboarding and annually: SOC 2 Type II / ISO 27001 report, bridge letter if needed, DPA, CUEC review |
| 2 | Limited personal data or partial availability impact | Before onboarding and annually: report or security questionnaire, DPA |
| 3 | No customer data | Lightweight check at onboarding; review every 2 years |

### 4.3 Onboarding

Before a new vendor receives customer data: business justification; security
review per tier; DPA with Art. 28(3) terms and SCCs/UK IDTA/KVKK transfer
mechanism where data leaves the EU/UK/Türkiye; data minimisation; entry added to
the asset register; public subprocessor list updated and customers notified
[DECISION: 30 days' notice] with a right to object per the DPA.

### 4.4 Cloud services (ISO 5.23)

For each Tier 1 cloud vendor, keep a shared-responsibility note: what the
vendor secures (physical, host, network, managed runtime, at-rest encryption)
and what Dealbeam configures (access, MFA/SSO, env vars, firewall, regions,
backups, logging). Review the vendor's CUECs and map them to our controls.
Document an exit approach (data export path) for each.

### 4.5 Ongoing monitoring

Subscribe to vendor status pages and security notices; review vendor reports
annually (exceptions noted in the report are assessed); review vendor incidents
affecting us through the incident process; record vendor changes that affect
data location or processing.

### 4.6 Offboarding

Revoke credentials and API keys; export needed data; request deletion and
written confirmation; update the subprocessor list.

## 5. Exceptions

A vendor without a SOC 2/ISO report may be used if the Security Owner accepts
the risk after a questionnaire and compensating controls, recorded in the risk
register.

## 6. Review

Annually; subprocessor list quarterly.

## 7. Mapping

ISO/IEC 27001 Annex A 5.19-5.23. SOC 2 CC9.2, CC2.3. GDPR Art. 28, 44-46.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
