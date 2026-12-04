-- Sprint 2 intent model: explicit pricing tabs, a server-derived pricing
-- signal on the visitor, a one-shot notification claim per session, and an
-- index for recency-scoped (high-intent / range) visitor queries.
--
-- Idempotent on purpose: production already has BuyerVisitor.pricingTabViewed
-- (from an earlier preview build of this branch against the shared
-- Preview/Production DB, 2026-12-03 incident; a plain ADD COLUMN failed there
-- with 42701 and blocked every deploy). IF NOT EXISTS everywhere so this
-- applies cleanly both there and on a fresh database.
ALTER TABLE "Tab" ADD COLUMN IF NOT EXISTS "isPricing" BOOLEAN;
ALTER TABLE "BuyerVisitor" ADD COLUMN IF NOT EXISTS "pricingTabViewed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "BuyerSession" ADD COLUMN IF NOT EXISTS "notifiedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "BuyerVisitor_pageId_lastSeenAt_idx" ON "BuyerVisitor"("pageId", "lastSeenAt");
-- The pre-existing prod column was not created by this file; pin it to the
-- schema (DEFAULT false, NOT NULL) regardless of how it was made. NOT NULL is
-- set after the backfill below, which writes a boolean to every row.
ALTER TABLE "BuyerVisitor" ALTER COLUMN "pricingTabViewed" SET DEFAULT false;

-- Backfill: rescore every session and visitor with the recalibrated model
-- (engagement-score.ts computeSessionScore / visitorScoreFrom; tabs count
-- after MIN_SCORED_TAB_SECONDS = 3s of dwell, pricing via the multilingual
-- PRICING_NAME_PATTERN). The old model paid "came back" three times, so
-- stored scores were inflated; recomputing keeps old and new rows comparable.
WITH tabs AS (
  SELECT tv."sessionId",
         COUNT(DISTINCT tv."tabId") AS n,
         -- Same rule as sessionTabSignals: the current tab's explicit flag,
         -- else its current name; the stored name only for deleted tabs.
         BOOL_OR(COALESCE(t."isPricing", COALESCE(t."name", tv."tabName") ~* '(pric|fiyat|ücret|ucret|invest|yatırım|yatirim|preis|prix|tarif|precio|prezz|preço|preco|kosten|paket)')) AS pricing
  FROM "BuyerTabView" tv
  LEFT JOIN "Tab" t ON t."id" = tv."tabId"
  WHERE tv."duration" >= 3
  GROUP BY tv."sessionId"
), ev AS (
  SELECT e."sessionId",
         BOOL_OR(e."type" = 'CTA_CLICK') AS cta,
         BOOL_OR(e."type" = 'FILE_DOWNLOAD') AS file
  FROM "BuyerEvent" e
  WHERE e."type" IN ('CTA_CLICK', 'FILE_DOWNLOAD')
  GROUP BY e."sessionId"
), scored AS (
  SELECT s."id",
         LEAST(100,
           10
           + LEAST(CASE WHEN COALESCE(t.pricing, false) THEN GREATEST(COALESCE(t.n, 0) - 1, 0)
                        ELSE COALESCE(t.n, 0) END, 4) * 5
           + CASE WHEN COALESCE(t.pricing, false) THEN 15 ELSE 0 END
           + CASE WHEN COALESCE(ev.cta, false) THEN 20 ELSE 0 END
           + CASE WHEN COALESCE(ev.file, false) THEN 15 ELSE 0 END
           + CASE WHEN s."duration" >= 180 THEN 10 WHEN s."duration" >= 60 THEN 5 ELSE 0 END
           + CASE WHEN s."isReturn" THEN 10 ELSE 0 END
         ) AS score,
         COALESCE(t.pricing, false) AS pricing
  FROM "BuyerSession" s
  LEFT JOIN tabs t ON t."sessionId" = s."id"
  LEFT JOIN ev ON ev."sessionId" = s."id"
)
UPDATE "BuyerSession" s
SET "engagementScore" = scored.score
FROM scored
WHERE scored."id" = s."id";

UPDATE "BuyerVisitor" v
SET "engagementScore" = LEAST(100,
      COALESCE((SELECT MAX(s."engagementScore") FROM "BuyerSession" s WHERE s."visitorId" = v."id"), 0)
      + LEAST(10, GREATEST(v."totalSessions" - 1, 0) * 5)),
    "pricingTabViewed" = EXISTS (
      SELECT 1
      FROM "BuyerSession" s
      JOIN "BuyerTabView" tv ON tv."sessionId" = s."id"
      LEFT JOIN "Tab" t ON t."id" = tv."tabId"
      WHERE s."visitorId" = v."id"
        AND tv."duration" >= 3
        AND COALESCE(t."isPricing", COALESCE(t."name", tv."tabName") ~* '(pric|fiyat|ücret|ucret|invest|yatırım|yatirim|preis|prix|tarif|precio|prezz|preço|preco|kosten|paket)')
    );

ALTER TABLE "BuyerVisitor" ALTER COLUMN "pricingTabViewed" SET NOT NULL;

-- Sessions that already existed have had their notification (or never will).
UPDATE "BuyerSession" SET "notifiedAt" = "startedAt" WHERE "notifiedAt" IS NULL;
