-- Session replay: one stream per page load so concurrent tabs of a resumed
-- session no longer overwrite each other's chunks; byteSize enables a
-- per-session storage cap.
--
-- Idempotent on purpose: production already has these objects, applied by an
-- earlier preview build under the name 20261203000000_recording_streams
-- (shared Preview/Production DB, 2026-12-03 incident). Every statement must be
-- a no-op where the object exists and a normal create on a fresh database.
ALTER TABLE "SessionRecording" ADD COLUMN IF NOT EXISTS "streamId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "SessionRecording" ADD COLUMN IF NOT EXISTS "byteSize" INTEGER NOT NULL DEFAULT 0;
-- Only rows still at the default: chunks written since the columns first
-- appeared already carry their real size (recording route sets it).
UPDATE "SessionRecording" SET "byteSize" = octet_length("data") WHERE "byteSize" = 0;

DROP INDEX IF EXISTS "SessionRecording_sessionId_chunkIndex_key";
CREATE UNIQUE INDEX IF NOT EXISTS "SessionRecording_sessionId_streamId_chunkIndex_key"
  ON "SessionRecording"("sessionId", "streamId", "chunkIndex");
