import { getPrisma } from '../../config/prisma.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { computeContentHash } from '../../utils/textSimilarity.js';
import { generateBrandCarousel, generateBrandGraphicCard } from '../ai/ai.service.js';
import { getBrandById } from '../brands/brands.service.js';
import { sanitizeContentForClient } from '../content/content.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { renderCarouselPdfBuffer, renderGraphicCardPngBuffer } from './media.renderer.js';

const MAX_UPLOAD_BYTES = 2.5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

function sanitizeAssetMetadata(asset) {
  if (!asset) return null;
  const { binaryData: _bytes, ...meta } = asset;
  return meta;
}

function slugifyFileName(title, ext) {
  const base = String(title || 'linkedin-asset')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
  return `${base || 'linkedin-asset'}.${ext}`;
}

/**
 * Generate a complete AI Carousel (caption + slides + PDF binary) and save it as a DRAFT Content + MediaAsset.
 */
export async function generateCarouselPost(
  userId,
  { brandId, pillar, topic, slideCount = 5, language = 'EN' },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);

  const { carousel, model } = await generateBrandCarousel(
    { brand, pillar, topic, slideCount, language },
    deps
  );

  const pdfBuffer = await renderCarouselPdfBuffer({
    eyebrow: carousel.eyebrow,
    carouselTitle: carousel.carouselTitle,
    highlightPhrase: carousel.highlightPhrase,
    subtitle: carousel.subtitle,
    brandName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
    authorSubtitle: brand.description,
    brandType: brand.brandType,
    slides: carousel.slides,
  });

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: brand.defaultAccountId,
        title: carousel.title,
        hook: carousel.hook,
        body: carousel.body,
        hashtags: carousel.hashtags,
        contentPillar: carousel.contentPillar,
        contentType: 'CAROUSEL',
        language,
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: model,
        aiReasoning: carousel.reasoning,
        contentHash: computeContentHash(carousel.body),
      },
    });

    const asset = await tx.mediaAsset.create({
      data: {
        contentId: content.id,
        assetType: 'CAROUSEL_PDF',
        title: carousel.carouselTitle,
        fileName: slugifyFileName(carousel.carouselTitle, 'pdf'),
        mimeType: 'application/pdf',
        sizeBytes: pdfBuffer.length,
        slideData: {
          eyebrow: carousel.eyebrow,
          carouselTitle: carousel.carouselTitle,
          highlightPhrase: carousel.highlightPhrase,
          subtitle: carousel.subtitle,
          slides: carousel.slides,
        },
        binaryData: pdfBuffer,
      },
    });

    return { content, asset };
  });

  await recordActivity(
    {
      userId,
      action: 'AI_CAROUSEL_GENERATED',
      entityType: 'Content',
      entityId: created.content.id,
      metadata: { brandId: brand.id, slideCount: carousel.slides.length, sizeBytes: pdfBuffer.length },
    },
    prisma
  );

  return {
    item: {
      ...sanitizeContentForClient(created.content),
      mediaAsset: sanitizeAssetMetadata(created.asset),
    },
  };
}

/**
 * Generate an AI Graphic Card (caption + card layout + 1200x1200 PNG) and save it as a DRAFT Content + MediaAsset.
 */
export async function generateGraphicCardPost(
  userId,
  { brandId, pillar, topic, language = 'EN' },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);

  const { graphic, model } = await generateBrandGraphicCard(
    { brand, pillar, topic, language },
    deps
  );

  const pngBuffer = renderGraphicCardPngBuffer({
    card: graphic.card,
    brandName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
    authorSubtitle: brand.description,
    brandType: brand.brandType,
  });

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: brand.defaultAccountId,
        title: graphic.title,
        hook: graphic.hook,
        body: graphic.body,
        hashtags: graphic.hashtags,
        contentPillar: graphic.contentPillar,
        contentType: 'IMAGE',
        language,
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: model,
        aiReasoning: graphic.reasoning,
        contentHash: computeContentHash(graphic.body),
      },
    });

    const asset = await tx.mediaAsset.create({
      data: {
        contentId: content.id,
        assetType: 'GRAPHIC_CARD_PNG',
        title: graphic.card.headline,
        fileName: slugifyFileName(graphic.card.headline, 'png'),
        mimeType: 'image/png',
        sizeBytes: pngBuffer.length,
        slideData: graphic.card,
        binaryData: pngBuffer,
      },
    });

    return { content, asset };
  });

  await recordActivity(
    {
      userId,
      action: 'AI_GRAPHIC_CARD_GENERATED',
      entityType: 'Content',
      entityId: created.content.id,
      metadata: { brandId: brand.id, sizeBytes: pngBuffer.length },
    },
    prisma
  );

  return {
    item: {
      ...sanitizeContentForClient(created.content),
      mediaAsset: sanitizeAssetMetadata(created.asset),
    },
  };
}

/**
 * Attach a user-uploaded PNG/JPEG/WebP image (data URL or base64) to an existing or new Content draft.
 */
export async function attachUploadedImageToContent(
  userId,
  { contentId, dataUrl, fileName = 'upload.png', title = 'Attached Image' },
  prisma = getPrisma()
) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!match) {
    throw new BadRequestError(
      'Image must be a valid base64 data URL (PNG, JPEG, or WebP)',
      'INVALID_IMAGE_DATA'
    );
  }

  const mimeType = match[1];
  if (!ALLOWED_IMAGE_MIME.has(mimeType)) {
    throw new BadRequestError('Unsupported image format', 'UNSUPPORTED_MIME');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new BadRequestError('Image must be non-empty and <= 2.5 MB', 'IMAGE_TOO_LARGE');
  }

  const content = await prisma.content.findFirst({
    where: { id: contentId, brand: { userId } },
  });
  if (!content) {
    throw new NotFoundError('Content item not found', 'CONTENT_NOT_FOUND');
  }

  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1];
  const safeName = slugifyFileName(fileName.replace(/\.[^.]+$/, ''), ext);

  const asset = await prisma.$transaction(async (tx) => {
    await tx.content.update({
      where: { id: content.id },
      data: { contentType: 'IMAGE' },
    });

    return tx.mediaAsset.upsert({
      where: { contentId: content.id },
      update: {
        assetType: 'UPLOADED_IMAGE',
        title,
        fileName: safeName,
        mimeType,
        sizeBytes: buffer.length,
        slideData: null,
        binaryData: buffer,
        externalUrn: null,
      },
      create: {
        contentId: content.id,
        assetType: 'UPLOADED_IMAGE',
        title,
        fileName: safeName,
        mimeType,
        sizeBytes: buffer.length,
        binaryData: buffer,
      },
    });
  });

  await recordActivity(
    {
      userId,
      action: 'MEDIA_IMAGE_ATTACHED',
      entityType: 'Content',
      entityId: content.id,
      metadata: { mimeType, sizeBytes: buffer.length },
    },
    prisma
  );

  return sanitizeAssetMetadata(asset);
}

/**
 * Retrieve raw binary data + metadata for previewing or downloading an attached MediaAsset.
 */
export async function getMediaAssetFile(userId, contentId, prisma = getPrisma()) {
  const asset = await prisma.mediaAsset.findFirst({
    where: {
      contentId,
      content: { brand: { userId } },
    },
  });

  if (!asset) {
    throw new NotFoundError('No media asset attached to this content', 'MEDIA_NOT_FOUND');
  }

  return asset;
}
