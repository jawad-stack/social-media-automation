import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCreateBrand,
  handleGetBrand,
  handleListBrands,
  handleUpdateBrand,
} from './brands.controller.js';

const createBrandSchema = z
  .object({
    name: z.string().min(2).max(120),
    description: z.string().min(5).max(1000).optional(),
    brandType: z.enum(['PERSONAL', 'COMPANY']).default('PERSONAL'),
    toneOfVoice: z.string().min(5).max(1500).optional(),
    targetAudience: z.string().min(5).max(1000).optional(),
    contentPillars: z.array(z.string().min(2).max(120)).min(1).max(12).optional(),
    topics: z.array(z.string().min(2).max(120)).min(1).max(25).optional(),
    languagePreferences: z.string().min(2).max(300).optional(),
    hashtags: z.array(z.string().min(2).max(60)).max(20).optional(),
    postingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    postingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    timezone: z.string().min(2).max(80).optional(),
    postsPerWeek: z.number().int().min(0).max(7).optional(),
    defaultAccountId: z.string().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const updateBrandSchema = z
  .object({
    name: z.string().min(2).max(120).optional(),
    description: z.string().min(5).max(1000).optional(),
    toneOfVoice: z.string().min(5).max(1500).optional(),
    targetAudience: z.string().min(5).max(1000).optional(),
    contentPillars: z.array(z.string().min(2).max(120)).min(1).max(12).optional(),
    topics: z.array(z.string().min(2).max(120)).min(1).max(25).optional(),
    languagePreferences: z.string().min(2).max(300).optional(),
    hashtags: z.array(z.string().min(2).max(60)).max(20).optional(),
    postingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    postingTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'postingTime must be HH:MM (24-hour)')
      .optional(),
    timezone: z.string().min(2).max(80).optional(),
    postsPerWeek: z.number().int().min(0).max(7).optional(),
    autoScheduleStartAt: z.string().datetime().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export function createBrandsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', handleListBrands);
  router.post('/', validate({ body: createBrandSchema }), handleCreateBrand);
  router.get('/:id', handleGetBrand);
  router.patch('/:id', validate({ body: updateBrandSchema }), handleUpdateBrand);

  return router;
}
