-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Platform" ADD VALUE 'FACEBOOK';
ALTER TYPE "Platform" ADD VALUE 'INSTAGRAM';

-- AlterTable
ALTER TABLE "Content" ADD COLUMN     "targetPlatform" "Platform" NOT NULL DEFAULT 'LINKEDIN';

-- AlterTable
ALTER TABLE "OAuthState" ADD COLUMN     "platform" "Platform" NOT NULL DEFAULT 'LINKEDIN';
