-- Baseline for objects that exist in production but were never captured in a
-- migration (they were created with `prisma db push`): the PageContact table
-- and BuyerVisitor.contactId. Without this, `prisma migrate deploy` on an
-- empty database fails at 20260730000001_contacts_companies
-- (relation "PageContact" does not exist), so no new environment, staging or
-- disaster-recovery rebuild could be created from the migration history.
--
-- Every statement is idempotent: on databases that already have these
-- objects (production) this migration is a no-op.

CREATE TABLE IF NOT EXISTS "PageContact" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "company" TEXT,
    "refToken" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PageContact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PageContact_refToken_key" ON "PageContact"("refToken");
CREATE INDEX IF NOT EXISTS "PageContact_pageId_idx" ON "PageContact"("pageId");
CREATE UNIQUE INDEX IF NOT EXISTS "PageContact_pageId_email_key" ON "PageContact"("pageId", "email");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PageContact_pageId_fkey') THEN
    ALTER TABLE "PageContact" ADD CONSTRAINT "PageContact_pageId_fkey"
      FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "BuyerVisitor" ADD COLUMN IF NOT EXISTS "contactId" TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BuyerVisitor_contactId_fkey') THEN
    ALTER TABLE "BuyerVisitor" ADD CONSTRAINT "BuyerVisitor_contactId_fkey"
      FOREIGN KEY ("contactId") REFERENCES "PageContact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "BuyerVisitor_contactId_idx" ON "BuyerVisitor"("contactId");

-- Other db-push-only objects found by diffing a migrate-deployed empty
-- database against schema.prisma. Nothing later depends on them; they're
-- here so a fresh database matches the schema exactly.

ALTER TABLE "Page" ADD COLUMN IF NOT EXISTS "requireEmail" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "hasSeenTour" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "MutualActionPlan" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'Mutual Action Plan',
    "closeDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MutualActionPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "MapItem" (
    "id" TEXT NOT NULL,
    "mapId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ownerType" TEXT NOT NULL DEFAULT 'seller',
    "ownerName" TEXT NOT NULL DEFAULT '',
    "dueDate" TIMESTAMP(3),
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MapItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MutualActionPlan_pageId_key" ON "MutualActionPlan"("pageId");
CREATE INDEX IF NOT EXISTS "MapItem_mapId_order_idx" ON "MapItem"("mapId", "order");
CREATE INDEX IF NOT EXISTS "FormSubmission_pageId_createdAt_idx" ON "FormSubmission"("pageId", "createdAt");
CREATE INDEX IF NOT EXISTS "PageView_pageId_createdAt_idx" ON "PageView"("pageId", "createdAt");
CREATE INDEX IF NOT EXISTS "SyncedBlock_createdById_idx" ON "SyncedBlock"("createdById");
CREATE INDEX IF NOT EXISTS "TeamMember_userId_idx" ON "TeamMember"("userId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MutualActionPlan_pageId_fkey') THEN
    ALTER TABLE "MutualActionPlan" ADD CONSTRAINT "MutualActionPlan_pageId_fkey"
      FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MapItem_mapId_fkey') THEN
    ALTER TABLE "MapItem" ADD CONSTRAINT "MapItem_mapId_fkey"
      FOREIGN KEY ("mapId") REFERENCES "MutualActionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
