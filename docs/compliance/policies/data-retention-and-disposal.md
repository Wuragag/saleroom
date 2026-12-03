# Data Retention and Disposal Policy

| Field | Value |
|---|---|
| Document ID | POL-08 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Privacy Lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Keep data only as long as needed for its purpose, legal obligations and
security, then dispose of it securely (GDPR Art. 5(1)(e), KVKK Art. 4 and 7).

## 2. Scope

Data in the Dealbeam database, Vercel Blob, vendor systems, logs, backups and
workforce devices.

## 3. Roles

| Role | Responsibility |
|---|---|
| Privacy Lead | Owns the schedule; approves changes |
| Engineering Lead | Operates the automated retention job and verifies it runs |
| Customers | Decide retention of their own content within the product |

## 4. Policy statements

### 4.1 Automated retention (implemented)

A daily Vercel cron (`vercel.json`) calls `src/app/api/cron/retention/route.ts`,
authenticated with `CRON_SECRET`, which runs `src/lib/retention.ts`:

| Data | Model(s) | Retention |
|---|---|---|
| Password-reset tokens | `PasswordResetToken` | Deleted once expired |
| Email-verification tokens | `EmailVerificationToken` | Deleted once expired |
| Impersonation nonces | `UsedImpersonationToken` | Deleted once expired |
| OAuth authorization codes | `OAuthAuthorizationCode` | 1 day after expiry |
| OAuth access/refresh tokens | `OAuthToken` | 30 days after revocation or expiry |
| Buyer session recordings | `SessionRecording` | 90 days |
| Buyer analytics | `BuyerSession`, `BuyerTabView`, `BuyerEvent` | 730 days |
| Page analytics | `PageView`, `PageEvent` | 730 days |
| Audit log | `AuditLog` | 400 days |
| Extracted text of a failed document import | `Page.importText` (importStatus `error`) | 30 days after the failure |

### 4.2 Customer-controlled retention

| Data | Retention |
|---|---|
| Pages, tabs, templates, synced blocks, form submissions, contacts, companies, deals, comments, stakeholders, mutual action plans | Until the customer deletes them or closes the account |
| Account and team | Until account deletion (`DELETE /api/account`, `src/lib/account-deletion.ts`), which cascades the user's pages, buyer data, recordings, contacts, deals and comments, deletes sole-member teams and cancels their Stripe subscription first |
| Uploaded images in Vercel Blob | Deleted with the account for owned paths (`avatars/{userId}-`, `logos/{pageId}-`, `covers/{pageId}-`, `brand-logos/{teamId}-`) |

### 4.3 Other retention [DECISION]

| Data | Retention |
|---|---|
| Rate-limit counters (Upstash) | Expire with their window (15 min to 1 day) |
| Vercel platform logs / log drain | 12 months |
| Backups (Neon point-in-time history) | Per the PITR window in `backup-and-business-continuity.md`; deleted data disappears from backups when the window passes |
| Stripe billing records | As required by tax law (typically up to 10 years), held by Stripe |
| ISMS records (reviews, training, access reviews, incidents) | 3 years, or longer if an audit or claim requires |
| Personnel records | Per employment law of the jurisdiction |
| Data sent to Anthropic | Per Anthropic's commercial API data-retention terms (verify; see `ai-usage-and-llm-security.md`) |

### 4.4 Document import text

`Page.importText` (extracted text of an uploaded document) is cleared when an
import completes (`src/lib/import-processor.ts`) and kept on a failed import so
it can be retried; the retention job clears it 30 days after the failure.

### 4.5 Legal hold

The Privacy Lead may suspend deletion for specific data subject to litigation,
a regulator request or an incident investigation. Holds are recorded and
lifted when no longer needed.

### 4.6 Disposal methods

| Medium | Method |
|---|---|
| Database rows | Hard delete by the application or retention job; ages out of backups with the PITR window |
| Secrets | Revoke at the source and rotate; delete from password manager |
| Laptops | Full-disk encryption plus vendor secure erase / crypto-erase before reuse or disposal; record kept |
| Vendor-held data | Vendor deletion on contract end per DPA; obtain confirmation |
| Paper | Not used for Confidential data; cross-cut shred if unavoidable |

### 4.7 Verification

The Engineering Lead checks monthly that the retention job ran successfully
(cron logs) and, quarterly, that no rows older than the limits remain (spot
query). Results are recorded.

## 5. Exceptions

Retention longer than this schedule requires Privacy Lead approval with a
documented purpose.

## 6. Review

Annually, and when a new data type is added.

## 7. Mapping

ISO/IEC 27001 Annex A 5.33, 8.10, 7.14. SOC 2 C1.2, P4, CC6.5.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
