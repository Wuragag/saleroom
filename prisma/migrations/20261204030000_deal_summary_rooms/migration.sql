-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "aiSummaryRoomIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

