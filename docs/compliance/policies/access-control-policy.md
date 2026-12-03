# Access Control Policy

| Field | Value |
|---|---|
| Document ID | POL-02 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Security Owner [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Ensure that only authorized people and services can access Dealbeam
information and systems, with the minimum privilege they need, and that access
is removed promptly when no longer needed.

## 2. Scope

- **Workforce access**: GitHub, Vercel, Neon, Stripe, Resend, Upstash,
  Anthropic console, the domain registrar/DNS, the corporate identity provider
  and email ([DECISION] Google Workspace), and the Dealbeam admin console.
- **Customer access** to the Dealbeam application, API keys, OAuth grants and
  MCP.
- **Service-to-service** credentials (environment variables, webhooks, cron).

## 3. Roles

| Role | Responsibility |
|---|---|
| Security Owner | Owns this policy, the access inventory and quarterly reviews |
| System owners | Approve access to their system; remove access on request |
| Managers | Request access for their reports and confirm need at review |
| Engineering Lead | Maintains application-side access controls in code |

## 4. Policy statements

### 4.1 Workforce identity and authentication

1. Every person has a unique, named account. Shared accounts are prohibited
   except where a vendor technically requires one; such accounts are owned by a
   named person, stored in the company password manager and listed in the
   inventory.
2. **SSO** through the corporate identity provider is used wherever the vendor
   supports it [DECISION: GitHub, Vercel, Neon, Stripe, Anthropic].
3. **MFA is mandatory** on every in-scope workforce account. Phishing-resistant
   factors (passkeys / FIDO2 security keys) are required for accounts with
   administrative rights over production, source code, DNS or billing
   [DECISION]. SMS is not an accepted factor.
4. A company password manager is mandatory; passwords are unique and
   generated.
5. Workforce members who use the Dealbeam admin console must enrol TOTP MFA;
   the application refuses admin-console access without it (`src/lib/mfa.ts`,
   `src/auth.ts`).

### 4.2 Least privilege and roles

1. Access is granted per role on a need-to-know basis. Default for new
   engineers: GitHub write (no admin), Vercel member (no production env-var
   access), no direct Neon production credentials [DECISION].
2. Production database credentials and production environment variables are
   limited to named administrators (target: 2) [DECISION].
3. **Admin console** (`isAdmin`): limited to named personnel; the flag is
   always re-read from the database for privileged actions
   (`src/lib/admin-auth.ts`), and impersonated sessions never act as admin.
4. **Impersonation** for support is allowed only on a customer request or for
   an investigation, is time-limited (5-minute single-use token, 1-hour session;
   `src/lib/impersonation.ts`, `src/lib/impersonation-guard.ts`), cannot target
   admins (`src/auth.ts`), cannot change credentials, mint keys, approve OAuth
   apps or delete accounts, and is audited (`src/lib/audit-log.ts`). The reason
   is recorded in the support ticket [DECISION].
5. Privileged actions are logged and reviewed monthly (`logging-and-monitoring.md`).

### 4.3 Provisioning and deprovisioning

| Event | Requirement |
|---|---|
| Joiner | Access request approved by manager and system owner, recorded in a ticket; granted only after signed contract, NDA and policy acknowledgment |
| Mover | Access re-evaluated within 5 business days; old access removed |
| Leaver | **All access removed within 24 hours** of the end of engagement (immediately for involuntary termination): IdP account suspended, sessions revoked, vendor accounts removed, personal API keys revoked, shared secrets the person knew rotated if risk warrants; recorded on the offboarding checklist |

### 4.4 Access reviews

**Quarterly** the Security Owner exports user lists from every in-scope system
(including `isAdmin` users in the Dealbeam DB and GitHub collaborators and
deploy keys), managers confirm each entry, and removals are completed within
5 business days. Evidence (export, reviewer, date, changes) is retained for
the audit period.

### 4.5 Customer access controls (implemented in code)

| Control | Implementation |
|---|---|
| Tenant isolation | Pages: `checkPageAccessFor` / `accessiblePageWhere` (PRIVATE = creator only; TEAM = team members; edit locks; delete = creator or team OWNER) in `src/lib/team-auth.ts`. Deals: `checkDealAccessFor` / `accessibleDealWhere` in `src/lib/deal-auth.ts`. Removed members lose access immediately. New routes must use these helpers |
| Team roles | OWNER / MEMBER; owner-only actions via `requireTeamOwner` (`src/lib/team-auth.ts`) |
| Passwords | 10-200 characters, may not contain the email, rejected if on a common-password list (`src/lib/password-policy.ts`); bcrypt cost >= 10 (account passwords use 12) |
| MFA | TOTP (RFC 6238) for all users, with 10 single-use SHA-256-hashed recovery codes and time-step replay protection (`src/lib/totp.ts`, `src/lib/mfa.ts`, `src/app/api/account/mfa/route.ts`); required for the admin console |
| Brute force | Failure-only limits: 5 per account+IP per 15 min, 20 per account per hour, 50 per day (`src/auth.ts`) |
| Sessions | JWT sessions; 12-hour idle timeout and 7-day absolute lifetime (`src/lib/session-policy.ts`); revoked on password change/reset and email change via `sessionVersion`, re-checked every 5 minutes (`src/auth.ts`) |
| API keys | `dbk_` keys, SHA-256 hashed, shown once, revocable, max 10/user (`src/lib/api-keys.ts`); full access as the user |
| OAuth / MCP | OAuth 2.1 with PKCE S256, 1-hour access tokens, rotating 30-day refresh tokens with reuse detection, `read`/`write` scopes (`src/lib/oauth.ts`, `src/lib/oauth-server.ts`); MCP tools gate through the same ACLs (`src/lib/mcp/`, `docs/MCP.md`) |
| Buyer pages | Optional password and email gates with signed cookies (`src/lib/page-gate.ts`); buyer analytics writes require a per-session HMAC token (`src/lib/buyer-write-token.ts`) |

### 4.6 Service credentials

Service credentials (database URLs, API keys for vendors, `AUTH_SECRET`,
`MFA_ENCRYPTION_KEY`, `CRON_SECRET`, `STRIPE_WEBHOOK_SECRET`) live only in the
Vercel environment, are never committed, and are rotated under
`encryption-and-key-management.md`.

## 5. Exceptions

Per the exception process in `information-security-policy.md` §5.

## 6. Review

Annually, and when a new in-scope system is added.

## 7. Mapping

ISO/IEC 27001 Annex A 5.15-5.18, 8.2-8.5. SOC 2 CC6.1-CC6.3.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
