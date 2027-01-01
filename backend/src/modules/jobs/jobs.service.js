import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import { computeContentHash } from '../../utils/textSimilarity.js';
import { stripExternalUrls } from '../ai/ai.prompts.js';
import { AIQuotaExhaustedError, generateBrandPost } from '../ai/ai.service.js';
import { cloneContentForDestination } from '../content/content.service.js';
import { recordActivity } from '../logs/logs.service.js';
import {
  generateCarouselPost,
  generateGraphicCardPost,
  generateInstagramPromoStoryFromVideo,
  generateInstagramStoryPost,
  generateShortVideoPost,
} from '../media/media.service.js';
import { discoverTopicsForBrand } from '../research/research.service.js';
import {
  MIN_PLATFORM_GAP_HOURS,
  normalizeAccountScheduleConfig,
} from '../scheduler/scheduler.config.js';
import { computeNextScheduleSlots, getDateKeyInTimeZone } from '../scheduler/scheduler.timezone.js';
import { scheduleContentItem } from '../scheduler/scheduler.service.js';
import { runWeeklyPortfolioBlogGenerationJob } from '../blog-autopilot/blogAutopilot.service.js';

const WEEKLY_FORMAT_ROTATION = ['CAROUSEL', 'IMAGE', 'TEXT'];
const PERSONAL_LINKEDIN_ROTATION = ['CAROUSEL', 'IMAGE', 'VIDEO', 'IMAGE'];
const META_WEEKLY_FORMAT_ROTATION = ['VIDEO', 'CAROUSEL', 'IMAGE'];
const INSTAGRAM_FORMAT_ROTATION = ['VIDEO', 'CAROUSEL', 'IMAGE'];
const INSTAGRAM_PERSONAL_FEED_ROTATION = ['VIDEO', 'CAROUSEL', 'VIDEO', 'CAROUSEL', 'VIDEO'];
const INSTAGRAM_STORY_ROTATION = [
  'POLL',
  'QUICK_TIP',
  'BEHIND_THE_SCENES',
  'POLL',
  'QUICK_TIP',
  'BEHIND_THE_SCENES',
  'QUICK_TIP',
];
const FACEBOOK_PERSONAL_ROTATION = [
  'VIDEO',
  'IMAGE_QUESTION',
  'VIDEO',
  'TEXT_QUESTION',
  'VIDEO',
  'IMAGE_QUESTION',
];
const FACEBOOK_KAAGAZ_ROTATION = ['VIDEO', 'VIDEO', 'VIDEO'];
const KAAGAZ_DEFAULT_TOPICS = [
  'Rasoi mein Gas Ki Smell aur Electric Switch ka Khatra',
  'ATM Par Anjaan Madadgar aur Card Swap Scam',
  'Fake Bank OTP Call aur 10 Second ka Freeze Trap',
  'Barish mein Doobi Underpass par Gadi Chalana',
  'Raat ko Galat COD Parcel aur OTP Mangne ka Scam',
  'Lift Rukne Par Darwaza Zabardasti Kholne ka Khatra',
];

function shouldUseAsyncRemotionVideo(deps = {}) {
  const env = deps.env || getEnv();
  const token =
    deps.githubToken !== undefined
      ? deps.githubToken
      : env.GITHUB_ACTIONS_TOKEN || env.PORTFOLIO_GITHUB_TOKEN;
  return Boolean(token) && !deps.execFileAsync && deps.preferRemotion !== false;
}

function getLinkedInBrandPlan(brand) {
  if (brand.brandType === 'PERSONAL') {
    return {
      postsPerWeek: brand.postsPerWeek || 4,
      postingDays: brand.postingDays?.length >= 4 ? brand.postingDays : [1, 3, 5, 6],
      rotation: PERSONAL_LINKEDIN_ROTATION,
      carouselSlideCount: 5,
    };
  }
  return {
    postsPerWeek: brand.postsPerWeek || 3,
    postingDays: brand.postingDays,
    rotation: WEEKLY_FORMAT_ROTATION,
    carouselSlideCount: 5,
  };
}

function buildSharedWeeklyTopicPool(brand, availableIdeas = []) {
  const pool = [];
  const seen = new Set();

  for (const idea of availableIdeas) {
    const label = String(idea?.topic || '').trim();
    if (label && !seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      pool.push({ topic: label, idea });
    }
  }

  for (const topic of brand.topics || []) {
    const label = String(topic || '').trim();
    if (label && !seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      pool.push({ topic: label, idea: null });
    }
  }

  return pool.slice(0, 12);
}

function isLongFormVideoContent(item) {
  const slide = item?.mediaAsset?.slideData;
  return (
    slide?.aspectRatio === '16:9' || Number(slide?.estimatedDurationSec || 0) >= 90
  );
}

function takeNextReusableVideo(sharedPool, accountId, poolKey = 'videos') {
  const list = sharedPool?.[poolKey];
  if (!list?.length) return null;
  const candidate = list.find(
    (entry) => entry?.contentId && !entry.usedByAccountIds?.has(accountId)
  );
  if (!candidate) return null;
  if (!candidate.usedByAccountIds) {
    candidate.usedByAccountIds = new Set();
  }
  candidate.usedByAccountIds.add(accountId);
  return candidate;
}

