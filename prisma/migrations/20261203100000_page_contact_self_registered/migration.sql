-- Contacts created at the email gate by an unverified visitor. Existing rows
-- default to false: their origin is unknown, and rotating their tokens would
-- break links already sent.
ALTER TABLE "PageContact" ADD COLUMN IF NOT EXISTS "selfRegistered" BOOLEAN NOT NULL DEFAULT false;
