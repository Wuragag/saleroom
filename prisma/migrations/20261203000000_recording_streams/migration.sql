-- Session replay: one stream per page load so concurrent tabs of a resumed
-- session no longer overwrite each other's chunks; byteSize enables a
-- per-session storage cap.
ALTER TABLE "SessionRecording" ADD COLUMN "streamId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "SessionRecording" ADD COLUMN "byteSize" INTEGER NOT NULL DEFAULT 0;
UPDATE "SessionRecording" SET "byteSize" = octet_length("data");

DROP INDEX IF EXISTS "SessionRecording_sessionId_chunkIndex_key";
CREATE UNIQUE INDEX "SessionRecording_sessionId_streamId_chunkIndex_key"
  ON "SessionRecording"("sessionId", "streamId", "chunkIndex");
