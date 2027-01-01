import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCreateContent,
  handleGenerateContent,
  handleGetContent,
  handleListContent,
  handleManualQueue,
  handleMarkPublished,
  handlePublishContentAnyPlatform,
  handleRegenerateContent,
  handleRerunAgentStep,
  handleUpdateContent,
} from './content.controller.js';

const listQuerySchema = z.object({
  brandId: z.string().optional(),
  status: z
    .enum(['DRAFT', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED', 'PENDING_MANUAL', 'CANCELLED'])
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const generateSchema = z.object({
  brandId: z.string().min(1),
  pillar: z.string().max(180).optional(),
  topic: z.string().max(600).optional(),
  ideaId: z.string().optional(),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).default('EN'),
  socialAccountId: z.string().optional(),
  targetPlatform: z.enum(['LINKEDIN', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'YOUTUBE']).optional(),
  agentic: z.boolean().optional().default(false),
  async: z.boolean().optional().default(false),
});

const rerunStepSchema = z.object({
  stepId: z.enum([
    'novelty_scout',
    'story_concept',
    'script_writer',
    'art_director',
    'custom_illustrator',
    'voice_timing',
    'thumbnail_designer',
    'qa_critic',
  ]),
  instruction: z.string().max(500).optional().default(''),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).optional(),
  async: z.boolean().optional().default(true),
});

const createDraftSchema = z.object({
  brandId: z.string().min(1),
  title: z.string().min(3).max(160),
  hook: z.string().max(320).optional(),
  body: z.string().min(20).max(3000),
  hashtags: z.array(z.string().min(2).max(50)).max(15).optional(),
  contentPillar: z.string().max(120).optional(),
  contentType: z.enum(['TEXT', 'ARTICLE', 'IMAGE', 'CAROUSEL', 'VIDEO', 'STORY']).default('TEXT'),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).default('EN'),
  socialAccountId: z.string().optional(),
  targetPlatform: z.enum(['LINKEDIN', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'YOUTUBE']).optional(),
});

const updateDraftSchema = z
  .object({
    title: z.string().min(3).max(160).optional(),
    hook: z.string().max(320).optional(),
    body: z.string().min(20).max(3000).optional(),
    hashtags: z.array(z.string().min(2).max(50)).max(15).optional(),
    contentPillar: z.string().max(120).optional(),
    language: z.enum(['EN', 'UR', 'BILINGUAL']).optional(),
    socialAccountId: z.string().optional(),
  })
  .strict();

const regenerateSchema = z.object({
  instruction: z.string().max(400).optional(),
  language: z.enum(['EN', 'UR', 'BILINGUAL']).optional(),
});

const publishSchema = z.object({
  socialAccountIds: z.array(z.string().min(1)).max(10).optional(),
});

const markPublishedSchema = z.object({
  externalPostUrl: z.string().url().optional().or(z.literal('')),
  externalPostId: z.string().max(200).optional(),
  publishedAt: z.string().datetime().optional(),
});

export function createContentRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', validate({ query: listQuerySchema }), handleListContent);
  router.get('/manual-queue', handleManualQueue);
  router.post('/generate', validate({ body: generateSchema }), handleGenerateContent);
  router.post('/', validate({ body: createDraftSchema }), handleCreateContent);
  router.get('/:id', handleGetContent);
  router.patch('/:id', validate({ body: updateDraftSchema }), handleUpdateContent);
  router.post('/:id/regenerate', validate({ body: regenerateSchema }), handleRegenerateContent);
  router.post('/:id/rerun-agent-step', validate({ body: rerunStepSchema }), handleRerunAgentStep);
  router.post('/:id/mark-published', validate({ body: markPublishedSchema }), handleMarkPublished);
  router.post('/:id/publish', validate({ body: publishSchema }), handlePublishContentAnyPlatform);

  return router;
}
