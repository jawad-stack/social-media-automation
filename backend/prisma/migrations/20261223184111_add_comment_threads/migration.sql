-- AlterTable
ALTER TABLE "CommentEngagement" ADD COLUMN     "chosenReply" TEXT,
ADD COLUMN     "customPostContext" TEXT,
ADD COLUMN     "parentId" TEXT,
ADD COLUMN     "threadId" TEXT;

-- CreateIndex
CREATE INDEX "CommentEngagement_threadId_capturedAt_idx" ON "CommentEngagement"("threadId", "capturedAt");

-- CreateIndex
CREATE INDEX "CommentEngagement_parentId_idx" ON "CommentEngagement"("parentId");

-- AddForeignKey
ALTER TABLE "CommentEngagement" ADD CONSTRAINT "CommentEngagement_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "CommentEngagement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