async function seedSharedPoolFromExistingContent(prisma, brand, sharedPool, now, weekAhead) {
  if (!prisma.content?.findMany || !sharedPool || sharedPool.seededFromDb) return;
  sharedPool.seededFromDb = true;
  const lookbackStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const existingBrandItems = await prisma.content.findMany({
    where: {
      brandId: brand.id,
      contentType: 'VIDEO',
      scheduledAt: { gte: lookbackStart, lte: weekAhead },
      status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
    },
    include: {
      mediaAsset: {
        select: { id: true, assetType: true, sizeBytes: true, slideData: true },
      },
    },
    orderBy: { scheduledAt: 'asc' },
  });

  for (const item of existingBrandItems || []) {
    const asset = item?.mediaAsset;
    if (asset?.assetType !== 'SHORT_VIDEO_MP4') continue;
    const isLong = isLongFormVideoContent(item);
    if (isLong) {
      if (!sharedPool.longFormVideos.some((v) => v.contentId === item.id)) {
        sharedPool.longFormVideos.push({
          contentId: item.id,
          topic: item.title,
          scheduledAt: item.scheduledAt,
          accountId: item.socialAccountId,
          shareToIgStory: true,
        });
      }
      continue;
    }

    const isKaagazAsset =
      asset.slideData?.preferredEngine === 'KAAGAZ_3D' ||
      asset.slideData?.renderEngine === 'KAAGAZ_3D_GH_ACTIONS';
    const targetList = isKaagazAsset ? sharedPool.kaagazVideos : sharedPool.videos;
    const rootId = asset.slideData?.sharedFromContentId || item.id;
    let entry = targetList.find((v) => v.contentId === rootId);
    if (!entry) {
      entry = {
        contentId: rootId,
        topic: item.title,
        pillar: item.contentPillar,
        usedByAccountIds: new Set(),
      };
      targetList.push(entry);
    }
    if (item.socialAccountId) {
      entry.usedByAccountIds.add(item.socialAccountId);
    }
  }
}

function isKaagazAutopilotAccount(metaAccount) {
  return (
    metaAccount?.scheduleConfig?.videoKitEnabled === true ||
    /jurro/i.test(metaAccount?.accountName || '')
  );
}

function getMetaAccountWeeklyPlan(metaAccount, hostBrand) {
  const isPersonal = hostBrand.brandType === 'PERSONAL';
  const isInstagram = metaAccount.platform === 'INSTAGRAM';
  const isFacebook = metaAccount.platform === 'FACEBOOK';
  const rawCfg =
    metaAccount.scheduleConfig && typeof metaAccount.scheduleConfig === 'object'
      ? metaAccount.scheduleConfig
      : {};
  const cfg = normalizeAccountScheduleConfig(metaAccount.platform, rawCfg, hostBrand);

  if (isKaagazAutopilotAccount(metaAccount) && ['FACEBOOK', 'INSTAGRAM', 'YOUTUBE'].includes(metaAccount.platform)) {
    const kaagazTarget =
      metaAccount.platform === 'YOUTUBE'
        ? cfg.shortsEnabled === false
          ? 0
          : rawCfg.shortsPostsPerWeek
            ? cfg.shortsPostsPerWeek
            : 3
        : rawCfg.postsPerWeek || rawCfg.feedPostsPerWeek || 3;
    const kaagazDays =
      rawCfg.postingDays ||
      rawCfg.shortsPostingDays ||
      (kaagazTarget >= 6 ? [1, 2, 3, 4, 5, 6] : [1, 3, 5]);
    return {
      isKaagaz3d: true,
      targetPerWeek: kaagazTarget,
      postingDays: kaagazDays,
      postingTime: rawCfg.postingTime || rawCfg.shortsPostingTime || '11:00',
      rotation: FACEBOOK_KAAGAZ_ROTATION,
      carouselSlideCount: 5,
      includeDailyStories: false,
      minGapHours: cfg.minGapHours || MIN_PLATFORM_GAP_HOURS,
    };
  }

  if (isPersonal && isInstagram) {
    return {
      targetPerWeek: cfg.feedPostsPerWeek || 5,
      postingDays: cfg.postingDays || [1, 2, 3, 5, 6],
      postingTime: cfg.postingTime || '09:30',
      rotation: INSTAGRAM_PERSONAL_FEED_ROTATION,
      carouselSlideCount: 5,
      includeDailyStories: true,
      storiesPerWeek: cfg.storiesPerWeek || 7,
      storyPostingTime: cfg.storyPostingTime || '14:00',
      minGapHours: cfg.minGapHours || MIN_PLATFORM_GAP_HOURS,
    };
  }

  if (isPersonal && isFacebook) {
    return {
      targetPerWeek: cfg.postsPerWeek || 6,
      postingDays: cfg.postingDays || [1, 2, 3, 4, 5, 6],
      postingTime: cfg.postingTime || '11:00',
      rotation: FACEBOOK_PERSONAL_ROTATION,
      carouselSlideCount: 5,
      includeDailyStories: false,
      minGapHours: cfg.minGapHours || MIN_PLATFORM_GAP_HOURS,
    };
  }

  if (isPersonal && metaAccount.platform === 'TIKTOK') {
    const targetPerWeek = cfg.shortsPostsPerWeek || 6;
    return {
      targetPerWeek,
      postingDays: cfg.shortsPostingDays || (targetPerWeek >= 7 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6]),
      postingTime: cfg.shortsPostingTime || '15:00',
      rotation: Array.from({ length: targetPerWeek }, () => 'VIDEO'),
      carouselSlideCount: 5,
      includeDailyStories: false,
      minGapHours: cfg.minGapHours || MIN_PLATFORM_GAP_HOURS,
    };
  }

  if (isPersonal && metaAccount.platform === 'YOUTUBE') {
    const shortsCount = cfg.shortsPostsPerWeek || 6;
    return {
      shortsEnabled: cfg.shortsEnabled !== false,
      targetPerWeek: cfg.shortsEnabled === false ? 0 : shortsCount,
      postingDays: cfg.shortsPostingDays || (shortsCount >= 7 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6]),
      postingTime: cfg.shortsPostingTime || '11:00',
      rotation: Array.from({ length: shortsCount }, () => 'VIDEO'),
      carouselSlideCount: 5,
      includeDailyStories: false,
      minGapHours: cfg.minGapHours || MIN_PLATFORM_GAP_HOURS,
      longForm: {
        enabled: cfg.longFormEnabled !== false,
        postsPerWeek: cfg.longFormPostsPerWeek || 2,
        days: cfg.longFormDays || [3, 0],
        time: cfg.longFormTime || '19:00',
        durationSec: cfg.longFormDurationSec || 150,
        renderEngine: cfg.longFormRenderEngine || 'STORY_EXPLAINER',
        shareLongFormToIgStory: cfg.shareLongFormToIgStory !== false,
      },
    };
  }

  return {
    targetPerWeek: Math.min(hostBrand.postsPerWeek || 3, 3),
    postingDays: hostBrand.postingDays?.length ? hostBrand.postingDays : [1, 3, 5],
    postingTime: hostBrand.postingTime || '10:00',
    rotation: isInstagram ? INSTAGRAM_FORMAT_ROTATION : META_WEEKLY_FORMAT_ROTATION,
    carouselSlideCount: 5,
    includeDailyStories: false,
    minGapHours: MIN_PLATFORM_GAP_HOURS,
  };
}

