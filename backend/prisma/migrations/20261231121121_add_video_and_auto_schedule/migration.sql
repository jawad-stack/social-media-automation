-- AlterEnum
ALTER TYPE "ContentType" ADD VALUE 'VIDEO';

-- AlterEnum
ALTER TYPE "MediaAssetType" ADD VALUE 'SHORT_VIDEO_MP4';

-- AlterTable
ALTER TABLE "SocialAccount" ADD COLUMN     "autoScheduleEnabled" BOOLEAN NOT NULL DEFAULT true;
