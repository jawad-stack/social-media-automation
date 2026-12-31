import { getPrisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import { computeContentHash } from '../../utils/textSimilarity.js';
import { AIQuotaExhaustedError, generateBrandPost } from '../ai/ai.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { generateCarouselPost, generateGraphicCardPost } from '../media/media.service.js';
import { discoverTopicsForBrand } from '../research/research.service.js';
import { computeNextScheduleSlots } from '../scheduler/scheduler.timezone.js';
import { scheduleContentItem } from '../scheduler/scheduler.service.js';
import { runWeeklyPortfolioBlogGenerationJob } from '../blog-autopilot/blogAutopilot.service.js';

const WEEKLY_FORMAT_ROTATION = ['CAROUSEL', 'IMAGE', 'TEXT'];

/**
 * Determine which post formats to generate for the remaining weekly slots,
 * targeting a balanced 1 Carousel + 1 Graphic Card + 1 Text mix.
 */
export function selectWeeklyFormats(existingTypes = [], neededCount = 3) {
  const remainingPool = [...WEEKLY_FORMAT_ROTATION];
  for (const existing of existingTypes) {
    const idx = remainingPool.indexOf(existing);
    if (idx !== -1) {
      remainingPool.splice(idx, 1);
    }
  }

  const chosen = [];
  for (let i = 0; i < neededCount; i += 1) {
    if (remainingPool.length > 0) {
      chosen.push(remainingPool.shift());
    } else {
      chosen.push(WEEKLY_FORMAT_ROTATION[i % WEEKLY_FORMAT_ROTATION.length]);
    }
  }
  return chosen;
}

/**
 * Generate up to `brand.postsPerWeek` (default 3) weekly posts per active brand
 * using a 1 Carousel + 1 Graphic Card + 1 Text mix, respecting `autoScheduleStartAt`
 * and strictly avoiding scheduling two posts on the same calendar day.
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
  let anyQuotaExhausted = false;

  for (const brand of brands) {
    // Respect brand-level auto-schedule start/resume date (e.g., Personal paused until next Sunday)
    if (brand.autoScheduleStartAt && now < new Date(brand.autoScheduleStartAt)) {
      summary.push({
        brandSlug: brand.slug,
        needed: 0,
        created: 0,
        skipped: 'AUTO_SCHEDULE_PAUSED_UNTIL',
        resumeAt: new Date(brand.autoScheduleStartAt).toISOString(),
      });
      continue;
    }

    const existingWeekPosts = await prisma.content.findMany({
      where: {
        brandId: brand.id,
        scheduledAt: { gte: now, lte: weekAhead },
        status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
      },
      select: { contentType: true },
    });

    const needed = Math.max(0, (brand.postsPerWeek || 3) - existingWeekPosts.length);
    if (needed === 0) {
      summary.push({ brandSlug: brand.slug, needed: 0, created: 0, skipped: 'WEEK_ALREADY_FILLED' });
      continue;
    }

    try {
      await discoverTopicsForBrand(brand.userId, brand.id, { limitPerFeed: 2 }, deps);
    } catch (error) {
      logger.warn('Weekly topic discovery failed cleanly', { brandSlug: brand.slug, error: error.message });
    }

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
      count: needed,
      occupiedTimestamps: occupied.map((o) => o.scheduledAt),
    });

    const formats = selectWeeklyFormats(
      existingWeekPosts.map((p) => p.contentType),
      slots.length
    );

    const recentPosts = await prisma.content.findMany({
      where: { brandId: brand.id },
      select: { id: true, title: true, hook: true, body: true, contentHash: true },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const availableIdeas = await prisma.contentIdea.findMany({
      where: { brandId: brand.id, status: { in: ['NEW', 'APPROVED'] } },
      orderBy: [{ relevanceScore: 'desc' }, { createdAt: 'desc' }],
      take: slots.length,
    });

    const pillars = brand.contentPillars?.length ? brand.contentPillars : [undefined];
    let createdCount = 0;
    let scheduledCount = 0;
    let abortedDueToQuota = false;

    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      const targetFormat = formats[i];
      const pillar = pillars[i % pillars.length];
      const idea = availableIdeas[i] || null;
      let createdContentId = null;

      try {
        if (targetFormat === 'CAROUSEL') {
          try {
            const res = await generateCarouselPost(
              brand.userId,
              { brandId: brand.id, pillar, topic: idea?.topic, slideCount: 5, language: 'EN' },
              { ...deps, prisma }
            );
            createdContentId = res.item.id;
          } catch (mediaErr) {
            if (mediaErr instanceof AIQuotaExhaustedError) throw mediaErr;
            logger.warn('Carousel generation fallback to TEXT', { error: mediaErr.message });
          }
        } else if (targetFormat === 'IMAGE') {
          try {
            const res = await generateGraphicCardPost(
              brand.userId,
              { brandId: brand.id, pillar, topic: idea?.topic, language: 'EN' },
              { ...deps, prisma }
            );
            createdContentId = res.item.id;
          } catch (mediaErr) {
            if (mediaErr instanceof AIQuotaExhaustedError) throw mediaErr;
            logger.warn('Graphic card generation fallback to TEXT', { error: mediaErr.message });
          }
        }

        if (!createdContentId) {
          const { post, model } = await generateBrandPost(
            { brand, pillar, idea, language: 'EN', recentPosts },
            deps
          );

          const created = await prisma.content.create({
            data: {
              brandId: brand.id,
              socialAccountId: brand.defaultAccountId,
              ideaId: idea?.id ?? null,
              title: post.title,
              hook: post.hook,
              body: post.body,
              hashtags: post.hashtags,
              contentPillar: post.contentPillar,
              contentType: 'TEXT',
              language: 'EN',
              status: 'DRAFT',
              aiGenerated: true,
              aiModel: model,
              aiReasoning: post.reasoning,
              contentHash: computeContentHash(post.body),
            },
          });
          createdContentId = created.id;
          recentPosts.unshift({
            id: created.id,
            title: post.title,
            hook: post.hook,
            body: post.body,
          });
        }

        if (idea) {
          await prisma.contentIdea.update({
            where: { id: idea.id },
            data: { status: 'USED' },
          });
        }

        createdCount += 1;

        await scheduleContentItem(
          brand.userId,
          { contentId: createdContentId, scheduledAt: slot.toISOString(), confirmSameDay: false },
          prisma
        );
        scheduledCount += 1;
      } catch (error) {
        if (error instanceof AIQuotaExhaustedError) {
          abortedDueToQuota = true;
          anyQuotaExhausted = true;
          await recordActivity(
            {
              userId: brand.userId,
              level: 'ERROR',
              action: 'AI_QUOTA_EXHAUSTED',
              entityType: 'Brand',
              entityId: brand.id,
              metadata: { attemptIndex: i, message: error.message },
            },
            prisma
          );
          break;
        }
        logger.error('Weekly slot generation failed', { brandSlug: brand.slug, error });
      }
    }

    await recordActivity(
      {
        userId: brand.userId,
        action: 'WEEKLY_GENERATION_COMPLETED',
        entityType: 'Brand',
        entityId: brand.id,
        metadata: { needed, createdCount, scheduledCount, abortedDueToQuota, formats },
      },
      prisma
    );

    summary.push({
      brandSlug: brand.slug,
      needed,
      created: createdCount,
      scheduled: scheduledCount,
      formats,
      abortedDueToQuota,
    });

    if (abortedDueToQuota) {
      break;
    }
  }

  let portfolioBlogs = { sites: [] };
  if (!anyQuotaExhausted && prisma.personalSiteConfig) {
    try {
      portfolioBlogs = await runWeeklyPortfolioBlogGenerationJob(deps);
    } catch (error) {
      logger.error('Weekly portfolio blog generation failed cleanly', { error: error.message });
      portfolioBlogs = { error: error.message };
    }
  }

  return { brands: summary, portfolioBlogs };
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
