import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { decryptSecret, encryptSecret } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { computeSimilarity, findDuplicateOrSimilarPost } from '../../utils/textSimilarity.js';
import { AIQuotaExhaustedError, generateStructuredJson } from '../ai/ai.service.js';
import { recordActivity } from '../logs/logs.service.js';
import {
  discoverPortfolioBlogTrends,
  discoverTopicsForBrand,
} from '../research/research.service.js';
import { canonicalizeUrl, normalizeTitleForDedupe } from '../research/research.trending.js';
import { computeNextScheduleSlots } from '../scheduler/scheduler.timezone.js';
import {
  PORTFOLIO_BLOG_RESPONSE_SCHEMA,
  buildPortfolioBlogPrompt,
  buildPortfolioBlogSystemInstruction,
  computeBoundedReadingTimeMinutes,
  detectBannedCliches,
  extractKeyTakeaways,
  normalizeBodyMarkdown,
  portfolioBlogGeneratedSchema,
  runBlogSeoAudit,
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

function inferSourceNameFromUrl(sourceUrl) {
  if (!sourceUrl || typeof sourceUrl !== 'string') return undefined;
  try {
    const hostname = new URL(sourceUrl).hostname.toLowerCase().replace(/^www\./, '');
    if (hostname === 'news.ycombinator.com') return 'Hacker News';
    if (hostname === 'dev.to') return 'Dev.to';
    if (hostname === 'github.com' || hostname.endsWith('.github.com')) return 'GitHub Trending';
    if (hostname === 'news.google.com') return 'Google News';
    if (hostname === 'nodejs.org') return 'Node.js Official Blog';
    if (hostname === 'vercel.com') return 'Vercel Engineering';
    if (hostname === 'blog.langchain.dev') return 'LangChain Blog';
    if (hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com')) return 'LinkedIn';
    return hostname || undefined;
  } catch {
    return undefined;
  }
}

function isCandidateMatchingExisting(candidate, existingUrls, existingTitles) {
  const sourceUrl = candidate?.sourceUrl;
  const canon = candidate?.canonicalUrl || canonicalizeUrl(sourceUrl);
  if (canon && existingUrls.has(canon)) {
    return true;
  }

  const rawTitle = candidate?.title || candidate?.topic || '';
  const candNorm = normalizeTitleForDedupe(rawTitle);
  const candSlug = candNorm.replace(/\s+/g, '-');
  for (const existing of existingTitles) {
    if (candSlug && existing.slug && candSlug === existing.slug) {
      return true;
    }
    if (candNorm && existing.norm && computeSimilarity(candNorm, existing.norm, 1) >= 0.62) {
      return true;
    }
  }
  return false;
}

function toTrendingScoreInt(candidate) {
  const raw = candidate?.scoreBreakdown?.compositeScore ?? candidate?.relevanceScore;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return undefined;
  }
  const scaled = raw <= 1 ? raw * 100 : raw;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

export function buildPortfolioJsonEntry(post, siteConfig, extras = {}) {
  const inferredSourceName = extras.sourceName || inferSourceNameFromUrl(post.sourceUrl);
  const takeaways = Array.isArray(extras.keyTakeaways)
    ? extras.keyTakeaways.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 3)
    : [];
  const hasTrendingScore =
    typeof extras.trendingScore === 'number' && Number.isFinite(extras.trendingScore);
  const normalizedBody = normalizeBodyMarkdown(post.bodyMd || '');

  return {
    slug: post.slug,
    title: post.title,
    description: post.description,
    category: post.category || 'Engineering',
    tags: Array.isArray(post.tags) && post.tags.length > 0 ? post.tags : ['Software Engineering'],
    primaryKeyword: post.primaryKeyword || post.title,
    readingTimeMinutes: computeBoundedReadingTimeMinutes(normalizedBody, post.readingTimeMinutes),
    publishedAt: (post.publishedAt || new Date()).toISOString(),
    updatedAt: new Date().toISOString(),
    authorName: 'Jawad Iqbal',
    aiAssisted: Boolean(post.aiAssisted),
    ...(post.sourceUrl ? { sourceUrl: post.sourceUrl } : {}),
    ...(inferredSourceName ? { sourceName: inferredSourceName } : {}),
    ...(takeaways.length > 0 ? { keyTakeaways: takeaways } : {}),
    ...(hasTrendingScore
      ? { trendingScore: Math.max(0, Math.min(100, Math.round(extras.trendingScore))) }
      : {}),
    bodyMd: normalizedBody,
    faq: Array.isArray(post.faq) ? post.faq : [],
  };
}

/**
 * Generate a new blog post targeting the user's PersonalSiteConfig (Portfolio-Website)
 * with fresh trending research grounding, duplicate-topic prevention, and dry-run support.
 */
export async function generatePortfolioBlogPost(
  userId,
  { topic, scheduledAt = null, idea = null, publishNow = false, dryRun = false } = {},
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const config = await getOrCreatePersonalSiteConfig(userId, prisma);

  const recentPortfolioPosts = await prisma.blogPost.findMany({
    where: { destination: 'PORTFOLIO' },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, slug: true, title: true, bodyMd: true, primaryKeyword: true, sourceUrl: true },
  });

  const existingUrls = new Set(
    recentPortfolioPosts.map((p) => canonicalizeUrl(p.sourceUrl)).filter(Boolean)
  );
  const existingTitles = recentPortfolioPosts
    .map((p) => {
      const norm = normalizeTitleForDedupe(p.title);
      return { norm, slug: norm.replace(/\s+/g, '-') };
    })
    .filter((entry) => Boolean(entry.norm));

  let effectiveIdea = idea || null;
  if (!topic?.trim() && !effectiveIdea) {
    const discoverTrendsFn = deps.discoverPortfolioBlogTrends || discoverPortfolioBlogTrends;
    try {
      const trendResult = await discoverTrendsFn(
        userId,
        { topics: config.topics, limitPerSource: 5 },
        { ...deps, prisma }
      );
      const nonDuplicateTrends = (Array.isArray(trendResult?.trends) ? trendResult.trends : [])
        .filter((candidate) => !isCandidateMatchingExisting(candidate, existingUrls, existingTitles))
        .sort(
          (a, b) =>
            (b?.scoreBreakdown?.compositeScore ?? b?.relevanceScore ?? 0) -
            (a?.scoreBreakdown?.compositeScore ?? a?.relevanceScore ?? 0)
        );
      if (nonDuplicateTrends.length > 0) {
        effectiveIdea = nonDuplicateTrends[0];
      }
    } catch (error) {
      logger.warn('Blank-topic fresh trending discovery failed cleanly; falling back to configured topics', {
        error: error.message,
      });
    }
  }

  const chosenTopic =
    topic?.trim() ||
    effectiveIdea?.topic ||
    effectiveIdea?.title ||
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
      idea: effectiveIdea,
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
    const cliches = detectBannedCliches(
      `${validated.title}\n${validated.description}\n${validated.bodyMd}`
    );

    if (!dup.isDuplicate && cliches.length === 0) {
      break;
    }

    const reasons = [];
    if (dup.isDuplicate) {
      reasons.push(
        `Previous draft overlapped too closely with "${dup.matchedTitle}". Pick a clearly different technical angle.`
      );
    }
    if (cliches.length > 0) {
      reasons.push(
        `Remove banned AI cliches (${cliches.join(', ')}) and write in direct, grounded engineering prose.`
      );
    }
    avoidReason = reasons.join(' ');

    if (attempt === 2) {
      logger.warn('Portfolio blog draft completed retry with remaining similarity or cliché warnings', {
        matchedTitle: dup.matchedTitle || null,
        cliches,
      });
    }
  }

  const uniqueSlug = await ensureUniqueBlogSlug(validated.slug, prisma);
  const defaultAuthor = prisma.author?.findFirst
    ? await prisma.author.findFirst({ orderBy: { id: 'asc' } })
    : null;
  const normalizedSiteUrl = config.siteUrl.replace(/\/$/, '');

  const sourceName =
    effectiveIdea?.source || inferSourceNameFromUrl(effectiveIdea?.sourceUrl);
  const trendingScore = toTrendingScoreInt(effectiveIdea);
  const keyTakeaways = extractKeyTakeaways({
    keyTakeaways: validated.keyTakeaways,
    bodyMd: validated.bodyMd,
    faq: validated.faq,
  });

  // Strict BlogPost Prisma column allowlist (never persist sourceName, keyTakeaways, trendingScore)
  const candidatePostPayload = {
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
    sourceUrl: effectiveIdea?.sourceUrl || null,
    externalUrl: `${normalizedSiteUrl}/blog/${uniqueSlug}`,
    aiAssisted: true,
    reviewedBy: config.autoPublish ? 'Autopilot (Jawad Iqbal)' : null,
  };

  const portfolioEntry = buildPortfolioJsonEntry(candidatePostPayload, config, {
    sourceName,
    keyTakeaways,
    trendingScore,
  });
  const seoAudit = runBlogSeoAudit(portfolioEntry);

  if (dryRun) {
    return {
      dryRun: true,
      item: candidatePostPayload,
      portfolioEntry,
      research: effectiveIdea || null,
      seoAudit,
    };
  }

  const created = await prisma.blogPost.create({
    data: candidatePostPayload,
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
      metadata: {
        slug: created.slug,
        status: created.status,
        scheduledAt: created.scheduledAt,
        seoAuditPassed: seoAudit.passed,
      },
    },
    prisma
  );

  if (publishNow) {
    return publishPortfolioPostNow(userId, created.id, {
      ...deps,
      transientExtras: { sourceName, keyTakeaways, trendingScore },
    });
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
  const entry = buildPortfolioJsonEntry(post, config, deps.transientExtras || {});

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
 * Weekly cron job: runs fresh trending discovery and generates up to `postsPerWeek` blog articles
 * for every enabled PersonalSiteConfig, scheduling them on configured days without collisions.
 */
export async function runWeeklyPortfolioBlogGenerationJob(deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const now = deps.now || new Date();
  const dryRun = Boolean(deps.dryRun);
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const discoverTrendsFn = deps.discoverPortfolioBlogTrends || discoverPortfolioBlogTrends;

  const configs = await prisma.personalSiteConfig.findMany({
    where: { isEnabled: true },
  });

  const results = [];

  for (const config of configs) {
    const existingThisWeek =
      typeof prisma.blogPost?.count === 'function'
        ? await prisma.blogPost.count({
            where: {
              destination: 'PORTFOLIO',
              userId: config.userId,
              OR: [
                { scheduledAt: { gte: now, lte: weekAhead }, status: { in: ['scheduled', 'published'] } },
                { publishedAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000), lte: weekAhead } },
              ],
            },
          })
        : 0;

    const needed = Math.max(0, (config.postsPerWeek || 2) - existingThisWeek);
    if (needed === 0) {
      results.push({
        siteUrl: config.siteUrl,
        needed: 0,
        created: 0,
        skipped: 'WEEK_ALREADY_FILLED',
        ...(dryRun ? { dryRun: true, plannedSlots: [], previews: [] } : {}),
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

    const recentPortfolioPosts = await prisma.blogPost.findMany({
      where: { destination: 'PORTFOLIO' },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, title: true, sourceUrl: true },
    });
    const usedUrls = new Set(
      recentPortfolioPosts.map((p) => canonicalizeUrl(p.sourceUrl)).filter(Boolean)
    );
    const usedTitles = recentPortfolioPosts
      .map((p) => {
        const norm = normalizeTitleForDedupe(p.title);
        return { norm, slug: norm.replace(/\s+/g, '-') };
      })
      .filter((entry) => Boolean(entry.norm));

    // Always run fresh trending research even when no PERSONAL Brand exists
    let freshTrends = [];
    try {
      const trendResult = await discoverTrendsFn(
        config.userId,
        { topics: config.topics, limitPerSource: 5 },
        { ...deps, prisma }
      );
      freshTrends = (Array.isArray(trendResult?.trends) ? trendResult.trends : [])
        .filter((candidate) => !isCandidateMatchingExisting(candidate, usedUrls, usedTitles))
        .sort(
          (a, b) =>
            (b?.scoreBreakdown?.compositeScore ?? b?.relevanceScore ?? 0) -
            (a?.scoreBreakdown?.compositeScore ?? a?.relevanceScore ?? 0)
        );
    } catch (err) {
      logger.warn('Portfolio weekly fresh trend discovery skipped cleanly', { error: err.message });
    }

    // Pull grounded unused ideas from user's Personal LinkedIn brand if available
    const personalBrand = prisma.brand?.findFirst
      ? await prisma.brand.findFirst({
          where: { userId: config.userId, brandType: 'PERSONAL', isActive: true },
          select: { id: true },
        })
      : null;

    if (personalBrand && !dryRun) {
      try {
        await discoverTopicsForBrand(config.userId, personalBrand.id, { limitPerFeed: 2 }, deps);
      } catch (err) {
        logger.warn('Blog weekly topic discovery skipped cleanly', { error: err.message });
      }
    }

    const brandIdeas =
      personalBrand && prisma.contentIdea?.findMany
        ? await prisma.contentIdea.findMany({
            where: { brandId: personalBrand.id, status: { in: ['NEW', 'APPROVED'] } },
            orderBy: [{ relevanceScore: 'desc' }, { createdAt: 'desc' }],
            take: slots.length * 2,
          })
        : [];

    const rankedCandidates = [];
    for (const trend of freshTrends) {
      if (!isCandidateMatchingExisting(trend, usedUrls, usedTitles)) {
        rankedCandidates.push(trend);
        const canon = trend.canonicalUrl || canonicalizeUrl(trend.sourceUrl);
        if (canon) usedUrls.add(canon);
        const norm = normalizeTitleForDedupe(trend.title || trend.topic);
        if (norm) usedTitles.push({ norm, slug: norm.replace(/\s+/g, '-') });
      }
    }
    for (const ideaRow of brandIdeas) {
      if (!isCandidateMatchingExisting(ideaRow, usedUrls, usedTitles)) {
        rankedCandidates.push(ideaRow);
        const canon = canonicalizeUrl(ideaRow.sourceUrl);
        if (canon) usedUrls.add(canon);
        const norm = normalizeTitleForDedupe(ideaRow.topic);
        if (norm) usedTitles.push({ norm, slug: norm.replace(/\s+/g, '-') });
      }
    }

    let createdCount = 0;
    let abortedDueToQuota = false;
    const previews = [];

    for (let i = 0; i < slots.length; i += 1) {
      const candidate = rankedCandidates[i] || null;
      const fallbackTopic = config.topics[i % Math.max(config.topics.length, 1)];
      try {
        const result = await generatePortfolioBlogPost(
          config.userId,
          {
            topic: candidate?.topic || candidate?.title || fallbackTopic,
            idea: candidate,
            scheduledAt: slots[i],
            publishNow: false,
            dryRun,
          },
          { ...deps, prisma }
        );
        if (dryRun) {
          previews.push(result);
        } else {
          createdCount += 1;
        }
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
      created: dryRun ? 0 : createdCount,
      abortedDueToQuota,
      ...(dryRun
        ? {
            dryRun: true,
            plannedSlots: slots.map((s) => s.toISOString()),
            previews,
          }
        : {}),
    });
  }

  return dryRun ? { dryRun: true, sites: results } : { sites: results };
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
