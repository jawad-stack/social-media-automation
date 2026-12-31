import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { computeSimilarity } from '../../utils/textSimilarity.js';
import { analyzeResearchedTopics, generateBrandIdeas } from '../ai/ai.service.js';
import { getBrandById } from '../brands/brands.service.js';
import { recordActivity } from '../logs/logs.service.js';
import {
  DEFAULT_BRAND_FEEDS,
  fetchSingleFeed,
  parseFeedXml,
} from './research.feeds.js';
import {
  canonicalizeUrl,
  deduplicateTrendingCandidates,
  discoverTrendingTopics,
  normalizeTitleForDedupe,
  scoreTrendingCandidate,
} from './research.trending.js';

export { fetchSingleFeed, parseFeedXml };

function isTitleDuplicate(title, existingEntries) {
  const norm = normalizeTitleForDedupe(title);
  if (!norm) return false;
  const slug = norm.replace(/\s+/g, '-');

  for (const existing of existingEntries) {
    if (slug && existing.slug && slug === existing.slug) {
      return true;
    }
    if (existing.norm && computeSimilarity(norm, existing.norm, 1) >= 0.72) {
      return true;
    }
  }
  return false;
}

/**
 * Fetch curated RSS/Atom feeds and public viral/trending sources for a brand,
 * deduplicate against batch and historical ContentIdeas, score deterministically,
 * optionally enrich category/summary via Gemini, and persist new ContentIdeas.
 */
export async function discoverTopicsForBrand(
  userId,
  brandId,
  { limitPerFeed = 3, useAiAnalysis = true, includeTrending = true, limitPerSource = 5 } = {},
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const fetchImpl = deps.fetchImpl || fetch;
  const brand = await getBrandById(userId, brandId, prisma);

  const useOnlyInjectedFeeds =
    (Boolean(deps.feeds) && deps.includeTrending !== true) || includeTrending === false;
  const feeds = deps.feeds || DEFAULT_BRAND_FEEDS[brand.slug] || [];

  const rawCollected = [];
  const sourceErrors = [];

  if (feeds.length > 0) {
    const feedSettled = await Promise.allSettled(
      feeds.map((feed) => fetchSingleFeed(feed, fetchImpl))
    );
    for (let i = 0; i < feedSettled.length; i += 1) {
      const feed = feeds[i];
      const outcome = feedSettled[i];
      if (outcome.status === 'fulfilled') {
        const sliced = outcome.value.slice(0, limitPerFeed).map((item) => ({
          ...item,
          sourceType: feed.sourceType || item.sourceType || 'rss',
          canonicalUrl: canonicalizeUrl(item.sourceUrl),
          metrics: {},
          tags: [],
        }));
        rawCollected.push(...sliced);
      } else {
        const msg = outcome.reason?.message || 'Feed fetch failed';
        sourceErrors.push({ source: feed.name, error: msg });
        logger.warn('RSS feed fetch failed', { feed: feed.name, error: msg });
      }
    }
  }

  if (!useOnlyInjectedFeeds) {
    const trendingResult = await discoverTrendingTopics(
      {
        topics: [...(brand.topics || []), ...(brand.contentPillars || [])],
        contentPillars: brand.contentPillars || [],
        limitPerSource,
      },
      deps
    );
    rawCollected.push(...trendingResult.trends);
    sourceErrors.push(...trendingResult.sourceErrors);
  }

  const feedErrors = sourceErrors.map((err) => ({ feed: err.source, error: err.error }));

  if (rawCollected.length === 0) {
    return { created: [], skippedDuplicates: 0, feedErrors, sourceErrors };
  }

  const batchDeduped = deduplicateTrendingCandidates(rawCollected);
  const existingRows = await prisma.contentIdea.findMany({
    where: { brandId: brand.id },
    select: { sourceUrl: true, topic: true },
  });

  const existingUrls = new Set(
    existingRows.map((r) => canonicalizeUrl(r.sourceUrl)).filter(Boolean)
  );
  const existingTitles = existingRows
    .map((r) => {
      const norm = normalizeTitleForDedupe(r.topic);
      return { norm, slug: norm.replace(/\s+/g, '-') };
    })
    .filter((entry) => Boolean(entry.norm));

  const freshItems = batchDeduped
    .filter((item) => {
      const canon = item.canonicalUrl || canonicalizeUrl(item.sourceUrl);
      if (canon && existingUrls.has(canon)) {
        return false;
      }
      if (isTitleDuplicate(item.title, existingTitles)) {
        return false;
      }
      return true;
    })
    .map((item) =>
      scoreTrendingCandidate(item, {
        topics: brand.topics || [],
        contentPillars: brand.contentPillars || [],
      })
    )
    .sort((a, b) => b.scoreBreakdown.compositeScore - a.scoreBreakdown.compositeScore);

  const skippedDuplicates = rawCollected.length - freshItems.length;

  if (freshItems.length === 0) {
    return { created: [], skippedDuplicates, feedErrors, sourceErrors };
  }

  let analysisByIndex = new Map();
  const env = getEnv();
  const canUseAi = useAiAnalysis && (Boolean(deps.aiClient) || env.hasGeminiConfig);

  if (canUseAi) {
    try {
      const { analyses } = await analyzeResearchedTopics(
        { brand, items: freshItems.slice(0, 10) },
        deps
      );
      analysisByIndex = new Map(analyses.map((a) => [a.index, a]));
    } catch (error) {
      logger.warn('AI topic analysis fallback to deterministic scoring', { error: error.message });
    }
  }

  const created = [];
  for (let i = 0; i < freshItems.length; i += 1) {
    const item = freshItems[i];
    const ai = analysisByIndex.get(i);
    const idea = await prisma.contentIdea.create({
      data: {
        brandId: brand.id,
        topic: item.title,
        description: item.description || item.title,
        source: item.source,
        sourceUrl: item.sourceUrl,
        publishedAt: item.publishedAt,
        category: ai?.category || item.category,
        researchSummary: ai?.researchSummary || item.description || null,
        relevanceScore: item.scoreBreakdown.compositeScore,
        isFactBased: true,
        status: 'NEW',
      },
    });
    created.push(idea);
  }

  await recordActivity(
    {
      userId,
      action: 'RESEARCH_TOPICS_DISCOVERED',
      entityType: 'Brand',
      entityId: brand.id,
      metadata: {
        createdCount: created.length,
        skippedDuplicates,
        feedErrorsCount: feedErrors.length,
      },
    },
    prisma
  );

  return { created, skippedDuplicates, feedErrors, sourceErrors };
}

