/**
 * Data retention schedule (SOC 2 C1.2 / P4.2, ISO 27001 A.8.10, GDPR art. 5(1)(e)).
 * docs/compliance/policies/data-retention-and-disposal.md is the policy; this
 * is its enforcement, run daily by /api/cron/retention.
 *
 * Customer content (pages, tabs, form submissions, contacts, deals) is kept
 * until the customer deletes it or closes the account (lib/account-deletion.ts);
 * the schedule covers telemetry and security artefacts only.
 */
const DAY = 24 * 60 * 60 * 1000;

export const RETENTION_DAYS = {
  /** rrweb session replays: the most sensitive telemetry, kept shortest. */
  sessionRecordings: 90,
  /** Buyer sessions (with their tab views and events) and page views/events. */
  buyerAnalytics: 730,
  /** Security audit trail: a full year plus a margin for an annual audit window. */
  auditLog: 400,
  /** OAuth authorization codes, after expiry or use. */
  oauthCodes: 1,
  /** OAuth tokens, after revocation or the end of their refresh lifetime. */
  oauthTokens: 30,
  /** Extracted text of a failed document import, kept for retries. */
  failedImportText: 30,
} as const;

export interface RetentionCutoffs {
  sessionRecordings: Date;
  buyerAnalytics: Date;
  auditLog: Date;
  oauthCodes: Date;
  oauthTokens: Date;
  failedImportText: Date;
  /** Single-use tokens (password reset, email verification, impersonation nonces) die at expiry. */
  expiredTokens: Date;
}

export function retentionCutoffs(now: Date): RetentionCutoffs {
  const before = (days: number) => new Date(now.getTime() - days * DAY);
  return {
    sessionRecordings: before(RETENTION_DAYS.sessionRecordings),
    buyerAnalytics: before(RETENTION_DAYS.buyerAnalytics),
    auditLog: before(RETENTION_DAYS.auditLog),
    oauthCodes: before(RETENTION_DAYS.oauthCodes),
    oauthTokens: before(RETENTION_DAYS.oauthTokens),
    failedImportText: before(RETENTION_DAYS.failedImportText),
    expiredTokens: now,
  };
}
