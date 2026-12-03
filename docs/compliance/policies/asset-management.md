# Asset Management Policy

| Field | Value |
|---|---|
| Document ID | POL-13 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Know what information and technology assets Dealbeam has, who owns them, and
protect them throughout their life cycle.

## 2. Scope

Information assets, cloud accounts and services, software and dependencies,
domains, and workforce endpoint devices.

## 3. Roles

Security Owner maintains the register; each asset has a named owner who
classifies it and approves access; the Engineering Lead maintains technical
inventories.

## 4. Policy statements

### 4.1 Asset register

Kept in [tool / sheet] [OWNER] and reviewed quarterly. Minimum fields: asset,
type, owner, classification, location/vendor, data held, criticality, access
method, last review.

Initial entries:

| Asset | Type | Classification | Notes / evidence |
|---|---|---|---|
| Neon production project and database | Cloud data store | Confidential / Restricted | `prisma/schema.prisma` |
| Vercel team, production project, env vars, Blob store, cron | Cloud platform | Restricted (env) / Public (Blob) | `next.config.mjs`, `vercel.json` |
| GitHub organization and repository, Actions, secrets | Source / CI | Internal / Restricted | `.github/` |
| Stripe account | Billing | Confidential | `src/lib/stripe.ts` |
| Resend account and sending domain | Email | Confidential | `src/lib/email.ts` |
| Upstash Redis database | Rate limiting | Confidential (IPs/emails) | `src/lib/rate-limit.ts` |
| Anthropic workspace and API keys | AI | Confidential | `src/lib/ai-page-generation.ts` |
| Domain registrar and DNS | Domain | Restricted | [DOMAIN] |
| Identity provider / email | Corporate SaaS | Confidential | [DECISION] |
| Password manager, MDM, log store | Corporate SaaS | Restricted | [DECISION] |
| npm dependencies | Software | Internal | `package.json`, `package-lock.json` |
| Workforce laptops | Endpoint | Confidential | MDM inventory |

### 4.2 Endpoint devices

Company-managed (or approved and enrolled) laptops only for access to
production consoles and Confidential data [DECISION on BYOD]. Required: MDM
enrolment, full-disk encryption, screen lock <= 5 minutes, supported OS with
automatic updates, firewall on, endpoint protection, no local admin by default
where practical [DECISION].

### 4.3 Software

Only licensed or approved open-source software. Application dependencies are
managed through `package-lock.json` and reviewed per
`secure-development-and-change-management.md` §4.5.

### 4.4 Removable media

Not used for Confidential or Restricted data.

### 4.5 Lost or stolen devices

Report immediately to `security@dealbeam.com`; remote lock/wipe via MDM; revoke
sessions and rotate any secrets the device held; handle as an incident.

### 4.6 Return and disposal

Assets are returned on offboarding (`human-resources-security.md`). Devices are
securely wiped (crypto-erase / vendor secure erase) before reuse or disposal,
and a record kept. Data-centre media disposal is inherited from vendors and
evidenced by their reports.

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually; register quarterly.

## 7. Mapping

ISO/IEC 27001 Annex A 5.9, 5.10, 5.11, 7.9, 7.10, 7.13, 7.14, 8.1. SOC 2
CC6.1, CC6.5, CC6.8.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
