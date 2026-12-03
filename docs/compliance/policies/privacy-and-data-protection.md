# Privacy and Data Protection Policy

| Field | Value |
|---|---|
| Document ID | POL-16 |
| Status | Draft, not in force; requires review by legal counsel |
| Version | 0.1 |
| Owner | Privacy Lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Ensure Dealbeam processes personal data lawfully, transparently and securely,
in line with GDPR, UK GDPR, KVKK (Law No. 6698) and applicable US state
privacy laws, and supports customers in meeting their own obligations.

## 2. Scope

All personal data processed by the Dealbeam service and by the company
(account holders, website visitors, buyers/readers of shared pages, contacts
and stakeholders recorded by customers, and personnel).

## 3. Roles

| Role | Responsibility |
|---|---|
| Privacy Lead / DPO (if required) [OWNER] | Owns this policy, records of processing, DPIAs, DSAR handling, DPAs, breach notification decisions, regulator contact, VERBİS registration if required |
| Security Owner | Security of processing (Art. 32) |
| Engineering Lead | Privacy by design in features; implements deletion/export |
| All personnel | Handle personal data per `data-classification-and-handling.md` |

## 4. Policy statements

### 4.1 Roles of Dealbeam (as stated in the published legal documents)

| Data | Dealbeam's role | Customer's role | Source |
|---|---|---|---|
| Account holders (name, email, password hash, company, role, avatar, billing metadata) and website visitors | **Controller** (GDPR/UK GDPR), veri sorumlusu (KVKK), "business" (US) | — | `src/data/legal/documents.ts` (Privacy Policy) |
| Customer content and the personal data in it (pages, contacts, companies, stakeholders, deals, comments, form submissions) | **Processor** (veri işleyen, "service provider") | Controller | DPA in `src/data/legal/documents.ts` |
| Buyer / reader data on shared pages (visits, per-tab dwell, scroll, events, email-gate entries, ref-link identity, session recordings) | **Processor** | Controller; responsible for the lawful basis (normally legitimate interest) | DPA and Privacy Policy buyer section |

### 4.2 Principles

Lawfulness, fairness and transparency; purpose limitation; data minimisation;
accuracy; storage limitation (`data-retention-and-disposal.md`); integrity and
confidentiality (this ISMS); accountability (records below).

### 4.3 Transparency

Privacy Policy (with buyer section and US state notice), Cookies & storage
notice, DPA and Turkish KVKK Aydınlatma Metni are published at `/legal/*` from
`src/data/legal/`. The legal entity fields in `src/data/legal/entity.ts` must be
completed and counsel must review before launch. Every published buyer page
shows a privacy notice bar with a link to the buyer section
(`src/components/buyer-privacy-notice.tsx`).

### 4.4 Consent and choices on buyer pages (implemented)

| Processing | Mechanism | Evidence |
|---|---|---|
| Session replay | **Opt-in by the buyer**: the recorder mounts only after the buyer answers "Allow recording"; Global Privacy Control is treated as a standing "no"; the seller must also have enabled recording | `src/lib/buyer-consent.ts` (`shouldRecordSession`, `shouldAskForReplay`, `hasGlobalPrivacyControl`), `src/lib/__tests__/buyer-consent.test.ts` |
| Replay content | All inputs masked; personalised greeting text masked | `src/components/session-recorder.tsx` |
| Other reading analytics (visits, dwell, tabs, scroll, clicks) | Notice-based, not consent-gated; lawful basis is the seller's legitimate interest | `src/components/buyer-privacy-notice.tsx`, Privacy Policy |
| Visitor identifier | Random `db_visitor_id`, hashed with the page id server-side | `src/app/api/buyer/session/route.ts` |
| Cookies | Strictly necessary and functional only on the app; no advertising or third-party analytics | `src/data/legal/cookies.ts` |

Whether reading analytics need consent in a given jurisdiction (e.g. ePrivacy
Art. 5(3) for the visitor identifier in browser storage) is a legal assessment
for counsel [DECISION].

### 4.5 Data-subject rights

| Request | Account holder (Dealbeam is controller) | Buyer / contact (customer is controller) |
|---|---|---|
| Access / portability | Self-service export `GET /api/account/export` (`src/app/api/account/export/route.ts`) | Forward to the customer within 5 business days; assist on request |
| Erasure | Self-service `DELETE /api/account` with password and typed confirmation (`src/lib/account-deletion.ts`) | Customer deletes contact/page/recordings; Dealbeam assists on instruction |
| Rectification | Settings -> Account (`src/app/api/account/profile/route.ts`) | Via customer |
| Objection / restriction | Handled by Privacy Lead | Via customer |

Deadline: one month (GDPR), 30 days (KVKK), 45 days (CCPA), extendable as the
law allows. Requests are logged with dates and outcome. Identity is verified
before acting.

### 4.6 Records and assessments

- Records of processing activities (GDPR Art. 30) for controller and processor
  roles, maintained by the Privacy Lead.
- DPIA before launching or materially changing high-risk processing. Required
  candidates: session replay, engagement scoring / intent labelling of named
  buyers, AI processing of uploaded documents.
- Legitimate-interest assessment for Dealbeam's own processing (security, rate
  limiting).

### 4.7 Subprocessors and transfers

Per `vendor-and-subprocessor-management.md`. The public list is
`src/data/legal/subprocessors.ts`; the DPA commits to 30 days' notice of
changes. Transfers rely on SCCs (Module 2/3), the UK Addendum and KVKK Art. 9
mechanisms.

### 4.8 Breaches

Per `incident-response-plan.md` §7: customers notified without undue delay and
within 72 hours (DPA commitment); supervisory authority within 72 hours where
Dealbeam is controller.

### 4.9 Privacy by design

New features handling personal data record: purpose, data fields, retention,
access (via the central ACL), whether data reaches a subprocessor or an LLM,
and user-facing notice changes. Examples already in code: query strings
stripped from tracked URLs, bot traffic skipped, analytics only on published
pages, replays kept in Postgres rather than public Blob.

## 5. Exceptions

None without Privacy Lead approval and a documented legal basis.

## 6. Review

Annually, and when laws, subprocessors or processing change.

## 7. Mapping

ISO/IEC 27001 Annex A 5.34, 5.31, 5.14. SOC 2 P1-P8, C1.1-C1.2. GDPR Art. 5,
6, 12-22, 28, 30, 32-35; KVKK Art. 4-12.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
