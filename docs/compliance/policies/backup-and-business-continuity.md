# Backup and Business Continuity Policy

| Field | Value |
|---|---|
| Document ID | POL-10 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Engineering Lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval, and after every restore test |
| Classification | Internal |

## 1. Purpose

Ensure Dealbeam data can be recovered and the service restored within agreed
targets after data loss, vendor outage or other disruption, while keeping
information security in place during the disruption.

## 2. Scope

Production database (Neon), file storage (Vercel Blob), application deployment
(Vercel), configuration and secrets, source code (GitHub), and key vendors.

## 3. Roles

| Role | Responsibility |
|---|---|
| Engineering Lead | Backup configuration, restore tests, recovery execution |
| Incident Commander | Declares a continuity event and coordinates |
| Top management | Approves RPO/RTO and continuity budget |

## 4. Policy statements

### 4.1 Targets [DECISION]

| Service | RPO (max data loss) | RTO (max downtime) |
|---|---|---|
| Database (customer and buyer data) | 1 hour (PITR makes minutes achievable) | 4 hours |
| Application (Vercel deployment) | 0 (rebuilt from git) | 1 hour |
| Blob images | 24 hours | 24 hours |
| Full region loss at Neon | 24 hours | 24 hours |

### 4.2 Backups

| Asset | Mechanism | Retention |
|---|---|---|
| Neon Postgres | Neon point-in-time restore (history retention / restore window) | **[DECISION]** e.g. 7 days; depends on the Neon plan. Must not exceed 30 days, because the DPA tells customers that provider backups expire "currently within 30 days" (`src/data/legal/documents.ts`). Record the configured value and screenshot it as evidence |
| Neon logical export (optional) | Scheduled `pg_dump` to storage in a separate account and region, encrypted | [DECISION] e.g. daily, 30 days |
| Source code | GitHub; every engineer's clone is a further copy | Indefinite |
| Configuration | `next.config.mjs`, `vercel.json`, `prisma/` in git; console-only settings documented in the configuration baseline | — |
| Secrets | Vercel env; recovery copy in the company password manager vault restricted to admins | — |
| Vercel Blob | No native backup; images are re-uploadable by customers. Accept [DECISION] or add periodic copy | — |

Backups are encrypted at rest by the provider and access-restricted to named
administrators.

### 4.3 Recovery procedures (runbooks to maintain [OWNER])

1. **Bad deploy:** promote the previous Vercel deployment (instant rollback).
2. **Data corruption / accidental delete:** create a Neon branch at a timestamp
   before the event, verify, then either restore the branch to primary or copy
   affected rows back.
3. **Destructive migration:** as 2; migrations are reviewed in advance
   (`secure-development-and-change-management.md` §4.6).
4. **Neon regional outage:** wait for vendor recovery if within RTO; otherwise
   restore the latest logical export into a new Neon project in another region
   and repoint `DATABASE_URL`.
5. **Vercel outage:** wait for vendor recovery; communicate via status page.
   Alternative hosting is not planned [DECISION].
6. **Dependent vendor outage:** degraded modes: Upstash down (rate limiting
   unavailable; verify fail behaviour and decide fail-open vs fail-closed
   [DECISION]), Resend down (emails delayed), Anthropic down (AI features
   unavailable, credits not consumed), Stripe down (billing changes delayed;
   webhooks retried by Stripe).

### 4.4 Testing

At least **annually** (recommended: quarterly) restore the production database
to a Neon branch at a chosen timestamp, verify row counts and a sample of
records, measure achieved RPO/RTO, and delete the branch. Record date,
operator, results and issues. Failures create corrective actions.

### 4.5 Security during disruption

Access controls, logging and change management stay in force during recovery.
Emergency access is time-boxed and reviewed afterwards. Restored copies are
classified as the source data and deleted when no longer needed.

### 4.6 Business continuity

Key-person risk: at least two people can deploy, restore the database and
rotate secrets [DECISION]. Contact list and runbooks are stored outside the
production systems (e.g. company Workspace). The plan is exercised together
with the incident-response tabletop.

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually and after each test or real event.

## 7. Mapping

ISO/IEC 27001 Annex A 5.29, 5.30, 8.13, 8.14. SOC 2 A1.2, A1.3, CC7.5, CC9.1.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
