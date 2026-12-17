import { Router } from 'express';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { NotFoundError } from '../../utils/errors.js';

export function createNotificationsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const items = await prisma.notification.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      res.status(200).json({ success: true, data: { items } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/read', async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const existing = await prisma.notification.findFirst({
        where: { id: req.params.id, userId: req.user.id },
      });
      if (!existing) {
        throw new NotFoundError('Notification not found', 'NOTIFICATION_NOT_FOUND');
      }
      const updated = await prisma.notification.update({
        where: { id: existing.id },
        data: { isRead: true },
      });
      res.status(200).json({ success: true, data: { item: updated } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/read-all', async (req, res, next) => {
    try {
      const prisma = getPrisma();
      await prisma.notification.updateMany({
        where: { userId: req.user.id, isRead: false },
        data: { isRead: true },
      });
      res.status(200).json({ success: true, data: { updated: true } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