function normalizeExistingFormatForPool(contentType, pool) {
  if (pool === FACEBOOK_PERSONAL_ROTATION) {
    if (contentType === 'IMAGE') return 'IMAGE_QUESTION';
    if (contentType === 'TEXT') return 'TEXT_QUESTION';
  }
  return contentType;
}

/**
 * Determine which post formats to generate for the remaining weekly slots,
 * targeting a balanced 1 Carousel + 1 Graphic Card + 1 Text mix (or visual-only for Instagram).
 */
export function selectWeeklyFormats(existingTypes = [], neededCount = 3, pool = WEEKLY_FORMAT_ROTATION) {
  const remainingPool = [...pool];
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
      chosen.push(pool[i % pool.length]);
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
  const targetPlatforms =
    Array.isArray(deps.platforms) && deps.platforms.length > 0
      ? new Set(deps.platforms.map((p) => String(p).toUpperCase()))
      : null;
  const ignorePause = Boolean(deps.ignorePause);

  const brands = await prisma.brand.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });

  const summary = [];
  let anyQuotaExhausted = false;
  const sharedByUser = new Map();
  const getSharedPool = (userId) => {
    if (!sharedByUser.has(userId)) {
      sharedByUser.set(userId, {
        topics: [],
        videos: [],
        kaagazVideos: [],
        carousels: [],
        longFormVideos: [],
        seededFromDb: false,
      });
    }
    return sharedByUser.get(userId);
  };

  for (const brand of brands) {
    const sharedPool = brand.brandType === 'PERSONAL' ? getSharedPool(brand.userId) : null;
    if (sharedPool) {
      await seedSharedPoolFromExistingContent(prisma, brand, sharedPool, now, weekAhead);
    }

    if (targetPlatforms && !targetPlatforms.has('LINKEDIN')) {
      if (sharedPool && sharedPool.topics.length === 0) {
        const seedIdeas = await prisma.contentIdea.findMany({
          where: { brandId: brand.id, status: { in: ['NEW', 'APPROVED'] } },
          orderBy: [{ relevanceScore: 'desc' }, { createdAt: 'desc' }],
          take: 6,
        });
        sharedPool.topics = buildSharedWeeklyTopicPool(brand, seedIdeas);
      }
      summary.push({ brandSlug: brand.slug, needed: 0, created: 0, skipped: 'FILTERED_PLATFORM' });
      continue;
    }

    // Respect brand-level auto-schedule start/resume date (e.g., Personal paused until next Sunday)
    if (!ignorePause && brand.autoScheduleStartAt && now < new Date(brand.autoScheduleStartAt)) {
      summary.push({
        brandSlug: brand.slug,
        needed: 0,
        created: 0,
        skipped: 'AUTO_SCHEDULE_PAUSED_UNTIL',
        resumeAt: new Date(brand.autoScheduleStartAt).toISOString(),
      });
      continue;
    }

    const brandPlan = getLinkedInBrandPlan(brand);
    if (brand.postsPerWeek === 0) {
      summary.push({ brandSlug: brand.slug, needed: 0, created: 0, skipped: 'MANUAL_ONLY_BRAND' });
      continue;
    }
    const linkedInScope = brand.defaultAccountId
      ? { socialAccountId: brand.defaultAccountId }
      : { targetPlatform: 'LINKEDIN' };

    const existingWeekPosts = await prisma.content.findMany({
      where: {
        brandId: brand.id,
        ...linkedInScope,
        contentType: { not: 'STORY' },
        scheduledAt: { gte: now, lte: weekAhead },
        status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
      },
      select: { contentType: true },
    });

    const needed = Math.max(0, brandPlan.postsPerWeek - existingWeekPosts.length);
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
        ...linkedInScope,
        contentType: { not: 'STORY' },
        status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
        scheduledAt: { not: null },
      },
      select: { scheduledAt: true },
    });

    const slots = computeNextScheduleSlots({
      postingDays: brandPlan.postingDays,
      postingTime: brand.postingTime,
      timezone: brand.timezone,
      fromDate: now,
      count: needed,
      occupiedTimestamps: occupied.map((o) => o.scheduledAt),
    });

    const formats = selectWeeklyFormats(
      existingWeekPosts.map((p) => p.contentType),
      slots.length,
      brandPlan.rotation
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
      take: 6,
    });

    if (sharedPool && sharedPool.topics.length === 0) {
      sharedPool.topics = buildSharedWeeklyTopicPool(brand, availableIdeas);
    }

    const pillars = brand.contentPillars?.length ? brand.contentPillars : [undefined];
    let createdCount = 0;
    let scheduledCount = 0;
    let abortedDueToQuota = false;

    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      const targetFormat = formats[i];
      const pillar = pillars[i % pillars.length];
      const sharedEntry = sharedPool?.topics?.[i % Math.max(1, sharedPool.topics.length)];
      const idea = sharedEntry?.idea || availableIdeas[i] || null;
      const focusTopic = sharedEntry?.topic || idea?.topic;
      let createdContentId = null;

      try {
        const useAsyncRemotion = shouldUseAsyncRemotionVideo(deps);
        const preferredPersonalEngine = brand.brandType === 'PERSONAL' ? 'STORY_EXPLAINER' : 'REMOTION';
        if (targetFormat === 'VIDEO') {
          try {
            const res = await generateShortVideoPost(
              brand.userId,
              {
                brandId: brand.id,
                socialAccountId: brand.defaultAccountId || undefined,
                pillar,
                topic: focusTopic,
                targetDurationSec: 45,
                language: 'EN',
                renderEngine: useAsyncRemotion ? preferredPersonalEngine : 'FFMPEG_LOCAL',
                async: useAsyncRemotion,
              },
              { ...deps, prisma }
            );
            createdContentId = res.item.id;
            if (sharedPool) {
              sharedPool.videos.push({
                contentId: res.item.id,
                topic: focusTopic,
                pillar,
                usedByAccountIds: new Set(
                  brand.defaultAccountId ? [brand.defaultAccountId] : []
                ),
              });
            }
          } catch (mediaErr) {
            if (mediaErr instanceof AIQuotaExhaustedError) throw mediaErr;
            logger.warn('Video generation fallback to TEXT', { error: mediaErr.message });
          }
        } else if (targetFormat === 'CAROUSEL') {
          try {
            const res = await generateCarouselPost(
              brand.userId,
              {
                brandId: brand.id,
                socialAccountId: brand.defaultAccountId || undefined,
                pillar,
                topic: focusTopic,
                slideCount: brandPlan.carouselSlideCount,
                language: 'EN',
              },
              { ...deps, prisma }
            );
            createdContentId = res.item.id;
            if (sharedPool) {
              sharedPool.carousels.push({ contentId: res.item.id, topic: focusTopic, pillar });
            }
          } catch (mediaErr) {
            if (mediaErr instanceof AIQuotaExhaustedError) throw mediaErr;
            logger.warn('Carousel generation fallback to TEXT', { error: mediaErr.message });
          }
        } else if (targetFormat === 'IMAGE') {
          try {
            const res = await generateGraphicCardPost(
              brand.userId,
              {
                brandId: brand.id,
                socialAccountId: brand.defaultAccountId || undefined,
                pillar,
                topic: focusTopic,
                language: 'EN',
              },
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

  let metaAccountsSummary = [];
  if (!anyQuotaExhausted && prisma.socialAccount?.findMany) {
    const defaultIds = new Set(brands.map((b) => b.defaultAccountId).filter(Boolean));
    const connectedMetaAccounts = await prisma.socialAccount.findMany({
      where: {
        platform: { in: ['FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'YOUTUBE'] },
        connectionStatus: 'CONNECTED',
        publishingEnabled: true,
        autoScheduleEnabled: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    // Pre-pass: generate YouTube Long-Form (2/wk on fixed configurable days/times) BEFORE Instagram Stories
    // so IG daily Stories automatically promote newly scheduled YouTube deep-dives and YouTube Shorts enforces >=6h gap!
    const longFormSummaryByAccountId = new Map();
    const resolveHostBrand = (metaAccount) => {
      if (isKaagazAutopilotAccount(metaAccount)) {
        const kaagazBrand = brands.find(
          (b) => b.userId === metaAccount.userId && /kaagaz|jurro/i.test(b.name || '')
        );
        if (kaagazBrand) return kaagazBrand;
      }
      const isPersonalNamed =
        metaAccount.platform === 'TIKTOK' ||
        metaAccount.platform === 'YOUTUBE' ||
        metaAccount.accountType === 'PERSONAL' ||
        /jawad|jurro/i.test(metaAccount.accountName || '');
      return isPersonalNamed
        ? brands.find((b) => b.userId === metaAccount.userId && b.brandType === 'PERSONAL') ||
            brands.find((b) => b.userId === metaAccount.userId)
        : brands.find((b) => b.userId === metaAccount.userId && b.brandType === 'COMPANY') ||
            brands.find((b) => b.userId === metaAccount.userId) ||
            brands[0];
    };

    for (const metaAccount of connectedMetaAccounts) {
      if (defaultIds.has(metaAccount.id)) continue;
      if (metaAccount.platform !== 'YOUTUBE') continue;
      if (targetPlatforms && !targetPlatforms.has('YOUTUBE')) continue;

      const hostBrand = resolveHostBrand(metaAccount);
      if (!hostBrand) continue;
      if (!ignorePause && hostBrand.autoScheduleStartAt && now < new Date(hostBrand.autoScheduleStartAt)) {
        continue;
      }

      const sharedPool = hostBrand.brandType === 'PERSONAL' ? getSharedPool(hostBrand.userId) : null;
      if (sharedPool) {
        await seedSharedPoolFromExistingContent(prisma, hostBrand, sharedPool, now, weekAhead);
        if (sharedPool.topics.length === 0) {
          sharedPool.topics = buildSharedWeeklyTopicPool(hostBrand, []);
        }
      }

      const metaPlan = getMetaAccountWeeklyPlan(metaAccount, hostBrand);
      if (!metaPlan.longForm?.enabled) continue;

      const existingYtWeek = await prisma.content.findMany({
        where: {
          socialAccountId: metaAccount.id,
          contentType: { not: 'STORY' },
          scheduledAt: { gte: now, lte: weekAhead },
          status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED'] },
        },
        include: { mediaAsset: { select: { slideData: true } } },
      });
      const existingLongOnly = (existingYtWeek || []).filter(isLongFormVideoContent);
      const existingShortOnly = (existingYtWeek || []).filter((p) => !isLongFormVideoContent(p));
      const neededLong = Math.max(0, metaPlan.longForm.postsPerWeek - existingLongOnly.length);
      const longResult = {
        needed: neededLong,
        created: 0,
        scheduled: 0,
        days: metaPlan.longForm.days,
        time: metaPlan.longForm.time,
      };

      if (neededLong > 0) {
        const occupiedAllYt = await prisma.content.findMany({
          where: {
            socialAccountId: metaAccount.id,
            contentType: { not: 'STORY' },
            status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED'] },
            scheduledAt: { not: null },
          },
          include: { mediaAsset: { select: { slideData: true } } },
        });
        const occupiedLongTimestamps = (occupiedAllYt || [])
          .filter(isLongFormVideoContent)
          .map((o) => o.scheduledAt);
        const occupiedShortTimestamps = (occupiedAllYt || [])
          .filter((p) => !isLongFormVideoContent(p))
          .map((o) => o.scheduledAt);

        const longSlots = computeNextScheduleSlots({
          postingDays: metaPlan.longForm.days,
          postingTime: metaPlan.longForm.time,
          timezone: hostBrand.timezone || 'Asia/Karachi',
          fromDate: now,
          count: neededLong,
          occupiedTimestamps: occupiedLongTimestamps,
          occupiedGapTimestamps: occupiedShortTimestamps.length ? occupiedShortTimestamps : existingShortOnly.map((p) => p.scheduledAt),
          minGapHours: metaPlan.minGapHours,
          fallbackHours: [19, 20, 21, 9, 10],
        });

        const useAsyncRemotion = shouldUseAsyncRemotionVideo(deps);
        const pillarsYt = hostBrand.contentPillars?.length ? hostBrand.contentPillars : [undefined];

        for (let i = 0; i < longSlots.length; i += 1) {
          const slot = longSlots[i];
          const topicOffset = 6 + i;
          const sharedEntry =
            sharedPool?.topics?.length > 0
              ? sharedPool.topics[topicOffset % sharedPool.topics.length]
              : null;
          const focusTopic = sharedEntry?.topic;
          const pillar = pillarsYt[(i + 1) % pillarsYt.length];
          try {
            const res = await generateShortVideoPost(
              hostBrand.userId,
              {
                brandId: hostBrand.id,
                socialAccountId: metaAccount.id,
                pillar,
                topic: focusTopic,
                targetDurationSec: metaPlan.longForm.durationSec,
                aspectRatio: '16:9',
                language: 'EN',
                renderEngine: useAsyncRemotion ? metaPlan.longForm.renderEngine : 'FFMPEG_LOCAL',
                async: useAsyncRemotion,
              },
              { ...deps, prisma }
            );
            longResult.created += 1;
            await scheduleContentItem(
              hostBrand.userId,
              {
                contentId: res.item.id,
                socialAccountId: metaAccount.id,
                scheduledAt: slot.toISOString(),
                confirmSameDay: false,
              },
              prisma
            );
            longResult.scheduled += 1;
            if (sharedPool) {
              sharedPool.longFormVideos.push({
                contentId: res.item.id,
                topic: focusTopic || res.item.title,
                scheduledAt: slot,
                accountId: metaAccount.id,
                shareToIgStory: metaPlan.longForm.shareLongFormToIgStory,
              });
            }
          } catch (error) {
            if (error instanceof AIQuotaExhaustedError) {
              anyQuotaExhausted = true;
              break;
            }
            logger.warn('YouTube Long-Form weekly slot generation failed', {
              accountName: metaAccount.accountName,
              error: error.message,
            });
          }
        }
      }
      longFormSummaryByAccountId.set(metaAccount.id, longResult);
      if (anyQuotaExhausted) break;
    }

    // Main order: Instagram first -> Facebook -> TikTok -> YouTube Shorts so shared 9:16 Reels
    // cascade across platforms with minimum extra renders and >= 6h platform gaps.
    connectedMetaAccounts.sort((a, b) => {
      const rank = { INSTAGRAM: 0, FACEBOOK: 1, TIKTOK: 2, YOUTUBE: 3 };
      return (rank[a.platform] ?? 9) - (rank[b.platform] ?? 9);
    });

    for (const metaAccount of connectedMetaAccounts) {
      if (defaultIds.has(metaAccount.id)) continue;
      if (anyQuotaExhausted) break;

      const allowAccountFeed = !targetPlatforms || targetPlatforms.has(metaAccount.platform);
      const allowIgStoryOnly =
        metaAccount.platform === 'INSTAGRAM' &&
        targetPlatforms &&
        (targetPlatforms.has('INSTAGRAM_STORIES') || targetPlatforms.has('YOUTUBE'));
      if (!allowAccountFeed && !allowIgStoryOnly) continue;

      const hostBrand = resolveHostBrand(metaAccount);
      if (!hostBrand) continue;

      if (!ignorePause && hostBrand.autoScheduleStartAt && now < new Date(hostBrand.autoScheduleStartAt)) {
        metaAccountsSummary.push({
          platform: metaAccount.platform,
          accountName: metaAccount.accountName,
          needed: 0,
          created: 0,
          skipped: 'AUTO_SCHEDULE_PAUSED_UNTIL',
          resumeAt: new Date(hostBrand.autoScheduleStartAt).toISOString(),
        });
        continue;
      }

      const sharedPool = hostBrand.brandType === 'PERSONAL' ? getSharedPool(hostBrand.userId) : null;
      if (sharedPool && sharedPool.topics.length === 0) {
        sharedPool.topics = buildSharedWeeklyTopicPool(hostBrand, []);
      }

      const metaPlan = getMetaAccountWeeklyPlan(metaAccount, hostBrand);
      const existingMetaWeekRaw = allowAccountFeed
        ? await prisma.content.findMany({
            where: {
              socialAccountId: metaAccount.id,
              contentType: { not: 'STORY' },
              scheduledAt: { gte: now, lte: weekAhead },
              status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED'] },
            },
            select: { contentType: true, scheduledAt: true, mediaAsset: { select: { slideData: true } } },
          })
        : [];

      const existingMetaWeek =
        metaAccount.platform === 'YOUTUBE'
          ? existingMetaWeekRaw.filter((p) => !isLongFormVideoContent(p))
          : existingMetaWeekRaw;

      const neededMeta = allowAccountFeed
        ? Math.max(0, metaPlan.targetPerWeek - existingMetaWeek.length)
        : 0;
      let feedResult = {
        platform: metaAccount.platform,
        accountName: metaAccount.accountName,
        needed: neededMeta,
        created: 0,
        scheduled: 0,
        reused: 0,
        formats: [],
        ...(longFormSummaryByAccountId.has(metaAccount.id)
          ? { longForm: longFormSummaryByAccountId.get(metaAccount.id) }
          : {}),
      };

      const pillarsMeta = hostBrand.contentPillars?.length ? hostBrand.contentPillars : [undefined];
      const recentMetaPosts = allowAccountFeed
        ? await prisma.content.findMany({
            where: { brandId: hostBrand.id },
            select: { id: true, title: true, hook: true, body: true, contentHash: true },
            orderBy: { createdAt: 'desc' },
            take: 25,
          })
        : [];

      if (!allowAccountFeed) {
        feedResult.skipped = 'STORIES_PROMO_ONLY';
      } else if (neededMeta === 0) {
        feedResult.skipped = 'WEEK_ALREADY_FILLED';
      } else {
        const occupiedMeta = await prisma.content.findMany({
          where: {
            socialAccountId: metaAccount.id,
            contentType: { not: 'STORY' },
            status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED'] },
            scheduledAt: { not: null },
          },
          select: { scheduledAt: true, mediaAsset: { select: { slideData: true } } },
        });

        const occupiedForLane =
          metaAccount.platform === 'YOUTUBE'
            ? (occupiedMeta || []).filter((o) => !isLongFormVideoContent(o)).map((o) => o.scheduledAt)
            : (occupiedMeta || []).map((o) => o.scheduledAt);
        const occupiedForGap =
          metaAccount.platform === 'YOUTUBE'
            ? (occupiedMeta || []).filter(isLongFormVideoContent).map((o) => o.scheduledAt)
            : [];

        const metaSlots = computeNextScheduleSlots({
          postingDays: metaPlan.postingDays,
          postingTime: metaPlan.postingTime,
          timezone: hostBrand.timezone || 'Asia/Karachi',
          fromDate: now,
          count: neededMeta,
          occupiedTimestamps: occupiedForLane,
          occupiedGapTimestamps: occupiedForGap,
          minGapHours: metaPlan.minGapHours,
          fallbackHours:
            metaAccount.platform === 'YOUTUBE' ? [11, 10, 8, 12, 14, 17, 20, 21] : [],
        });

        const isInstagram = metaAccount.platform === 'INSTAGRAM';
        const isFacebook = metaAccount.platform === 'FACEBOOK';
        const metaFormats = selectWeeklyFormats(
          existingMetaWeek.map((p) => normalizeExistingFormatForPool(p.contentType, metaPlan.rotation)),
          metaSlots.length,
          metaPlan.rotation
        );
        feedResult.formats = metaFormats;

        const useAsyncRemotion = shouldUseAsyncRemotionVideo(deps);
        const preferredPersonalEngine = hostBrand.brandType === 'PERSONAL' ? 'STORY_EXPLAINER' : 'REMOTION';
        let carouselCursor = 0;

        for (let i = 0; i < metaSlots.length; i += 1) {
          const slot = metaSlots[i];
          const fmt = metaFormats[i];
          const sharedEntry =
            sharedPool?.topics?.length > 0
              ? sharedPool.topics[i % sharedPool.topics.length]
              : null;
          const focusTopic = sharedEntry?.topic;
          const pillar = pillarsMeta[i % pillarsMeta.length];
          let contentId = null;

          try {
            if (fmt === 'VIDEO') {
              const videoPoolKey = metaPlan.isKaagaz3d ? 'kaagazVideos' : 'videos';
              const reusable = takeNextReusableVideo(sharedPool, metaAccount.id, videoPoolKey);
              if (reusable?.contentId) {
                const sourceFull = await prisma.content.findFirst({
                  where: { id: reusable.contentId },
                  include: {
                    brand: true,
                    socialAccount: true,
                    mediaAsset: {
                      select: {
                        id: true,
                        assetType: true,
                        title: true,
                        fileName: true,
                        mimeType: true,
                        sizeBytes: true,
                        slideData: true,
                        externalUrn: true,
                      },
                    },
                  },
                });
                if (sourceFull) {
                  const cloned = await cloneContentForDestination(prisma, sourceFull, metaAccount, {
                    stripUrls: isFacebook,
                    copyBinaryInDb: true,
                  });
                  contentId = cloned.id;
                  feedResult.reused += 1;
                }
              }

              if (!contentId) {
                const kaagazTopic = KAAGAZ_DEFAULT_TOPICS[i % KAAGAZ_DEFAULT_TOPICS.length];
                const videoPayload = metaPlan.isKaagaz3d
                  ? {
                      brandId: hostBrand.id,
                      socialAccountId: metaAccount.id,
                      pillar: '3D Story',
                      topic: kaagazTopic,
                      targetDurationSec: 45,
                      aspectRatio: '9:16',
                      language: 'UR',
                      renderEngine: 'KAAGAZ_3D',
                      kaagazConfig: {
                        country: 'Pakistan',
                        kaagazLang: 'Roman Urdu',
                        voiceMode: 'MULTI',
                      },
                      async: useAsyncRemotion,
                    }
                  : {
                      brandId: hostBrand.id,
                      socialAccountId: metaAccount.id,
                      pillar,
                      topic: focusTopic,
                      targetDurationSec: 45,
                      language: 'EN',
                      renderEngine: useAsyncRemotion ? preferredPersonalEngine : 'FFMPEG_LOCAL',
                      async: useAsyncRemotion,
                    };
                const res = await generateShortVideoPost(
                  hostBrand.userId,
                  videoPayload,
                  { ...deps, prisma }
                );
                contentId = res.item.id;
                if (sharedPool) {
                  sharedPool[videoPoolKey].push({
                    contentId: res.item.id,
                    topic: videoPayload.topic,
                    pillar: videoPayload.pillar,
                    usedByAccountIds: new Set([metaAccount.id]),
                  });
                }
              }
            } else if (fmt === 'CAROUSEL') {
              const reusableCarousel = sharedPool?.carousels?.[carouselCursor];
              carouselCursor += 1;
              if (reusableCarousel?.contentId) {
                const sourceFull = await prisma.content.findFirst({
                  where: { id: reusableCarousel.contentId },
                  include: {
                    brand: true,
                    socialAccount: true,
                    mediaAsset: {
                      select: {
                        id: true,
                        assetType: true,
                        title: true,
                        fileName: true,
                        mimeType: true,
                        sizeBytes: true,
                        slideData: true,
                        externalUrn: true,
                      },
                    },
                  },
                });
                if (sourceFull) {
                  const cloned = await cloneContentForDestination(prisma, sourceFull, metaAccount, {
                    stripUrls: isFacebook,
                    copyBinaryInDb: true,
                  });
                  contentId = cloned.id;
                  feedResult.reused += 1;
                }
              }

              if (!contentId) {
                const res = await generateCarouselPost(
                  hostBrand.userId,
                  {
                    brandId: hostBrand.id,
                    socialAccountId: metaAccount.id,
                    pillar,
                    topic: focusTopic,
                    slideCount: metaPlan.carouselSlideCount,
                    language: 'EN',
                  },
                  { ...deps, prisma }
                );
                contentId = res.item.id;
                if (sharedPool) {
                  sharedPool.carousels.push({ contentId: res.item.id, topic: focusTopic, pillar });
                }
              }
            } else if (fmt === 'IMAGE_QUESTION' || fmt === 'IMAGE' || isInstagram) {
              const platformStyle =
                fmt === 'IMAGE_QUESTION' ? 'FACEBOOK_NATIVE_QUESTION' : 'DEFAULT';
              const res = await generateGraphicCardPost(
                hostBrand.userId,
                {
                  brandId: hostBrand.id,
                  socialAccountId: metaAccount.id,
                  pillar,
                  topic: focusTopic,
                  language: 'EN',
                  platformStyle,
                },
                { ...deps, prisma }
              );
              contentId = res.item.id;
            } else {
              const isFbQuestion = fmt === 'TEXT_QUESTION';
              const { post, model } = await generateBrandPost(
                {
                  brand: hostBrand,
                  pillar,
                  topic: focusTopic,
                  language: 'EN',
                  recentPosts: recentMetaPosts,
                  platformStyle: isFbQuestion ? 'FACEBOOK_NATIVE_QUESTION' : 'DEFAULT',
                },
                deps
              );
              const cleanBody = isFbQuestion ? stripExternalUrls(post.body) : post.body;
              const cleanHook = isFbQuestion ? stripExternalUrls(post.hook) : post.hook;
              const created = await prisma.content.create({
                data: {
                  brandId: hostBrand.id,
                  socialAccountId: metaAccount.id,
                  targetPlatform: metaAccount.platform,
                  title: post.title,
                  hook: cleanHook,
                  body: cleanBody,
                  hashtags: post.hashtags,
                  contentPillar: post.contentPillar,
                  contentType: 'TEXT',
                  language: 'EN',
                  status: 'DRAFT',
                  aiGenerated: true,
                  aiModel: model,
                  aiReasoning: post.reasoning,
                  contentHash: computeContentHash(cleanBody),
                },
              });
              contentId = created.id;
              recentMetaPosts.unshift({
                id: created.id,
                title: post.title,
                hook: cleanHook,
                body: cleanBody,
              });
            }

            feedResult.created += 1;
            await scheduleContentItem(
              hostBrand.userId,
              {
                contentId,
                socialAccountId: metaAccount.id,
                scheduledAt: slot.toISOString(),
                confirmSameDay: false,
              },
              prisma
            );
            feedResult.scheduled += 1;
          } catch (error) {
            if (error instanceof AIQuotaExhaustedError) {
              anyQuotaExhausted = true;
              break;
            }
            logger.warn('Meta weekly slot generation failed', {
              platform: metaAccount.platform,
              accountName: metaAccount.accountName,
              error: error.message,
            });
          }
        }
      }

      if (metaPlan.includeDailyStories && !anyQuotaExhausted) {
        const existingStoriesWeek = await prisma.content.findMany({
          where: {
            socialAccountId: metaAccount.id,
            contentType: 'STORY',
            scheduledAt: { gte: now, lte: weekAhead },
            status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED'] },
          },
          select: { contentType: true, mediaAsset: { select: { slideData: true } } },
        });
        const storiesTarget = metaPlan.storiesPerWeek || 7;
        const neededStories = Math.max(0, storiesTarget - existingStoriesWeek.length);
        const storySummary = { needed: neededStories, created: 0, scheduled: 0, storyTypes: [] };

        if (neededStories > 0) {
          const occupiedStories = await prisma.content.findMany({
            where: {
              socialAccountId: metaAccount.id,
              contentType: 'STORY',
              status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED'] },
              scheduledAt: { not: null },
            },
            select: { scheduledAt: true },
          });

          const storySlots = computeNextScheduleSlots({
            postingDays: [0, 1, 2, 3, 4, 5, 6],
            postingTime: metaPlan.storyPostingTime || '14:00',
            timezone: hostBrand.timezone || 'Asia/Karachi',
            fromDate: now,
            count: neededStories,
            occupiedTimestamps: occupiedStories.map((o) => o.scheduledAt),
            minGapHours: 0,
          });

          const promotedIds = new Set(
            (existingStoriesWeek || [])
              .map((s) => s?.mediaAsset?.slideData?.promotedContentId)
              .filter(Boolean)
          );
          const unpromotedLongForm = (sharedPool?.longFormVideos || []).filter(
            (lf) =>
              lf?.contentId &&
              lf.shareToIgStory !== false &&
              !promotedIds.has(lf.contentId)
          );
          const tz = hostBrand.timezone || 'Asia/Karachi';

          // Reserve matching release-day slots for YouTube Long-Form Promo Stories first
          const slotAssignments = storySlots.map((s) => ({ slot: s, promo: null }));
          for (const lf of unpromotedLongForm) {
            const lfDayKey = lf.scheduledAt ? getDateKeyInTimeZone(lf.scheduledAt, tz) : null;
            let slotIdx = lfDayKey
              ? slotAssignments.findIndex(
                  (a) => !a.promo && getDateKeyInTimeZone(a.slot, tz) === lfDayKey
                )
              : -1;
            if (slotIdx === -1) {
              slotIdx = slotAssignments.findIndex((a) => !a.promo);
            }
            if (slotIdx !== -1) {
              slotAssignments[slotIdx].promo = lf;
            }
          }

          let regularCursor = 0;
          for (let s = 0; s < slotAssignments.length; s += 1) {
            const { slot, promo } = slotAssignments[s];
            if (!allowAccountFeed && !promo) continue;

            if (promo) {
              storySummary.storyTypes.push('YOUTUBE_PROMO');
              try {
                const storyRes = await generateInstagramPromoStoryFromVideo(
                  hostBrand.userId,
                  {
                    videoContentId: promo.contentId,
                    socialAccountId: metaAccount.id,
                  },
                  { ...deps, prisma }
                );
                storySummary.created += 1;
                await scheduleContentItem(
                  hostBrand.userId,
                  {
                    contentId: storyRes.item.id,
                    socialAccountId: metaAccount.id,
                    scheduledAt: slot.toISOString(),
                    confirmSameDay: false,
                  },
                  prisma
                );
                storySummary.scheduled += 1;
              } catch (storyErr) {
                logger.warn('YouTube Long-Form promo IG Story failed', {
                  accountName: metaAccount.accountName,
                  promotedContentId: promo.contentId,
                  error: storyErr.message,
                });
              }
              continue;
            }

            const storyType =
              INSTAGRAM_STORY_ROTATION[
                (existingStoriesWeek.length + regularCursor) % INSTAGRAM_STORY_ROTATION.length
              ];
            regularCursor += 1;
            const sharedEntry =
              sharedPool?.topics?.length > 0
                ? sharedPool.topics[s % sharedPool.topics.length]
                : null;
            const pillar = pillarsMeta[s % pillarsMeta.length];
            storySummary.storyTypes.push(storyType);
            try {
              const storyRes = await generateInstagramStoryPost(
                hostBrand.userId,
                {
                  brandId: hostBrand.id,
                  socialAccountId: metaAccount.id,
                  pillar,
                  topic: sharedEntry?.topic,
                  storyType,
                  language: 'EN',
                },
                { ...deps, prisma }
              );
              storySummary.created += 1;
              await scheduleContentItem(
                hostBrand.userId,
                {
                  contentId: storyRes.item.id,
                  socialAccountId: metaAccount.id,
                  scheduledAt: slot.toISOString(),
                  confirmSameDay: false,
                },
                prisma
              );
              storySummary.scheduled += 1;
            } catch (storyErr) {
              if (storyErr instanceof AIQuotaExhaustedError) {
                anyQuotaExhausted = true;
                break;
              }
              logger.warn('Instagram Story weekly slot generation failed', {
                accountName: metaAccount.accountName,
                storyType,
                error: storyErr.message,
              });
            }
          }
        }
        feedResult.stories = storySummary;
      }

      metaAccountsSummary.push(feedResult);

      if (anyQuotaExhausted) break;
    }
  }

  let portfolioBlogs = { sites: [] };
  if (!anyQuotaExhausted && !targetPlatforms && prisma.personalSiteConfig) {
    try {
      portfolioBlogs = await runWeeklyPortfolioBlogGenerationJob(deps);
    } catch (error) {
      logger.error('Weekly portfolio blog generation failed cleanly', { error: error.message });
      portfolioBlogs = { error: error.message };
    }
  }

  return { brands: summary, metaAccounts: metaAccountsSummary, portfolioBlogs };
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
