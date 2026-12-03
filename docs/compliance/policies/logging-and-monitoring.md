# Logging and Monitoring Policy

| Field | Value |
|---|---|
| Document ID | POL-05 |
| Status | Draft, not in force |
| Version | 0.1 |
| Owner | Engineering Lead [OWNER] |
| Approved by | [OWNER] |
| Effective date | [DATE] |
| Next review | 12 months after approval |
| Classification | Internal |

## 1. Purpose

Record security-relevant events, protect those records, and monitor them so
that incidents are detected and investigated in time.

## 2. Scope

The Dealbeam application audit log, platform logs (Vercel runtime and build
logs, Neon, Stripe, GitHub audit log, IdP audit log) and alerting.

## 3. Roles

| Role | Responsibility |
|---|---|
| Engineering Lead | Operates logging pipeline and alerts |
| Security Owner | Reviews privileged-activity logs monthly; owns this policy |
| Team owners (customers) | May review their own team's audit log |

## 4. Policy statements

### 4.1 Application audit log (implemented)

`src/lib/audit-log.ts` writes `AuditLog` rows (`prisma/schema.prisma`) carrying
actor, team, IP address and user agent for:

| Category | Events |
|---|---|
| Authentication | Sign-in success and failure; password change and reset; email change; MFA enable, disable, recovery-code use |
| Credentials | API key create/revoke; OAuth app authorize/disconnect |
| Team | Invite sent/accepted; member removed; role changed |
| Billing | Subscription changes |
| Data | Account deletion; page deletion; deal deletion |
| Admin | Impersonation token issued and session started; admin role changes; admin password resets; other admin actions |

Access: admins via the admin console "Audit log" tab; team owners via
`GET /api/team/audit-log` (their team's entries only). Retention: 400 days
(`src/lib/retention.ts`). Audit writes are fire-safe: a failed write is logged
and does not block the action.

### 4.2 What must not be logged

Passwords, TOTP secrets or codes, recovery codes, API keys, OAuth codes or
tokens, reset/verification tokens, session cookies, full payment data, session
replay content, or document text. Personal data in logs is kept to identifiers
needed for investigation (user id, email, IP, user agent).

### 4.3 Platform logs

1. Vercel runtime logs (including `console.error` output from the application,
   e.g. sanitizer canary failures in `src/lib/pub-html.ts`) have limited native
   retention. A log drain to a log store with at least **12 months** retention
   is required [DECISION: tool].
2. GitHub organization audit log, IdP audit log, Vercel and Neon audit/activity
   logs, and Stripe dashboard logs are retained per vendor and exported
   quarterly if vendor retention is shorter than 12 months.

### 4.4 Protection of logs

Log stores are access-restricted to named personnel; application code has no
API to edit or delete audit entries other than the retention job. The log drain
destination is append-only or write-once where available [DECISION].

### 4.5 Time

All timestamps are UTC from vendor-synchronised clocks (database
`@default(now())`, Vercel, Neon); no custom time sources are used.

### 4.6 Monitoring and alerting

Minimum alerts (to be implemented; none exist in code today) [DECISION: tool
and thresholds]:

| Alert | Indicative threshold | Routed to |
|---|---|---|
| Sign-in failure spike | > 10x baseline in 15 min, or many accounts from one IP | On-call |
| Admin activity | Any impersonation or admin role change | Security Owner (review daily digest) |
| Sanitizer canary failure | Any occurrence of the canary log line | On-call, Sev 2 |
| Error rate | 5xx > 2 % over 10 min | On-call |
| Cron failure | Retention job not successful in 26 h | Engineering Lead |
| Webhook failures | Stripe signature failures spike | On-call |
| Spend | Anthropic, Vercel, Neon spend above budget | Engineering Lead |
| Secret scanning | gitleaks / GitHub secret-scanning alert | Security Owner |
| Uptime | External synthetic check of `/` and `/api` health fails twice | On-call |

### 4.7 Review

Monthly: Security Owner reviews admin and impersonation entries and failed
sign-in patterns, records the review and follows up anomalies through the
incident process.

## 5. Exceptions

Per `information-security-policy.md` §5.

## 6. Review

Annually.

## 7. Mapping

ISO/IEC 27001 Annex A 8.15, 8.16, 8.17, 5.28. SOC 2 CC7.2, CC7.3, CC4.1.

## Version history

| Version | Date | Author | Change | Approved by |
|---|---|---|---|---|
| 0.1 | 2026-12-03 | [OWNER] | Initial draft | — |
