import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

const querySchema = z.object({
  level: z.enum(['INFO', 'WARN', 'ERROR']).optional(),
  entityType: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export function createLogsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', validate({ query: querySchema }), async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const { level, entityType, limit = 80 } = req.query;

      const items = await prisma.activityLog.findMany({
        where: {
          OR: [{ userId: req.user.id }, { userId: null }],
          ...(level ? { level } : {}),
          ...(entityType ? { entityType } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit),
      });

      res.status(200).json({ success: true, data: { items } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
