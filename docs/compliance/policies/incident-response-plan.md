# Incident Response Plan

| Field | Value |
|---|---|
| Document ID | POL-06 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval, and after every Sev 1/Sev 2 incident |
| Classification | Internal |

## 1. Purpose

Detect, contain, eradicate and recover from information security incidents,
meet legal and contractual notification duties, and learn from each incident.

## 2. Scope

Any event affecting the confidentiality, integrity or availability of the
Dealbeam service or the data it processes, including incidents at
subprocessors that affect Dealbeam data.

## 3. Roles

| Role | Responsibility |
|---|---|
| Incident Commander (IC) | Declares severity, coordinates response, owns timeline and decisions |
| Technical Lead | Investigation, containment, fix, recovery |
| Communications Lead | Customer, public and internal messaging |
| Privacy Lead / DPO | Personal-data breach assessment; regulator and controller notifications |
| Scribe | Timestamped log of actions and evidence |
| Top management | Approves external statements for Sev 1; legal counsel engagement |

On-call rota and contact details are kept in [location] [OWNER]. In a small
team one person may hold several roles; IC and Technical Lead should be
different people for Sev 1.

## 4. Severity levels

| Severity | Definition (examples) | Response start | Updates |
|---|---|---|---|
| Sev 1 Critical | Confirmed or likely exposure of customer or buyer data across tenants; compromise of production secrets or an infrastructure admin account; full outage | Immediately, 24x7 | Internal every 1 h; customers as in §7 |
| Sev 2 High | Exposure limited to one tenant; exploitable High vulnerability in production; sanitizer canary failure; partial outage of a core function | Within 2 h | Internal every 4 h |
| Sev 3 Medium | Suspicious activity without confirmed impact; Medium vulnerability; degraded non-core feature | Next business day | Daily |
| Sev 4 Low | Policy violation without impact; informational report | Within 5 business days | As needed |

## 5. Detection and triage

Sources: alerts (`logging-and-monitoring.md`), audit log
(`src/lib/audit-log.ts`), vendor notifications, customer reports,
vulnerability reports (`SECURITY.md`), staff reports. Anyone who suspects an
incident reports it immediately to `security@dealbeam.com` or the incident channel.
The on-call person triages within the response time, opens an incident record,
and assigns a severity. When unsure, choose the higher severity.

## 6. Response phases

1. **Contain**: e.g. revoke API keys / OAuth grants (`/api/account/api-keys`,
   `/api/account/connected-apps`), bump `sessionVersion` to sign out affected
   users (`src/auth.ts`), remove `isAdmin`, rotate secrets
   (`encryption-and-key-management.md`), unpublish affected pages, disable a
   feature flag or roll back the Vercel deployment, block abusive IPs at the
   Vercel firewall.
2. **Preserve evidence** before destructive changes: export relevant
   `AuditLog` rows, Vercel logs, GitHub audit log; snapshot the database via a
   Neon branch at the incident time. Record hashes and who handled what.
3. **Eradicate**: fix root cause through the emergency change process
   (`secure-development-and-change-management.md` §4.10).
4. **Recover**: restore service and data (`backup-and-business-continuity.md`);
   monitor for recurrence.
5. **Close**: IC confirms criteria met; notifications completed; post-mortem
   scheduled.

## 7. Notification

| Audience | Trigger | Deadline | Owner |
|---|---|---|---|
| Customers (as controllers) | Personal-data breach affecting their data (Dealbeam is processor) | **Without undue delay and in any event within 72 hours** of becoming aware (contractual commitment in the DPA, `src/data/legal/documents.ts`); internal target 48 hours [DECISION], so customers can meet their own 72-hour duty | Privacy Lead |
| Supervisory authority | Personal-data breach where Dealbeam is controller (account-holder data), unless unlikely to result in risk | **Within 72 hours** of becoming aware (GDPR Art. 33); KVKK Board "as soon as possible", interpreted as 72 hours | Privacy Lead |
| Data subjects | High risk to individuals where Dealbeam is controller | Without undue delay (GDPR Art. 34) | Privacy Lead |
| Customers (non-personal-data) | Sev 1/Sev 2 affecting their service or confidential data | Within contractual terms, else 72 hours | Communications Lead |
| Status page | Availability incidents | On declaration, then on each change | Communications Lead |
| Vendors | Incident originating at or affecting a vendor | As soon as practical | Technical Lead |
| Law enforcement / insurer | As advised by counsel | — | Top management |

Notifications state what happened, data categories and approximate numbers
affected, likely consequences, measures taken, and a contact point. Every
breach, notified or not, is recorded in the breach register with the reasoning.

## 8. Post-incident review

Within 5 business days of closing a Sev 1/Sev 2 (10 for Sev 3): blameless
post-mortem covering timeline, root cause, what worked, what didn't, and
corrective actions with owners and dates. Actions are tracked in the
corrective-action register; the risk register is updated.

## 9. Contacts

| Party | Contact |
|---|---|
| Lead supervisory authority (EU) | [OWNER] depending on establishment |
| KVKK Board (Türkiye) | [OWNER] |
| UK ICO (if applicable) | [OWNER] |
| Vercel, Neon, Stripe, Resend, Upstash, Anthropic, GitHub support / security | [OWNER] |
| Legal counsel | [OWNER] |
| Cyber insurer | [OWNER] |

## 10. Testing

A tabletop exercise at least annually (suggested scenarios: leaked API key used
across a workspace; cross-tenant ACL bug reported by a customer; Neon region
outage; compromised GitHub account pushing to `main`). Record participants,
findings and actions.

## 11. Exceptions

None to notification duties. Other exceptions per
`information-security-policy.md` §5.

## 12. Mapping

ISO/IEC 27001 Annex A 5.24-5.28, 6.8, 5.5. SOC 2 CC7.3-CC7.5, CC2.3. GDPR
Art. 33, 34; KVKK Art. 12(5).

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
