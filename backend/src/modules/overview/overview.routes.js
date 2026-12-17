import { Router } from 'express';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { sanitizeAccountForClient } from '../linkedin/linkedin.service.js';

export function createOverviewRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const userId = req.user.id;
      const now = new Date();
      const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const [
        accounts,
        scheduledThisWeek,
        publishedCount,
        failedCount,
        pendingManualCount,
        aiGeneratedCount,
        upcomingPosts,
        recentLogs,
        unreadNotifications,
      ] = await Promise.all([
        prisma.socialAccount.findMany({
          where: { userId },
          orderBy: { accountType: 'asc' },
        }),
        prisma.content.count({
          where: {
            brand: { userId },
            status: { in: ['SCHEDULED', 'PENDING_MANUAL'] },
            scheduledAt: { gte: now, lte: weekEnd },
          },
        }),
        prisma.content.count({
          where: { brand: { userId }, status: 'PUBLISHED' },
        }),
        prisma.content.count({
          where: { brand: { userId }, status: 'FAILED' },
        }),
        prisma.content.count({
          where: { brand: { userId }, status: 'PENDING_MANUAL' },
        }),
        prisma.content.count({
          where: { brand: { userId }, aiGenerated: true },
        }),
        prisma.content.findMany({
          where: {
            brand: { userId },
            status: { in: ['SCHEDULED', 'PENDING_MANUAL'] },
            scheduledAt: { not: null },
          },
          select: {
            id: true,
            title: true,
            status: true,
            scheduledAt: true,
            contentPillar: true,
            brand: { select: { id: true, name: true, slug: true, brandType: true, timezone: true } },
          },
          orderBy: { scheduledAt: 'asc' },
          take: 10,
        }),
        prisma.activityLog.findMany({
          where: { OR: [{ userId }, { userId: null }] },
          orderBy: { createdAt: 'desc' },
          take: 12,
        }),
        prisma.notification.findMany({
          where: { userId, isRead: false },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
      ]);

      res.status(200).json({
        success: true,
        data: {
          kpis: {
            connectedAccounts: accounts.filter((a) => a.connectionStatus === 'CONNECTED').length,
            totalAccounts: accounts.length,
            scheduledThisWeek,
            publishedCount,
            failedCount,
            pendingManualCount,
            aiGeneratedCount,
          },
          accounts: accounts.map(sanitizeAccountForClient),
          upcomingPosts,
          recentLogs,
          unreadNotifications,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
