import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { getAnalyticsOverview } from './analytics.service.js';

const querySchema = z.object({
  brandId: z.string().optional(),
  days: z.coerce.number().int().min(1).max(365).optional(),
});

export function createAnalyticsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', validate({ query: querySchema }), async (req, res, next) => {
    try {
      const data = await getAnalyticsOverview(req.user.id, req.query);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
