-- Authentication hardening (security review 2026-12-03).

-- ── Store only hashes of password-reset and invite tokens ──
-- Renamed in place and hashed with SHA-256 (hex), the same digest the app
-- computes, so outstanding reset links and pending invites keep working.
DROP INDEX "PasswordResetToken_token_key";
ALTER TABLE "PasswordResetToken" RENAME COLUMN "token" TO "tokenHash";
UPDATE "PasswordResetToken" SET "tokenHash" = encode(sha256(convert_to("tokenHash", 'UTF8')), 'hex');
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

DROP INDEX "TeamInvite_token_key";
ALTER TABLE "TeamInvite" RENAME COLUMN "token" TO "tokenHash";
UPDATE "TeamInvite" SET "tokenHash" = encode(sha256(convert_to("tokenHash", 'UTF8')), 'hex');
CREATE UNIQUE INDEX "TeamInvite_tokenHash_key" ON "TeamInvite"("tokenHash");

-- ── Email verification + session versioning ──
-- Existing users start unverified on purpose: nothing proves they own their
-- address. Verification is only required to accept a team invite.
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "EmailVerificationToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmailVerificationToken_tokenHash_key" ON "EmailVerificationToken"("tokenHash");
CREATE INDEX "EmailVerificationToken_userId_idx" ON "EmailVerificationToken"("userId");
ALTER TABLE "EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Audit log (no FKs: entries outlive the users they name) ──
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorEmail" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "targetUserId" TEXT,
    "meta" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");
CREATE INDEX "AuditLog_targetUserId_createdAt_idx" ON "AuditLog"("targetUserId", "createdAt");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
