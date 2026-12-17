-- CreateEnum
CREATE TYPE "MediaAssetType" AS ENUM ('CAROUSEL_PDF', 'GRAPHIC_CARD_PNG', 'UPLOADED_IMAGE');

-- AlterEnum
ALTER TYPE "ContentType" ADD VALUE 'CAROUSEL';

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "assetType" "MediaAssetType" NOT NULL,
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "slideData" JSONB,
    "binaryData" BYTEA NOT NULL,
    "externalUrn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_contentId_key" ON "MediaAsset"("contentId");

-- CreateIndex
CREATE INDEX "MediaAsset_assetType_createdAt_idx" ON "MediaAsset"("assetType", "createdAt");

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
