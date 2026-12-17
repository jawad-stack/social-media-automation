import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleDiscoverTopics,
  handleGenerateAiIdeas,
  handleListIdeas,
  handleUpdateIdeaStatus,
} from './research.controller.js';

const listIdeasSchema = z.object({
  brandId: z.string().optional(),
  status: z.enum(['NEW', 'APPROVED', 'USED', 'DISMISSED']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const discoverSchema = z.object({
  brandId: z.string().min(1),
  limitPerFeed: z.number().int().min(1).max(10).default(3),
  useAiAnalysis: z.boolean().default(true),
});

const generateIdeasSchema = z.object({
  brandId: z.string().min(1),
  count: z.number().int().min(1).max(10).default(5),
});

const updateStatusSchema = z.object({
  status: z.enum(['NEW', 'APPROVED', 'USED', 'DISMISSED']),
});

export function createResearchRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/ideas', validate({ query: listIdeasSchema }), handleListIdeas);
  router.post('/discover', validate({ body: discoverSchema }), handleDiscoverTopics);
  router.post('/ideas/generate', validate({ body: generateIdeasSchema }), handleGenerateAiIdeas);
  router.patch('/ideas/:id', validate({ body: updateStatusSchema }), handleUpdateIdeaStatus);

  return router;
}
