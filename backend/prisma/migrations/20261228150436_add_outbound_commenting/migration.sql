-- AlterTable
ALTER TABLE "CommentEngagement" ADD COLUMN     "engagementType" TEXT NOT NULL DEFAULT 'INBOUND_REPLY',
ADD COLUMN     "externalPostUrl" TEXT;

-- CreateIndex
CREATE INDEX "CommentEngagement_engagementType_capturedAt_idx" ON "CommentEngagement"("engagementType", "capturedAt");
