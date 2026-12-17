import { XMLParser } from 'fast-xml-parser';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { analyzeResearchedTopics, generateBrandIdeas } from '../ai/ai.service.js';
import { getBrandById } from '../brands/brands.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { DEFAULT_BRAND_FEEDS } from './research.feeds.js';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

function stripHtml(input = '') {
  return String(input)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractText(field) {
  if (!field) return '';
  if (typeof field === 'string') return field;
  if (typeof field === 'object' && typeof field['#text'] === 'string') return field['#text'];
  return String(field);
}

function extractAtomLink(linkField) {
  if (!linkField) return null;
  if (typeof linkField === 'string') return linkField;
  if (Array.isArray(linkField)) {
    const alt = linkField.find((l) => l?.['@_rel'] === 'alternate') || linkField[0];
    return alt?.['@_href'] || null;
  }
  return linkField['@_href'] || null;
}

function isValidHttpUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Parse RSS 2.0 or Atom XML string into normalized feed item objects.
 */
export function parseFeedXml(xmlText, feedMeta) {
  const parsed = xmlParser.parse(xmlText);
  const items = [];

  if (parsed?.rss?.channel?.item) {
    const rawItems = Array.isArray(parsed.rss.channel.item)
      ? parsed.rss.channel.item
      : [parsed.rss.channel.item];

    for (const entry of rawItems) {
      const link = extractText(entry.link).trim();
      const title = stripHtml(extractText(entry.title));
      if (!title || !isValidHttpUrl(link)) continue;

      items.push({
        title,
        description: stripHtml(extractText(entry.description || entry['content:encoded'])).slice(0, 600),
        source: feedMeta.name,
        sourceUrl: link,
        publishedAt: entry.pubDate ? new Date(entry.pubDate) : null,
        category: feedMeta.category,
      });
    }
  } else if (parsed?.feed?.entry) {
    const rawEntries = Array.isArray(parsed.feed.entry)
      ? parsed.feed.entry
      : [parsed.feed.entry];

    for (const entry of rawEntries) {
      const link = extractAtomLink(entry.link);
      const title = stripHtml(extractText(entry.title));
      if (!title || !isValidHttpUrl(link)) continue;

      const dateStr = entry.published || entry.updated;
      items.push({
        title,
        description: stripHtml(extractText(entry.summary || entry.content)).slice(0, 600),
        source: feedMeta.name,
        sourceUrl: link,
        publishedAt: dateStr ? new Date(dateStr) : null,
        category: feedMeta.category,
      });
    }
  }

  return items.filter(
    (item) => !item.publishedAt || !Number.isNaN(item.publishedAt.getTime())
  );
}

function computeKeywordRelevance(item, brand) {
  const haystack = `${item.title} ${item.description}`.toLowerCase();
  const keywords = [...(brand.topics || []), ...(brand.contentPillars || [])]
    .flatMap((phrase) => phrase.toLowerCase().split(/\W+/))
    .filter((word) => word.length >= 4);

  if (keywords.length === 0) return 0.5;
  const unique = new Set(keywords);
  let hits = 0;
  for (const kw of unique) {
    if (haystack.includes(kw)) hits += 1;
  }
  return Number(Math.min(1, 0.3 + hits * 0.15).toFixed(2));
}

async function fetchSingleFeed(feed, fetchImpl = fetch) {
  const response = await fetchImpl(feed.url, {
    headers: {
      'User-Agent': 'LinkedInAutopilotResearchBot/1.0 (+RSS-Reader)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
    },
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`Feed returned HTTP ${response.status}`);
  }

  const xml = await response.text();
  return parseFeedXml(xml, feed);
}

/**
 * Fetch permitted RSS/Atom feeds for a brand, optionally score via Gemini, and persist new ContentIdeas.
 */
export async function discoverTopicsForBrand(
  userId,
  brandId,
  { limitPerFeed = 3, useAiAnalysis = true } = {},
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const fetchImpl = deps.fetchImpl || fetch;
  const brand = await getBrandById(userId, brandId, prisma);
  const feeds = deps.feeds || DEFAULT_BRAND_FEEDS[brand.slug] || [];

  const collected = [];
  const feedErrors = [];

  for (const feed of feeds) {
    try {
      const parsedItems = await fetchSingleFeed(feed, fetchImpl);
      collected.push(...parsedItems.slice(0, limitPerFeed));
    } catch (error) {
      feedErrors.push({ feed: feed.name, error: error.message });
      logger.warn('RSS feed fetch failed', { feed: feed.name, error: error.message });
    }
  }

  if (collected.length === 0) {
    return { created: [], skippedDuplicates: 0, feedErrors };
  }

  // Deduplicate by sourceUrl already stored for this brand
  const existingUrls = new Set(
    (
      await prisma.contentIdea.findMany({
        where: { brandId: brand.id, sourceUrl: { not: null } },
        select: { sourceUrl: true },
      })
    ).map((r) => r.sourceUrl)
  );

  const freshItems = collected.filter((item) => !existingUrls.has(item.sourceUrl));
  const skippedDuplicates = collected.length - freshItems.length;

  if (freshItems.length === 0) {
    return { created: [], skippedDuplicates, feedErrors };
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
      logger.warn('AI topic analysis fallback to keyword scoring', { error: error.message });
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
        relevanceScore: ai?.relevanceScore ?? computeKeywordRelevance(item, brand),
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
      metadata: { createdCount: created.length, skippedDuplicates, feedErrorsCount: feedErrors.length },
    },
    prisma
  );

  return { created, skippedDuplicates, feedErrors };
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
