import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleGenerateCarousel,
  handleGenerateGraphicCard,
  handleGeneratePromoStoryFromVideo,
  handleGenerateVideo,
  handleGetCarouselSlide,
  handleGetMediaFile,
  handleGetThumbnail,
  handlePublicSignedMedia,
  handleUploadImage,
} from './media.controller.js';

const carouselSchema = z.object({
  brandId: z.string().min(1),
  pillar: z.string().max(180).optional(),
  topic: z.string().max(600).optional(),
  slideCount: z.coerce.number().int().min(3).max(8).default(5),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).default('EN'),
  socialAccountId: z.string().optional(),
  agentic: z.boolean().optional().default(false),
  async: z.boolean().optional().default(false),
});

const graphicSchema = z.object({
  brandId: z.string().min(1),
  pillar: z.string().max(180).optional(),
  topic: z.string().max(600).optional(),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).default('EN'),
  socialAccountId: z.string().optional(),
  agentic: z.boolean().optional().default(false),
  async: z.boolean().optional().default(false),
});

const videoSchema = z.object({
  brandId: z.string().min(1),
  pillar: z.string().max(180).optional(),
  topic: z.string().max(600).optional(),
  targetDurationSec: z.coerce.number().int().min(15).max(300).default(45),
  aspectRatio: z.enum(['9:16', '16:9']).optional().default('9:16'),
  sceneCount: z.coerce.number().int().min(2).max(22).optional(),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).default('EN'),
  socialAccountId: z.string().optional(),
  enableTts: z.boolean().optional().default(true),
  renderEngine: z
    .enum(['AUTO_AGENTIC', 'STORY_EXPLAINER', 'REMOTION', 'BANG_MOTION', 'CARTOON_3D'])
    .optional()
    .default('STORY_EXPLAINER'),
  async: z.boolean().optional().default(false),
});

const uploadSchema = z.object({
  contentId: z.string().min(1),
  dataUrl: z.string().min(30),
  fileName: z.string().max(120).optional(),
  title: z.string().max(160).optional(),
});

const promoStoryFromVideoSchema = z.object({
  videoContentId: z.string().min(1),
  socialAccountId: z.string().optional(),
});

export function createMediaRouter() {
  const router = Router();

  // Signed short-lived public asset endpoint for Instagram Graph API container ingestion
  router.get('/public/:contentId/:slideIndex', handlePublicSignedMedia);

  router.use(requireAuth);

  router.post('/carousel/generate', validate({ body: carouselSchema }), handleGenerateCarousel);
  router.post('/graphic/generate', validate({ body: graphicSchema }), handleGenerateGraphicCard);
  router.post('/video/generate', validate({ body: videoSchema }), handleGenerateVideo);
  router.post(
    '/story/from-video',
    validate({ body: promoStoryFromVideoSchema }),
    handleGeneratePromoStoryFromVideo
  );
  router.post('/upload', validate({ body: uploadSchema }), handleUploadImage);
  router.get('/:contentId/file', handleGetMediaFile);
  router.get('/:contentId/thumbnail', handleGetThumbnail);
  router.get('/:contentId/slide/:slideIndex', handleGetCarouselSlide);

  return router;
}
