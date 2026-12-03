# Data Classification and Handling Policy

| Field | Value |
|---|---|
| Document ID | POL-07 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Classify information by sensitivity and define how each class is stored,
transmitted, shared and disposed of.

## 2. Scope

All information created, received or processed by Dealbeam, in the
application, vendor systems, documents, chat and email.

## 3. Roles

Data owners classify; all personnel handle data according to its class; the
Security Owner maintains the data inventory.

## 4. Policy statements

### 4.1 Classes

| Class | Definition | Examples in Dealbeam |
|---|---|---|
| **Restricted** | Compromise enables account takeover, cross-tenant access, or is a secret | `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `CRON_SECRET`, vendor API keys, DB URLs; password hashes; TOTP secrets (encrypted); recovery-code, API-key, OAuth and reset-token hashes; session cookies |
| **Confidential** | Customer data and personal data | Customer content (unpublished pages, tabs, templates, synced blocks), deals, comments, contacts, companies, stakeholders, form submissions, buyer analytics (`BuyerVisitor`, `BuyerSession`, `BuyerTabView`, `BuyerEvent`, `PageView`, `PageEvent`), session recordings, imported document text, account profiles, audit log, billing metadata |
| **Internal** | Business information not meant for the public | Source code, these ISMS documents, security reviews (`docs/reviews/`), roadmaps, metrics |
| **Public** | Approved for public release | Marketing site, published page content (seller-chosen), uploaded logos/covers/avatars in Vercel Blob, `SECURITY.md`, legal pages |

A published page is Public by the seller's choice; its analytics remain
Confidential.

### 4.2 Handling rules

| Rule | Restricted | Confidential | Internal | Public |
|---|---|---|---|---|
| Storage location | Vercel env vars, password manager, or hashed/encrypted DB columns only | Neon Postgres (via the app), approved vendors | Company GitHub / Workspace | Anywhere |
| Vercel Blob (public-read) | Never | Never | Never | Allowed |
| Encryption in transit | Required | Required (TLS 1.2+) | Required | — |
| At rest | Hash or AES-256-GCM in app, plus provider encryption | Provider encryption | Provider encryption | — |
| Sharing | Never shared; never in chat, tickets, email or AI tools | Need-to-know; only with the customer it belongs to or approved subprocessors | Staff and contractors under NDA | Free |
| Logs | Never logged | Identifiers only (`logging-and-monitoring.md`) | Allowed | Allowed |
| Local copies | Prohibited | Prohibited except for an approved support/incident task, deleted afterwards | Allowed on managed devices | Allowed |
| AI tools | Prohibited | Only through the product's own Anthropic integration or tools approved for this class (`ai-usage-and-llm-security.md`) | Approved tools only | Allowed |
| Disposal | Rotate / revoke | Per `data-retention-and-disposal.md` | Delete when obsolete | — |

### 4.3 Technical controls that enforce classes

- Restricted secrets stored as hashes: `src/lib/api-keys.ts`,
  `src/lib/auth-tokens.ts`, `src/lib/oauth-server.ts`; MFA secrets encrypted
  with `src/lib/secret-box.ts`; recovery codes hashed (`src/lib/mfa.ts`).
- Confidential data scoped by tenant: `src/lib/team-auth.ts`,
  `src/lib/deal-auth.ts`.
- Session recordings stored in Postgres, not Blob (`docs/FEATURES.md` §13);
  replay masks all inputs and personalised text
  (`src/components/session-recorder.tsx`).
- Uploads restricted to images by content (`src/lib/image-sniff.ts`) so the
  public store cannot hold documents.
- API keys displayed by prefix only after creation (`src/lib/api-keys.ts`).

### 4.4 Labelling

Internal documents carry a classification field in their header (as this one
does). Database columns holding Restricted data are documented in
`prisma/schema.prisma` comments.

### 4.5 Transfer

Confidential data leaves the platform only through product features the
customer controls (share links, share emails, export, MCP/OAuth grants they
approve) or to listed subprocessors. Staff do not email customer data
exports; support uses impersonation (audited) instead of copies.

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually and when a new data type is introduced.

## 7. Mapping

ISO/IEC 27001 Annex A 5.12, 5.13, 5.14, 8.11, 8.12. SOC 2 C1.1, CC6.7.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
