import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { decryptSecret, encryptSecret } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { findDuplicateOrSimilarPost } from '../../utils/textSimilarity.js';
import { AIQuotaExhaustedError, generateStructuredJson } from '../ai/ai.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { discoverTopicsForBrand } from '../research/research.service.js';
import { computeNextScheduleSlots } from '../scheduler/scheduler.timezone.js';
import {
  PORTFOLIO_BLOG_RESPONSE_SCHEMA,
  buildPortfolioBlogPrompt,
  buildPortfolioBlogSystemInstruction,
  portfolioBlogGeneratedSchema,
} from './blogAutopilot.prompt.js';
import { publishPostToPortfolioRepo, verifyGithubRepoAccess } from './githubPublisher.js';

const MAX_PUBLISH_ATTEMPTS = 3;

function resolveGithubToken(config, env = getEnv()) {
  if (config?.githubTokenEncrypted) {
    try {
      return {
        token: decryptSecret(config.githubTokenEncrypted, env.TOKEN_ENCRYPTION_KEY),
        source: 'database',
      };
    } catch (error) {
      logger.warn('Failed to decrypt stored GitHub token', { error: error.message });
    }
  }
  if (env.hasPortfolioGithubToken) {
    return { token: env.PORTFOLIO_GITHUB_TOKEN, source: 'env' };
  }
  return { token: null, source: 'none' };
}

export function sanitizeSiteConfig(config, env = getEnv()) {
  const { token, source } = resolveGithubToken(config, env);
  return {
    id: config.id,
    siteName: config.siteName,
    siteUrl: config.siteUrl,
    githubOwner: config.githubOwner,
    githubRepo: config.githubRepo,
    githubBranch: config.githubBranch,
    postsFilePath: config.postsFilePath,
    toneOfVoice: config.toneOfVoice,
    topics: config.topics,
    postsPerWeek: config.postsPerWeek,
    postingDays: config.postingDays,
    postingTime: config.postingTime,
    timezone: config.timezone,
    autoPublish: config.autoPublish,
    isEnabled: config.isEnabled,
    lastGeneratedAt: config.lastGeneratedAt,
    lastPublishedAt: config.lastPublishedAt,
    hasGithubToken: Boolean(token),
    tokenSource: source,
  };
}

export async function getOrCreatePersonalSiteConfig(userId, prisma = getPrisma()) {
  const existing = await prisma.personalSiteConfig.findUnique({ where: { userId } });
  if (existing) return existing;

  return prisma.personalSiteConfig.create({
    data: {
      userId,
    },
  });
}

export async function updatePersonalSiteConfig(userId, input, prisma = getPrisma()) {
  const env = getEnv();
  const current = await getOrCreatePersonalSiteConfig(userId, prisma);

  const data = {};
  for (const field of [
    'siteName',
    'siteUrl',
    'githubOwner',
    'githubRepo',
    'githubBranch',
    'postsFilePath',
    'toneOfVoice',
    'topics',
    'postsPerWeek',
    'postingDays',
    'postingTime',
    'timezone',
    'autoPublish',
    'isEnabled',
  ]) {
    if (input[field] !== undefined) {
      data[field] = input[field];
    }
  }

  if (input.githubToken === null || input.githubToken === '') {
    data.githubTokenEncrypted = null;
  } else if (typeof input.githubToken === 'string' && input.githubToken.trim().length > 0) {
    data.githubTokenEncrypted = encryptSecret(input.githubToken.trim(), env.TOKEN_ENCRYPTION_KEY);
  }

  const updated = await prisma.personalSiteConfig.update({
    where: { id: current.id },
    data,
  });

  await recordActivity(
    {
      userId,
      action: 'PERSONAL_BLOG_CONFIG_UPDATED',
      entityType: 'PersonalSiteConfig',
      entityId: updated.id,
      metadata: {
        githubRepo: `${updated.githubOwner}/${updated.githubRepo}`,
        autoPublish: updated.autoPublish,
        isEnabled: updated.isEnabled,
      },
    },
    prisma
  );

  return sanitizeSiteConfig(updated, env);
}

export async function verifyPersonalSiteGithubConnection(
  userId,
  { prisma = getPrisma(), fetchImpl = fetch } = {}
) {
  const env = getEnv();
  const config = await getOrCreatePersonalSiteConfig(userId, prisma);
  const { token } = resolveGithubToken(config, env);
  return verifyGithubRepoAccess(
    {
      owner: config.githubOwner,
      repo: config.githubRepo,
      branch: config.githubBranch,
      token,
    },
    fetchImpl
  );
}

