-- "Your contact" rep card toggle on published pages (default: shown).
-- Idempotent: safe if the column already exists on a shared database.
ALTER TABLE "Page" ADD COLUMN IF NOT EXISTS "showContact" BOOLEAN NOT NULL DEFAULT true;
