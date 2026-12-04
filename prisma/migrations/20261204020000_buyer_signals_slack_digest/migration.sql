-- Sprint 3: buyer signals (forwarded link / new stakeholder), Slack alerts,
-- daily digest bookkeeping, cached AI deal summaries.

-- AlterTable
ALTER TABLE "BuyerVisitor" ADD COLUMN     "ctaAlertedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "aiSummary" TEXT,
ADD COLUMN     "aiSummaryAt" TIMESTAMP(3),
ADD COLUMN     "aiSummaryStartedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PageContact" ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'SELLER';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "digestEmails" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "lastDigestAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "BuyerSignal" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "contactId" TEXT,
    "visitorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuyerSignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlackIntegration" (
    "id" TEXT NOT NULL,
    "teamId" TEXT,
    "userId" TEXT,
    "webhookUrl" TEXT NOT NULL,
    "notifyViews" BOOLEAN NOT NULL DEFAULT true,
    "notifyIntent" BOOLEAN NOT NULL DEFAULT true,
    "notifySignals" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SlackIntegration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BuyerSignal_pageId_createdAt_idx" ON "BuyerSignal"("pageId", "createdAt");

-- CreateIndex
CREATE INDEX "BuyerSignal_contactId_idx" ON "BuyerSignal"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "SlackIntegration_teamId_key" ON "SlackIntegration"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "SlackIntegration_userId_key" ON "SlackIntegration"("userId");

-- AddForeignKey
ALTER TABLE "BuyerSignal" ADD CONSTRAINT "BuyerSignal_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerSignal" ADD CONSTRAINT "BuyerSignal_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "PageContact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerSignal" ADD CONSTRAINT "BuyerSignal_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "BuyerVisitor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackIntegration" ADD CONSTRAINT "SlackIntegration_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackIntegration" ADD CONSTRAINT "SlackIntegration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Visitors who already clicked a CTA were (or never will be) alerted for it.
UPDATE "BuyerVisitor" SET "ctaAlertedAt" = "lastSeenAt" WHERE "ctaClicked" = true;
