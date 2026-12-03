-- Two-factor authentication (TOTP) on User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mfaSecret" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mfaPendingSecret" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mfaEnabledAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mfaLastStep" INTEGER;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mfaRecoveryCodes" TEXT NOT NULL DEFAULT '[]';

-- Audit log context: tenant, client IP, user agent
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "teamId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "ip" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "userAgent" TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS "AuditLog_teamId_createdAt_idx" ON "AuditLog"("teamId", "createdAt");