/**
 * Discover and rank live trending topics for the user's personal portfolio blog
 * without writing to the database.
 */
export async function discoverPortfolioBlogTrends(
  userId,
  { topics, limitPerSource = 5 } = {},
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();

  let resolvedTopics = Array.isArray(topics) ? topics.filter(Boolean) : [];
  if (resolvedTopics.length === 0 && prisma?.personalSiteConfig?.findUnique) {
    const config = await prisma.personalSiteConfig.findUnique({ where: { userId } });
    if (Array.isArray(config?.topics)) {
      resolvedTopics = config.topics.filter(Boolean);
    }
  }

  const discovery = await discoverTrendingTopics(
    {
      topics: resolvedTopics,
      contentPillars: resolvedTopics,
      extraFeeds: DEFAULT_BRAND_FEEDS['personal-linkedin'] || [],
      limitPerSource,
    },
    deps
  );

  const recentBlogPosts = prisma?.blogPost?.findMany
    ? await prisma.blogPost.findMany({
        where: { destination: 'PORTFOLIO' },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { id: true, title: true, sourceUrl: true },
      })
    : [];

  const existingUrls = new Set(
    recentBlogPosts.map((p) => canonicalizeUrl(p.sourceUrl)).filter(Boolean)
  );
  const existingTitles = recentBlogPosts
    .map((p) => ({
      norm: normalizeTitleForDedupe(p.title),
      slug: normalizeTitleForDedupe(p.title).replace(/\s+/g, '-'),
    }))
    .filter((entry) => Boolean(entry.norm));

  const trends = discovery.trends
    .filter((candidate) => {
      const canon = candidate.canonicalUrl || canonicalizeUrl(candidate.sourceUrl);
      if (canon && existingUrls.has(canon)) return false;

      const candNorm = normalizeTitleForDedupe(candidate.title);
      const candSlug = candNorm.replace(/\s+/g, '-');
      for (const existing of existingTitles) {
        if (candSlug && existing.slug && candSlug === existing.slug) return false;
        if (candNorm && existing.norm && computeSimilarity(candNorm, existing.norm, 1) >= 0.62) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => b.scoreBreakdown.compositeScore - a.scoreBreakdown.compositeScore);

  return {
    trends,
    sourceErrors: discovery.sourceErrors,
    discoveredAt: discovery.discoveredAt,
  };
}

/**
 * Generate pure AI content ideas (marked isFactBased=false, sourceUrl=null).
 */
export async function generateAiIdeasForBrand(userId, brandId, { count = 5 } = {}, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);

  const existing = await prisma.contentIdea.findMany({
    where: { brandId: brand.id },
    select: { topic: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const { ideas, model } = await generateBrandIdeas(
    { brand, count, existingTopics: existing.map((e) => e.topic) },
    deps
  );

  const created = [];
  for (const idea of ideas) {
    const row = await prisma.contentIdea.create({
      data: {
        brandId: brand.id,
        topic: idea.topic,
        description: idea.description,
        source: 'AI_IDEATION',
        sourceUrl: null,
        category: idea.category,
        researchSummary: null,
        relevanceScore: idea.relevanceScore,
        isFactBased: false,
        status: 'NEW',
      },
    });
    created.push(row);
  }

  await recordActivity(
    {
      userId,
      action: 'AI_IDEAS_GENERATED',
      entityType: 'Brand',
      entityId: brand.id,
      metadata: { count: created.length, model },
    },
    prisma
  );

  return created;
}

export async function listContentIdeas(
  userId,
  { brandId, status, limit = 50 } = {},
  prisma = getPrisma()
) {
  return prisma.contentIdea.findMany({
    where: {
      brand: { userId },
      ...(brandId ? { brandId } : {}),
      ...(status ? { status } : {}),
    },
    include: {
      brand: { select: { id: true, name: true, slug: true, brandType: true } },
    },
    orderBy: [{ relevanceScore: 'desc' }, { createdAt: 'desc' }],
    take: Math.min(Number(limit) || 50, 100),
  });
}

export async function updateContentIdeaStatus(userId, ideaId, status, prisma = getPrisma()) {
  const existing = await prisma.contentIdea.findFirst({
    where: { id: ideaId, brand: { userId } },
  });
  if (!existing) {
    throw new NotFoundError('Content idea not found', 'IDEA_NOT_FOUND');
  }
  return prisma.contentIdea.update({
    where: { id: ideaId },
    data: { status },
  });
}
