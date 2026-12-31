-- AlterEnum
ALTER TYPE "Platform" ADD VALUE 'TIKTOK';

-- AlterTable
ALTER TABLE "OAuthState" ADD COLUMN     "codeVerifierEncrypted" TEXT;
