import { getPrisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import { computeContentHash } from '../../utils/textSimilarity.js';
import { generateWeeklyBatchForBrand } from '../ai/ai.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { discoverTopicsForBrand } from '../research/research.service.js';
import { computeNextScheduleSlots } from '../scheduler/scheduler.timezone.js';
import { scheduleContentItem } from '../scheduler/scheduler.service.js';

/**
 * Generate up to `brand.postsPerWeek` (default 3) weekly posts per active brand,
 * skipping slots already populated in the upcoming 7-day window.
 */
export async function runWeeklyContentGenerationJob(deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const now = deps.now || new Date();
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const brands = await prisma.brand.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });

  const summary = [];

  for (const brand of brands) {
    // Count already scheduled/published/manual-pending posts in the next 7 days
    const existingThisWeek = await prisma.content.count({
      where: {
        brandId: brand.id,
        scheduledAt: { gte: now, lte: weekAhead },
        status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
      },
    });

    const needed = Math.max(0, (brand.postsPerWeek || 3) - existingThisWeek);
    if (needed === 0) {
      summary.push({ brandSlug: brand.slug, needed: 0, created: 0, skipped: 'WEEK_ALREADY_FILLED' });
      continue;
    }

    // Best-effort RSS topic discovery first
    try {
      await discoverTopicsForBrand(brand.userId, brand.id, { limitPerFeed: 2 }, deps);
    } catch (error) {
      logger.warn('Weekly topic discovery failed cleanly', { brandSlug: brand.slug, error: error.message });
    }

    const recentPosts = await prisma.content.findMany({
      where: { brandId: brand.id },
      select: { id: true, title: true, hook: true, body: true, contentHash: true },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const availableIdeas = await prisma.contentIdea.findMany({
      where: { brandId: brand.id, status: { in: ['NEW', 'APPROVED'] } },
      orderBy: [{ relevanceScore: 'desc' }, { createdAt: 'desc' }],
      take: needed,
    });

    const batch = await generateWeeklyBatchForBrand(
      {
        brand,
        userId: brand.userId,
        count: needed,
        recentPosts,
        availableIdeas,
      },
      deps
    );

    const occupied = await prisma.content.findMany({
      where: {
        brandId: brand.id,
        status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
        scheduledAt: { not: null },
      },
      select: { scheduledAt: true },
    });

    const slots = computeNextScheduleSlots({
      postingDays: brand.postingDays,
      postingTime: brand.postingTime,
      timezone: brand.timezone,
      fromDate: now,
      count: batch.generated.length,
      occupiedTimestamps: occupied.map((o) => o.scheduledAt),
    });

    let scheduledCount = 0;
    for (let i = 0; i < batch.generated.length; i += 1) {
      const item = batch.generated[i];
      const slot = slots[i];
      const created = await prisma.content.create({
        data: {
          brandId: brand.id,
          socialAccountId: brand.defaultAccountId,
          ideaId: item.ideaId,
          title: item.post.title,
          hook: item.post.hook,
          body: item.post.body,
          hashtags: item.post.hashtags,
          contentPillar: item.post.contentPillar,
          contentType: 'TEXT',
          language: 'EN',
          status: 'DRAFT',
          aiGenerated: true,
          aiModel: item.model,
          aiReasoning: item.post.reasoning,
          contentHash: computeContentHash(item.post.body),
        },
      });

      if (item.ideaId) {
        await prisma.contentIdea.update({
          where: { id: item.ideaId },
          data: { status: 'USED' },
        });
      }

      if (slot) {
        await scheduleContentItem(
          brand.userId,
          { contentId: created.id, scheduledAt: slot.toISOString() },
          prisma
        );
        scheduledCount += 1;
      }
    }

    await recordActivity(
      {
        userId: brand.userId,
        action: 'WEEKLY_GENERATION_COMPLETED',
        entityType: 'Brand',
        entityId: brand.id,
        metadata: {
          needed,
          generatedCount: batch.generated.length,
          scheduledCount,
          abortedDueToQuota: batch.abortedDueToQuota,
        },
      },
      prisma
    );

    summary.push({
      brandSlug: brand.slug,
      needed,
      created: batch.generated.length,
      scheduled: scheduledCount,
      abortedDueToQuota: batch.abortedDueToQuota,
    });

    if (batch.abortedDueToQuota) {
      break;
    }
  }

  return { brands: summary };
}

/**
 * Scan connected accounts for tokens expiring within 7 days and raise in-app notifications.
 */
export async function checkExpiringTokensJob(prisma = getPrisma(), now = new Date()) {
  const warningWindowEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const expiring = await prisma.socialAccount.findMany({
    where: {
      connectionStatus: 'CONNECTED',
      tokenExpiresAt: { not: null, lte: warningWindowEnd },
    },
  });

  let alerted = 0;
  for (const account of expiring) {
    const isExpired = account.tokenExpiresAt <= now;
    if (isExpired) {
      await prisma.socialAccount.update({
        where: { id: account.id },
        data: {
          connectionStatus: 'EXPIRED',
          publishingEnabled: false,
          capabilityReason: 'OAuth token expired; reconnect required',
        },
      });
    }

    const existingRecentAlert = await prisma.notification.findFirst({
      where: {
        userId: account.userId,
        type: isExpired ? 'TOKEN_EXPIRED' : 'TOKEN_EXPIRING_SOON',
        createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      },
    });

    if (!existingRecentAlert) {
      await prisma.notification.create({
        data: {
          userId: account.userId,
          type: isExpired ? 'TOKEN_EXPIRED' : 'TOKEN_EXPIRING_SOON',
          title: isExpired
            ? `${account.accountName} token expired`
            : `${account.accountName} token expiring soon`,
          message: isExpired
            ? 'Reconnect LinkedIn in Social Accounts to restore automated publishing.'
            : `Token expires on ${account.tokenExpiresAt.toISOString().slice(0, 10)}. Reconnect soon to prevent interruptions.`,
          metadata: { socialAccountId: account.id },
        },
      });
      alerted += 1;
    }
  }

  return { scanned: expiring.length, alerted };
}