async function ensureUniqueBlogSlug(baseSlug, prisma) {
  let candidate = baseSlug;
  let suffix = 2;
  while (await prisma.blogPost.findUnique({ where: { slug: candidate }, select: { id: true } })) {
    candidate = `${baseSlug.slice(0, 88)}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function buildPortfolioJsonEntry(post, siteConfig) {
  return {
    slug: post.slug,
    title: post.title,
    description: post.description,
    category: post.category || 'Engineering',
    tags: Array.isArray(post.tags) && post.tags.length > 0 ? post.tags : ['Software Engineering'],
    primaryKeyword: post.primaryKeyword || post.title,
    readingTimeMinutes: post.readingTimeMinutes || 5,
    publishedAt: (post.publishedAt || new Date()).toISOString(),
    updatedAt: new Date().toISOString(),
    authorName: 'Jawad Iqbal',
    aiAssisted: Boolean(post.aiAssisted),
    ...(post.sourceUrl ? { sourceUrl: post.sourceUrl } : {}),
    bodyMd: post.bodyMd,
    faq: Array.isArray(post.faq) ? post.faq : [],
  };
}

/**
 * Generate a new blog post targeting the user's PersonalSiteConfig (Portfolio-Website)
 * with research grounding and duplicate-topic prevention.
 */
export async function generatePortfolioBlogPost(
  userId,
  { topic, scheduledAt = null, idea = null, publishNow = false } = {},
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const config = await getOrCreatePersonalSiteConfig(userId, prisma);

  const recentPortfolioPosts = await prisma.blogPost.findMany({
    where: { destination: 'PORTFOLIO' },
    orderBy: { createdAt: 'desc' },
    take: 25,
    select: { id: true, slug: true, title: true, bodyMd: true, primaryKeyword: true },
  });

  const chosenTopic =
    topic?.trim() ||
    idea?.topic ||
    config.topics[recentPortfolioPosts.length % Math.max(config.topics.length, 1)] ||
    'Production Full-Stack Architecture with React, Next.js, and Node.js';

  const systemInstruction = buildPortfolioBlogSystemInstruction(config);
  const recentTitles = recentPortfolioPosts.map((p) => p.title);
  const similarCorpus = recentPortfolioPosts.map((p) => ({
    id: String(p.id),
    title: p.title,
    body: p.bodyMd,
  }));

  let avoidReason = '';
  let validated = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const prompt = buildPortfolioBlogPrompt({
      config,
      topic: chosenTopic,
      idea,
      recentTitles,
      avoidReason,
    });

    const { data } = await generateStructuredJson(
      {
        systemInstruction,
        prompt,
        responseJsonSchema: PORTFOLIO_BLOG_RESPONSE_SCHEMA,
      },
      deps
    );

    validated = portfolioBlogGeneratedSchema.parse(data);
    const dup = findDuplicateOrSimilarPost(
      { title: validated.title, body: validated.bodyMd },
      similarCorpus
    );
    if (!dup.duplicate) {
      break;
    }

    avoidReason = `Previous draft overlapped too closely with "${dup.matchedTitle}". Pick a clearly different technical angle.`;
    if (attempt === 2) {
      logger.warn('Portfolio blog draft still had similarity on retry; keeping distinct slug', {
        matchedTitle: dup.matchedTitle,
      });
    }
  }

  const uniqueSlug = await ensureUniqueBlogSlug(validated.slug, prisma);
  const defaultAuthor = await prisma.author.findFirst({ orderBy: { id: 'asc' } });
  const normalizedSiteUrl = config.siteUrl.replace(/\/$/, '');

  const created = await prisma.blogPost.create({
    data: {
      userId,
      destination: 'PORTFOLIO',
      slug: uniqueSlug,
      title: validated.title,
      description: validated.description.slice(0, 170),
      bodyMd: validated.bodyMd,
      faq: validated.faq,
      category: validated.category,
      tags: validated.tags,
      readingTimeMinutes: validated.readingTimeMinutes,
      primaryKeyword: validated.primaryKeyword,
      authorId: defaultAuthor?.id ?? null,
      status: scheduledAt ? 'scheduled' : 'draft',
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      sourceUrl: idea?.sourceUrl || null,
      externalUrl: `${normalizedSiteUrl}/blog/${uniqueSlug}`,
      aiAssisted: true,
      reviewedBy: config.autoPublish ? 'Autopilot (Jawad Iqbal)' : null,
    },
  });

  await prisma.personalSiteConfig.update({
    where: { id: config.id },
    data: { lastGeneratedAt: new Date() },
  });

  await recordActivity(
    {
      userId,
      action: 'PORTFOLIO_BLOG_GENERATED',
      entityType: 'BlogPost',
      entityId: String(created.id),
      metadata: { slug: created.slug, status: created.status, scheduledAt: created.scheduledAt },
    },
    prisma
  );

  if (publishNow) {
    return publishPortfolioPostNow(userId, created.id, deps);
  }

  return created;
}

/**
 * Push a Portfolio BlogPost to GitHub `Portfolio-Website` (src/data/blog/posts.json),
 * which automatically triggers Vercel's production build and static prerender.
 */
export async function publishPortfolioPostNow(userId, postId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const fetchImpl = deps.fetchImpl || fetch;
  const env = getEnv();

  const post = await prisma.blogPost.findFirst({
    where: { id: Number(postId), destination: 'PORTFOLIO' },
  });
  if (!post) {
    throw new NotFoundError('Portfolio blog post not found');
  }

  const config = await getOrCreatePersonalSiteConfig(userId || post.userId, prisma);
  const { token } = resolveGithubToken(config, env);
  const entry = buildPortfolioJsonEntry(post, config);

  const result = await publishPostToPortfolioRepo(
    {
      owner: config.githubOwner,
      repo: config.githubRepo,
      branch: config.githubBranch,
      postsFilePath: config.postsFilePath,
      token,
      postEntry: entry,
    },
    fetchImpl
  );

  const now = new Date();
  const externalUrl = `${config.siteUrl.replace(/\/$/, '')}/blog/${post.slug}`;

  const updated = await prisma.blogPost.update({
    where: { id: post.id },
    data: {
      status: 'published',
      publishedAt: post.publishedAt || now,
      reviewedBy: post.reviewedBy || 'Autopilot (Jawad Iqbal)',
      externalUrl,
      externalCommitSha: result.commitSha,
      lastError: null,
    },
  });

  await prisma.personalSiteConfig.update({
    where: { id: config.id },
    data: { lastPublishedAt: now },
  });

  if (config.userId) {
    await prisma.notification.create({
      data: {
        userId: config.userId,
        type: 'PORTFOLIO_BLOG_PUBLISHED',
        title: `Blog published: ${post.title.slice(0, 60)}`,
        message: `Pushed to ${config.githubOwner}/${config.githubRepo}; Vercel auto-deploy started for ${externalUrl}`,
        metadata: { postId: post.id, slug: post.slug, commitSha: result.commitSha, externalUrl },
      },
    });
  }

  await recordActivity(
    {
      userId: config.userId,
      action: 'PORTFOLIO_BLOG_PUBLISHED',
      entityType: 'BlogPost',
      entityId: String(post.id),
      metadata: {
        slug: post.slug,
        commitSha: result.commitSha,
        externalUrl,
      },
    },
    prisma
  );

  return updated;
}

/**
 * Weekly cron job: generates up to `postsPerWeek` blog articles for every enabled PersonalSiteConfig
 * and schedules them on configured days without placing two posts on the same calendar day.
 */
export async function runWeeklyPortfolioBlogGenerationJob(deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const now = deps.now || new Date();
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const configs = await prisma.personalSiteConfig.findMany({
    where: { isEnabled: true },
  });

  const results = [];

  for (const config of configs) {
    const existingThisWeek = await prisma.blogPost.count({
      where: {
        destination: 'PORTFOLIO',
        userId: config.userId,
        OR: [
          { scheduledAt: { gte: now, lte: weekAhead }, status: { in: ['scheduled', 'published'] } },
          { publishedAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000), lte: weekAhead } },
        ],
      },
    });

    const needed = Math.max(0, (config.postsPerWeek || 2) - existingThisWeek);
    if (needed === 0) {
      results.push({
        siteUrl: config.siteUrl,
        needed: 0,
        created: 0,
        skipped: 'WEEK_ALREADY_FILLED',
      });
      continue;
    }

    const occupiedPosts = await prisma.blogPost.findMany({
      where: {
        destination: 'PORTFOLIO',
        scheduledAt: { not: null },
        status: { in: ['scheduled', 'published'] },
      },
      select: { scheduledAt: true },
    });

    const slots = computeNextScheduleSlots({
      postingDays: config.postingDays?.length ? config.postingDays : [2, 6],
      postingTime: config.postingTime || '10:00',
      timezone: config.timezone || 'Asia/Karachi',
      fromDate: now,
      count: needed,
      occupiedTimestamps: occupiedPosts.map((o) => o.scheduledAt),
    });

    // Pull grounded unused ideas from user's Personal LinkedIn brand if available
    const personalBrand = await prisma.brand.findFirst({
      where: { userId: config.userId, brandType: 'PERSONAL', isActive: true },
      select: { id: true },
    });
    if (personalBrand) {
      try {
        await discoverTopicsForBrand(config.userId, personalBrand.id, { limitPerFeed: 2 }, deps);
      } catch (err) {
        logger.warn('Blog weekly topic discovery skipped cleanly', { error: err.message });
      }
    }

    const ideas = personalBrand
      ? await prisma.contentIdea.findMany({
          where: { brandId: personalBrand.id, status: { in: ['NEW', 'APPROVED'] } },
          orderBy: [{ relevanceScore: 'desc' }, { createdAt: 'desc' }],
          take: slots.length,
        })
      : [];

    let createdCount = 0;
    let abortedDueToQuota = false;

    for (let i = 0; i < slots.length; i += 1) {
      const idea = ideas[i] || null;
      const fallbackTopic = config.topics[i % Math.max(config.topics.length, 1)];
      try {
        await generatePortfolioBlogPost(
          config.userId,
          {
            topic: idea?.topic || fallbackTopic,
            idea,
            scheduledAt: slots[i],
            publishNow: false,
          },
          { ...deps, prisma }
        );
        createdCount += 1;
      } catch (error) {
        if (error instanceof AIQuotaExhaustedError) {
          abortedDueToQuota = true;
          break;
        }
        logger.error('Portfolio weekly blog generation slot failed', { error: error.message });
      }
    }

    results.push({
      siteUrl: config.siteUrl,
      needed,
      created: createdCount,
      abortedDueToQuota,
    });
  }

  return { sites: results };
}

/**
 * Worker job executed by publishing-worker: publishes any due scheduled PORTFOLIO blog posts
 * to GitHub if `autoPublish` is enabled.
 */
export async function runDuePortfolioBlogPublishingJob(deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const now = deps.now || new Date();

  const duePosts = await prisma.blogPost.findMany({
    where: {
      destination: 'PORTFOLIO',
      status: 'scheduled',
      scheduledAt: { lte: now },
      attempts: { lt: MAX_PUBLISH_ATTEMPTS },
    },
    orderBy: { scheduledAt: 'asc' },
    take: 5,
  });

  const outcomes = [];

  for (const post of duePosts) {
    if (!post.userId) continue;
    const config = await getOrCreatePersonalSiteConfig(post.userId, prisma);
    if (!config.isEnabled || !config.autoPublish) {
      outcomes.push({ postId: post.id, slug: post.slug, outcome: 'SKIPPED_AUTOPUBLISH_DISABLED' });
      continue;
    }

    try {
      const published = await publishPortfolioPostNow(post.userId, post.id, { ...deps, prisma });
      outcomes.push({
        postId: post.id,
        slug: post.slug,
        outcome: 'PUBLISHED',
        externalUrl: published.externalUrl,
        commitSha: published.externalCommitSha,
      });
    } catch (error) {
      const nextAttempts = error.isPermanent ? MAX_PUBLISH_ATTEMPTS : post.attempts + 1;
      const exhausted = nextAttempts >= MAX_PUBLISH_ATTEMPTS;

      await prisma.blogPost.update({
        where: { id: post.id },
        data: {
          attempts: nextAttempts,
          status: exhausted ? 'failed' : 'scheduled',
          lastError: String(error.message || 'GitHub publish failed').slice(0, 500),
        },
      });

      await recordActivity(
        {
          userId: post.userId,
          level: exhausted ? 'ERROR' : 'WARN',
          action: 'PORTFOLIO_BLOG_PUBLISH_FAILED',
          entityType: 'BlogPost',
          entityId: String(post.id),
          metadata: {
            slug: post.slug,
            attempts: nextAttempts,
            permanent: Boolean(error.isPermanent),
            error: error.message,
          },
        },
        prisma
      );

      outcomes.push({
        postId: post.id,
        slug: post.slug,
        outcome: exhausted ? 'FAILED' : 'RETRY_SCHEDULED',
        error: error.message,
      });
    }
  }

  return { processedCount: outcomes.length, outcomes };
}
