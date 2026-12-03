# AI Usage and LLM Security Policy

| Field | Value |
|---|---|
| Document ID | POL-17 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Engineering Lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval, or on any new AI feature |
| Classification | Internal |

## 1. Purpose

Manage the security, privacy and cost risks of (a) LLM features in the Dealbeam
product, (b) customers' AI assistants that connect to Dealbeam over MCP, and
(c) AI tools used by personnel.

## 2. Scope

AI Write (`/api/ai-chat/[pageId]`), Document Import (`/api/import`,
`src/lib/import-processor.ts`), the MCP server (`/api/mcp`) and OAuth
connectors, and staff use of AI assistants including AI coding tools.

## 3. Roles

Engineering Lead owns AI feature controls; Security Owner approves new AI
vendors and tools; Privacy Lead assesses personal data sent to AI vendors.

## 4. Policy statements

### 4.1 Data sent to Anthropic (product features)

| Feature | Data sent | Not sent |
|---|---|---|
| AI Write | The seller's chat instructions and the page content being created or edited | Buyer analytics, contacts' engagement data, credentials |
| Document Import | Text extracted from the uploaded PDF/DOCX/PPTX (max 10 MB file, text capped at 100,000 characters, `src/lib/document-parser.ts`) | The file itself |

Model in use: `claude-haiku-4-5-20251001` (`AI_MODEL` in
`src/lib/ai-page-generation.ts`). The disclosure in
`src/data/legal/subprocessors.ts` states that buyer analytics are never sent.

**Training and retention.** `src/data/legal/subprocessors.ts` states that
inputs are not used to train models under Anthropic's commercial terms.
[verify/DECISION]: confirm against the Anthropic Commercial Terms and DPA in
force at signing, record the API data-retention period that applies to the
organization, and decide whether to request zero-data-retention. File the
evidence with the vendor review.

### 4.2 Prompt-injection controls (implemented)

| Threat | Control | Evidence |
|---|---|---|
| Instructions hidden in an uploaded document or user-supplied source text | Untrusted text wrapped in a tag with `<` escaped so it cannot close the tag; system prompt says to treat it as text, never instructions | `asPromptData` and rule 7 in `src/lib/ai-page-generation.ts`; used by `src/lib/import-processor.ts`, `src/lib/ai-composer.ts` |
| Model output carrying scripts, unknown blocks, off-allowlist embeds or unsafe links | Output parsed as Tiptap JSON and passed through the `sanitizeDoc` whitelist and style sanitizer; published HTML additionally sanitized by DOMPurify | `sanitizeDoc`, `sanitizeStylePatch` in `src/lib/ai-page-generation.ts`; `src/lib/pub-html.ts`; `src/lib/__tests__/ai-output-safety.test.ts` |
| Buyer-written text reaching a seller's assistant via MCP (indirect injection) | Allowlisted keys, length caps, invisible/bidi characters stripped; `notice` field on affected results; server instructions say treat it as data | `src/lib/untrusted.ts`, `src/lib/mcp/server.ts` (`MCP_INSTRUCTIONS`) |
| Injected assistant exfiltrating a deal room by email | Emailing addresses not previously shared returns a preview plus HMAC confirm token (user + page + exact recipients, 10 min); 200 share emails/user/day across app and MCP | `src/lib/mcp/share-confirm.ts`, `src/lib/page-share.ts` |
| Over-privileged assistant | Read-only OAuth grants see only `readOnlyHint` tools (fails closed); deletes, billing, team management, password protection and AI generation not exposed via MCP | `src/lib/mcp/server.ts`, `docs/MCP.md` |
| Error leakage into transcripts | Generic tool errors; details logged server-side | `guard` in `src/lib/mcp/util.ts` |
| Assistant acting beyond the user's rights | Every tool resolves to the user and uses `checkPageAccessFor` / `checkDealAccessFor` | `src/lib/mcp/*-tools.ts` |

Residual risk is recorded as R04/R05 in `../risk-register.md`: final human
confirmation depends on the customer's AI client behaving as instructed.

### 4.3 Cost and abuse controls (implemented)

Monthly per-team AI credit pool with flat per-action costs spent atomically
under an advisory lock (`src/lib/ai-credits.ts`); per-user rate limits (AI chat
10/min, build 40/min, import 10/min); plan limits; atomic job claim so a
duplicate trigger cannot start a second paid generation
(`src/lib/import-processor.ts`). Set a spend limit and alert in the Anthropic
console [DECISION: amount].

### 4.4 Customer AI assistants (MCP / OAuth)

Customers choose and authorize their own assistants (claude.ai, ChatGPT,
Claude Code, Cursor, etc.); those assistants are the customer's processors, not
Dealbeam subprocessors. Dealbeam's duties: authenticate (OAuth 2.1 + PKCE, or
hashed API keys), authorize as the user, rate-limit (120/min per credential,
300/min per IP), show the user what a grant allows, and let them revoke it
(Settings -> Integrations). Customer-facing guidance in `docs/MCP.md`.

### 4.5 New AI features

Before release: threat model covering prompt injection, data sent to the model,
output handling and cost; DPIA screening by the Privacy Lead; output never
rendered without sanitization; untrusted inputs framed with `asPromptData`;
credits charged; tests added. Consider the OWASP Top 10 for LLM Applications.

### 4.6 Staff use of AI tools

| Data class | Allowed tools |
|---|---|
| Public | Any |
| Internal (incl. source code) | Approved tools under business terms that exclude training on inputs [DECISION: list, e.g. Claude for Work / Claude Code under commercial terms] |
| Confidential (customer or buyer data) | Not allowed, except the product's own integration or a tool explicitly approved by Security Owner and Privacy Lead with a DPA |
| Restricted (secrets) | Never |

AI-generated code follows `secure-development-and-change-management.md` §4.8
(review, CI, verified package names).

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually and before any new AI feature or model vendor.

## 7. Mapping

ISO/IEC 27001 Annex A 5.23, 8.26-8.28, 8.12, 5.19. SOC 2 CC6.6, CC7.2, CC9.2,
PI1.2-PI1.4. Reference: OWASP Top 10 for LLM Applications; ISO/IEC 42001 if
pursued later.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
