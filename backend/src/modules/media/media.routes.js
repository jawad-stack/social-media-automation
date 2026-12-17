import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleGenerateCarousel,
  handleGenerateGraphicCard,
  handleGetMediaFile,
  handleUploadImage,
} from './media.controller.js';

const carouselSchema = z.object({
  brandId: z.string().min(1),
  pillar: z.string().max(120).optional(),
  topic: z.string().max(240).optional(),
  slideCount: z.coerce.number().int().min(3).max(8).default(5),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).default('EN'),
});

const graphicSchema = z.object({
  brandId: z.string().min(1),
  pillar: z.string().max(120).optional(),
  topic: z.string().max(240).optional(),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).default('EN'),
});

const uploadSchema = z.object({
  contentId: z.string().min(1),
  dataUrl: z.string().min(30),
  fileName: z.string().max(120).optional(),
  title: z.string().max(160).optional(),
});

export function createMediaRouter() {
  const router = Router();
  router.use(requireAuth);

  router.post('/carousel/generate', validate({ body: carouselSchema }), handleGenerateCarousel);
  router.post('/graphic/generate', validate({ body: graphicSchema }), handleGenerateGraphicCard);
  router.post('/upload', validate({ body: uploadSchema }), handleUploadImage);
  router.get('/:contentId/file', handleGetMediaFile);

  return router;
}
