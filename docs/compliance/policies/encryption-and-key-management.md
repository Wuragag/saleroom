# Encryption and Key Management Policy

| Field | Value |
|---|---|
| Document ID | POL-09 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Engineering Lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Define how cryptography protects Dealbeam data in transit and at rest, and how
keys and secrets are generated, stored, rotated and revoked.

## 2. Scope

TLS, provider encryption at rest, application-level hashing, encryption and
signing, and all secrets used by the service.

## 3. Roles

Engineering Lead owns keys and rotation; Security Owner approves algorithm
choices and exceptions; only named administrators can read production secrets.

## 4. Policy statements

### 4.1 In transit

1. All external traffic uses HTTPS with **TLS 1.2 or higher**, terminated by
   Vercel; HSTS `max-age=31536000; includeSubDomains` is sent on every route
   (`next.config.mjs`). Consider HSTS preload once all subdomains are HTTPS
   [DECISION].
2. Database connections to Neon use TLS (`sslmode=require` in the connection
   string; see `prisma/schema.prisma` note). Verify the production
   `DATABASE_URL` and `DIRECT_URL`.
3. Calls to Stripe, Resend, Upstash and Anthropic use the vendors' HTTPS APIs.

### 4.2 At rest

1. **Provider encryption:** Neon (database and backups), Vercel (Blob, logs,
   env vars) and Upstash encrypt data at rest with AES-256 or equivalent under
   vendor-managed keys. Confirm in each vendor's SOC 2 report.
2. **Application-level protection:**

| Secret | Protection | Evidence |
|---|---|---|
| Account passwords | bcrypt, cost 12 | `src/app/api/auth/signup/route.ts`, `src/app/api/account/password/route.ts`, `src/app/api/auth/reset-password/route.ts` |
| Page passwords | bcrypt, cost 10 | `src/app/api/pages/[id]/route.ts` |
| Password-reset, email-verification, invite tokens | SHA-256 of a 256-bit random token | `src/lib/auth-tokens.ts`, `prisma/schema.prisma` |
| API keys | SHA-256 of `dbk_` + 160-bit random | `src/lib/api-keys.ts` |
| OAuth codes, access and refresh tokens, client secrets | SHA-256 | `src/lib/oauth.ts`, `src/lib/oauth-server.ts` |
| TOTP secrets | AES-256-GCM, key from `MFA_ENCRYPTION_KEY`, else HKDF-SHA256 derived from `AUTH_SECRET` | `src/lib/secret-box.ts`, `src/lib/mfa.ts` |
| MFA recovery codes (10, single use) | SHA-256 | `src/lib/mfa.ts` |

3. **Signing (integrity):** HMAC-SHA256 for impersonation tokens
   (`src/lib/impersonation.ts`), buyer write tokens
   (`src/lib/buyer-write-token.ts`), MCP share-confirm tokens
   (`src/lib/mcp/share-confirm.ts`) and page-gate cookies
   (`src/lib/page-gate.ts`); signatures compared in constant time. Session
   JWTs are protected by Auth.js with `AUTH_SECRET`.

### 4.3 Approved algorithms

AES-256-GCM; SHA-256 / HMAC-SHA256; HKDF-SHA256; bcrypt (cost >= 10);
TLS 1.2+ with vendor-default modern cipher suites; CSPRNG (`crypto.randomBytes`)
for all tokens. Not permitted: MD5, SHA-1 for security purposes, ECB mode,
custom cryptography, `Math.random()` for secrets.

### 4.4 Secret inventory and storage

| Secret | Used for | Stored in | Rotation |
|---|---|---|---|
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | Session JWTs; HMAC signers above; MFA key fallback | Vercel env (Production) | On suspected exposure; annually [DECISION]. Rotation signs out all users and invalidates outstanding impersonation, page-gate and buyer write tokens. If TOTP seeds use the derived key, set the old value as `AUTH_SECRET_PREVIOUS` until users have signed in again |
| `MFA_ENCRYPTION_KEY` | Encrypts TOTP secrets | Vercel env | On suspected exposure. Set the new key and move the old one to `MFA_ENCRYPTION_KEY_PREVIOUS`; each seed is re-sealed with the new key at the user's next TOTP sign-in (`openSecretRotating` in `src/lib/secret-box.ts`). Remove the previous key after the transition window; users who have not signed in by then re-enrol |
| `CRON_SECRET` | Authenticates the retention cron | Vercel env | Annually |
| `DATABASE_URL`, `DIRECT_URL` | Neon | Vercel env | Annually and on staff departure with access |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Billing | Vercel env | Annually; restricted keys where possible |
| `RESEND_API_KEY`, `UPSTASH_REDIS_REST_TOKEN`, `ANTHROPIC_API_KEY`, `BLOB_READ_WRITE_TOKEN` | Vendors | Vercel env | Annually |

Rules: secrets are never committed (`.gitignore` excludes `.env*`; gitleaks in
`.github/workflows/security.yml`), never logged, never sent over chat or email,
and are scoped per environment (production secrets are not available to
preview deployments). Production should set `MFA_ENCRYPTION_KEY` explicitly so
that TOTP secrets do not depend on `AUTH_SECRET` [DECISION].

### 4.5 Rotation on exposure

If a secret may have been exposed: rotate immediately at the source, update the
Vercel env var, redeploy, revoke the old value, and handle as an incident
(`incident-response-plan.md`).

### 4.6 Customer credentials

Customers can revoke API keys and OAuth grants at any time (Settings ->
Integrations); a password reset revokes OAuth grants and all sessions
(`docs/FEATURES.md` §2).

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually and on changes in cryptographic guidance.

## 7. Mapping

ISO/IEC 27001 Annex A 8.24, 5.17, 8.5. SOC 2 CC6.1, CC6.7.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
