import { logger } from '../../utils/logger.js';
import { computeSimilarity, normalizeText } from '../../utils/textSimilarity.js';
import { isValidHttpUrl, parseFeedXml, stripHtml } from './research.feeds.js';

export const RESEARCH_USER_AGENT =
  'LinkedInAutopilotResearchBot/1.0 (+https://jawad-iqbal.vercel.app)';
const DEFAULT_TIMEOUT_MS = 6000;
const HN_ITEM_TIMEOUT_MS = 4000;
const DEFAULT_RETRY_DELAY_MS = 200;

const TRACKING_PARAM_EXACT = new Set([
  'ref',
  'source',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'si',
]);

const TRAILING_PUBLISHER_SUFFIX_RE =
  /\s*(?:-|–|—|\|)\s*(?:DEV Community|Hacker News|Medium|InfoQ|TechCrunch|GitHub)\s*$/i;

const GEO_INTENT_RE =
  /\b(how|why|vs|versus|comparison|benchmark|migration|architecture|guide|production|scaling|patterns|debugging|checklist|tradeoffs?)\b|\?/gi;

const HIGH_VALUE_ENTITIES = [
  'react',
  'next.js',
  'nextjs',
  'node.js',
  'nodejs',
  'typescript',
  'postgresql',
  'prisma',
  'mongodb',
  'ai',
  'agent',
  'agents',
  'langgraph',
  'gemini',
  'llm',
  'voice',
  'vapi',
  'api',
  'microservices',
  'docker',
  'kubernetes',
  'seo',
  'geo',
  'performance',
  'cache',
  'queue',
];

const CORE_ENGINEERING_STACK = [
  'react',
  'next',
  'node',
  'typescript',
  'postgres',
  'prisma',
  'mongo',
  'ai',
  'agent',
  'llm',
  'backend',
  'architecture',
  'seo',
  'performance',
];

const DEVTO_TAG_MAP = new Map([
  ['react', 'react'],
  ['reactjs', 'react'],
  ['next', 'nextjs'],
  ['nextjs', 'nextjs'],
  ['node', 'node'],
  ['nodejs', 'node'],
  ['express', 'node'],
  ['typescript', 'typescript'],
  ['javascript', 'javascript'],
  ['postgres', 'postgres'],
  ['postgresql', 'postgres'],
  ['prisma', 'prisma'],
  ['mongodb', 'mongodb'],
  ['ai', 'ai'],
  ['llm', 'ai'],
  ['langgraph', 'ai'],
  ['gemini', 'ai'],
  ['seo', 'seo'],
  ['performance', 'performance'],
  ['architecture', 'architecture'],
  ['docker', 'docker'],
  ['kubernetes', 'kubernetes'],
  ['devops', 'devops'],
]);

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function round4(value) {
  return Number(Number(value || 0).toFixed(4));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildAbortSignal(timeoutMs, externalSignal) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (externalSignal && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([externalSignal, timeoutSignal]);
  }
  return externalSignal || timeoutSignal;
}

function isTransientStatus(status) {
  return status >= 500 && status <= 599;
}

function isRetryableNetworkError(error, externalSignal) {
  if (externalSignal?.aborted) return false;
  if (!error) return false;
  if (typeof error.status === 'number') {
    return isTransientStatus(error.status);
  }
  const name = String(error.name || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('network') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('enotfound') ||
    msg.includes('fetch failed')
  );
}

/**
 * Fetch wrapper with bounded timeout, descriptive User-Agent, and at most 1 transient retry
 * (200ms backoff) on network/timeout/5xx errors. Never retries 4xx/403/429.
 */
export async function fetchWithRetry(
  url,
  fetchOptions = {},
  {
    fetchImpl = fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = 1,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    signal,
  } = {}
) {
  const headers = {
    'User-Agent': RESEARCH_USER_AGENT,
    ...(fetchOptions.headers || {}),
  };

  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        ...fetchOptions,
        headers,
        signal: buildAbortSignal(timeoutMs, signal),
      });

      const status = typeof response?.status === 'number' ? response.status : response?.ok ? 200 : 500;

      if (!response?.ok) {
        const err = new Error(`HTTP ${status} from ${url}`);
        err.status = status;
        if (attempt < maxRetries && isTransientStatus(status)) {
          lastError = err;
          await sleep(retryDelayMs);
          continue;
        }
        throw err;
      }

      return response;
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isRetryableNetworkError(error, signal)) {
        await sleep(retryDelayMs);
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}

/**
 * Canonicalize an HTTP(S) URL for cross-source deduplication.
 */
export function canonicalizeUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  try {
    const parsed = new URL(trimmed);
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    parsed.hash = '';

    const keptParams = [];
    for (const [key, value] of parsed.searchParams.entries()) {
      const lowerKey = key.toLowerCase();
      if (lowerKey.startsWith('utm_') || TRACKING_PARAM_EXACT.has(lowerKey)) {
        continue;
      }
      keptParams.push([key, value]);
    }

    keptParams.sort(([aKey, aVal], [bKey, bVal]) => {
      if (aKey === bKey) return aVal.localeCompare(bVal);
      return aKey.localeCompare(bKey);
    });

    parsed.search = '';
    for (const [k, v] of keptParams) {
      parsed.searchParams.append(k, v);
    }

    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    }

    return parsed.toString();
  } catch {
    return trimmed;
  }
}

/**
 * Normalize a title by removing trailing publisher suffixes and punctuation noise.
 */
export function normalizeTitleForDedupe(title = '') {
  const stripped = String(title || '')
    .trim()
    .replace(TRAILING_PUBLISHER_SUFFIX_RE, '')
    .trim();
  return normalizeText(stripped);
}

function slugForTitleDedupe(title = '') {
  return normalizeTitleForDedupe(title).replace(/\s+/g, '-');
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await mapper(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * Source 1: Hacker News Top & Best Stories (Firebase Public JSON API).
 */
export async function fetchHackerNewsTrends(
  { maxCandidates = 20, timeoutMs = DEFAULT_TIMEOUT_MS, retryDelayMs = DEFAULT_RETRY_DELAY_MS, signal } = {},
  { fetchImpl = fetch } = {}
) {
  const listUrls = [
    'https://hacker-news.firebaseio.com/v0/topstories.json',
    'https://hacker-news.firebaseio.com/v0/beststories.json',
  ];

  const listResults = await Promise.allSettled(
    listUrls.map(async (url) => {
      const res = await fetchWithRetry(
        url,
        { headers: { Accept: 'application/json' } },
        { fetchImpl, timeoutMs, retryDelayMs, signal }
      );
      return res.json();
    })
  );

  const seenIds = new Set();
  const orderedIds = [];
  let succeededLists = 0;
  let firstError = null;

  for (const res of listResults) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      succeededLists += 1;
      for (const id of res.value) {
        if (typeof id === 'number' && !seenIds.has(id)) {
          seenIds.add(id);
          orderedIds.push(id);
        }
      }
    } else if (res.status === 'rejected' && !firstError) {
      firstError = res.reason;
    }
  }

  if (succeededLists === 0) {
    throw firstError || new Error('Failed to fetch Hacker News story lists');
  }

  const targetIds = orderedIds.slice(0, maxCandidates);
  const itemResults = await mapWithConcurrency(targetIds, 5, async (id) => {
    try {
      const res = await fetchWithRetry(
        `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
        { headers: { Accept: 'application/json' } },
        {
          fetchImpl,
          timeoutMs: Math.min(timeoutMs, HN_ITEM_TIMEOUT_MS),
          maxRetries: 1,
          retryDelayMs,
          signal,
        }
      );
      return await res.json();
    } catch {
      return null;
    }
  });

  const candidates = [];
  for (const item of itemResults) {
    if (!item || item.type !== 'story' || item.dead || item.deleted || !item.title) {
      continue;
    }

    const title = stripHtml(item.title);
    if (!title) continue;

    const points = Number(item.score || 0);
    const comments = Number(item.descendants || 0);
    const sourceUrl = isValidHttpUrl(item.url)
      ? item.url
      : `https://news.ycombinator.com/item?id=${item.id}`;
    const textDesc = item.text ? stripHtml(item.text).slice(0, 600) : '';

    candidates.push({
      title,
      description:
        textDesc || `Trending on Hacker News (${points} points, ${comments} comments)`,
      source: 'Hacker News',
      sourceType: 'hackernews',
      sourceUrl,
      canonicalUrl: canonicalizeUrl(sourceUrl),
      publishedAt: item.time ? new Date(item.time * 1000) : null,
      category: 'Tech & Engineering Trends',
      metrics: { points, comments },
      tags: [],
    });
  }

  return candidates;
}

/**
 * Derive up to 2 clean Dev.to tags from configured brand/portfolio topics.
 */
export function deriveDevToTags(topics = []) {
  const tags = [];
  const seen = new Set();

  for (const topic of topics) {
    const tokens = String(topic || '')
      .toLowerCase()
      .replace(/next\.js/g, 'nextjs')
      .replace(/node\.js/g, 'nodejs')
      .split(/[^a-z0-9]+/)
      .filter(Boolean);

    for (const token of tokens) {
      const mapped = DEVTO_TAG_MAP.get(token);
      if (mapped && !seen.has(mapped)) {
        seen.add(mapped);
        tags.push(mapped);
        if (tags.length >= 2) return tags;
      }
    }
  }

  return tags;
}

/**
 * Source 2: Dev.to Top & Rising Articles (Public Forem REST API).
 */
export async function fetchDevToTrends(
  {
    topics = [],
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    signal,
  } = {},
  { fetchImpl = fetch } = {}
) {
  const endpoints = [
    'https://dev.to/api/articles?top=7&per_page=15',
    'https://dev.to/api/articles?state=rising&per_page=15',
  ];

  const tags = deriveDevToTags(topics);
  for (const tag of tags.slice(0, 2)) {
    endpoints.push(`https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&top=7&per_page=10`);
  }

  const results = await Promise.allSettled(
    endpoints.map(async (url) => {
      const res = await fetchWithRetry(
        url,
        { headers: { Accept: 'application/json' } },
        { fetchImpl, timeoutMs, retryDelayMs, signal }
      );
      return res.json();
    })
  );

  let succeeded = 0;
  let firstError = null;
  const byCanonical = new Map();

  for (const res of results) {
    if (res.status !== 'fulfilled') {
      if (!firstError) firstError = res.reason;
      continue;
    }
    if (!Array.isArray(res.value)) continue;
    succeeded += 1;

    for (const article of res.value) {
      const title = stripHtml(article?.title || '');
      const rawUrl = article?.url || article?.canonical_url;
      if (!title || !isValidHttpUrl(rawUrl)) continue;

      const canonicalUrl = canonicalizeUrl(rawUrl);
      const reactions = Number(
        article.public_reactions_count ?? article.positive_reactions_count ?? 0
      );
      const comments = Number(article.comments_count ?? 0);
      const publishedAt = article.published_at ? new Date(article.published_at) : null;
      const articleTags = Array.isArray(article.tag_list)
        ? article.tag_list.map((t) => String(t).trim()).filter(Boolean)
        : typeof article.tags === 'string'
          ? article.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : [];

      const candidate = {
        title,
        description: stripHtml(article.description || '').slice(0, 600) || title,
        source: 'Dev.to',
        sourceType: 'devto',
        sourceUrl: rawUrl,
        canonicalUrl,
        publishedAt:
          publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt : null,
        category: articleTags[0] || 'Software Engineering',
        metrics: { reactions, comments },
        tags: articleTags,
      };

      const existing = byCanonical.get(canonicalUrl);
      if (!existing || candidate.metrics.reactions > existing.metrics.reactions) {
        byCanonical.set(canonicalUrl, candidate);
      }
    }
  }

  if (succeeded === 0) {
    throw firstError || new Error('Failed to fetch Dev.to articles');
  }

  return Array.from(byCanonical.values());
}

/**
 * Parse GitHub Trending HTML `<article class="Box-row">` blocks without external HTML parser.
 */
export function parseGitHubTrendingHtml(html = '', now = new Date()) {
  const rows = [];
  const articleRe = /<article[^>]*class="[^"]*Box-row[^"]*"[^>]*>([\s\S]*?)<\/article>/gi;
  let match;

  while ((match = articleRe.exec(String(html || ''))) !== null) {
    const block = match[1];
    const h2HrefMatch = block.match(
      /<h2[^>]*>[\s\S]*?<a[^>]*href="\/([^"\s?#]+\/[^"\s?#]+)"/i
    );
    if (!h2HrefMatch) continue;

    const repoPath = h2HrefMatch[1].replace(/\/+$/, '');
    const descMatch =
      block.match(/<p[^>]*class="[^"]*color-fg-muted[^"]*"[^>]*>([\s\S]*?)<\/p>/i) ||
      block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const description = descMatch ? stripHtml(descMatch[1]).slice(0, 600) : '';

    const langMatch = block.match(/itemprop="programmingLanguage"[^>]*>([^<]+)</i);
    const language = langMatch ? stripHtml(langMatch[1]) : undefined;

    const escapedRepo = repoPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const totalStarsAnchorMatch = block.match(
      new RegExp(`<a[^>]*href="\\/${escapedRepo}\\/stargazers"[^>]*>([\\s\\S]*?)<\\/a>`, 'i')
    );
    const totalStarsText = totalStarsAnchorMatch ? stripHtml(totalStarsAnchorMatch[1]) : '';
    const totalStarsMatch = totalStarsText.match(/([\d,]+)/);
    const totalStars = totalStarsMatch
      ? Number(totalStarsMatch[1].replace(/,/g, ''))
      : 0;

    const starsTodayMatch = block.match(/([\d,]+)\s+stars\s+today/i);
    const starsToday = starsTodayMatch
      ? Number(starsTodayMatch[1].replace(/,/g, ''))
      : 0;

    const sourceUrl = `https://github.com/${repoPath}`;
    const title = `${repoPath}: ${description || 'Trending open-source repository'}`;

    rows.push({
      title,
      description:
        description ||
        `Trending on GitHub (${starsToday} stars today, ${totalStars} total stars)`,
      source: 'GitHub Trending',
      sourceType: 'github',
      sourceUrl,
      canonicalUrl: canonicalizeUrl(sourceUrl),
      publishedAt: now,
      category: language ? `Open Source (${language})` : 'Open Source & GitHub',
      metrics: {
        starsToday,
        totalStars,
        ...(language ? { language } : {}),
      },
      tags: language ? [language.toLowerCase()] : [],
    });
  }

  return rows;
}

/**
 * Source 3: GitHub Trending HTML with unauthenticated GitHub Search API fallback.
 */
export async function fetchGitHubTrends(
  {
    topics = [],
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    now = new Date(),
    signal,
  } = {},
  { fetchImpl = fetch } = {}
) {
  let primaryError = null;
  const collected = new Map();

  const htmlHeaders = {
    Accept: 'text/html,application/xhtml+xml',
    'User-Agent': 'Mozilla/5.0 (compatible; LinkedInAutopilotResearchBot/1.0)',
  };

  try {
    const res = await fetchWithRetry(
      'https://github.com/trending?since=daily',
      { headers: htmlHeaders },
      { fetchImpl, timeoutMs, retryDelayMs, signal }
    );
    const html = await res.text();
    for (const row of parseGitHubTrendingHtml(html, now)) {
      collected.set(row.canonicalUrl, row);
    }
  } catch (error) {
    primaryError = error;
  }

  // Optional TypeScript trending page if primary succeeded and topics target TypeScript/React/Next/Node
  const topicText = topics.join(' ').toLowerCase();
  if (
    collected.size > 0 &&
    /\b(typescript|next\.?js|react|node\.?js)\b/.test(topicText)
  ) {
    try {
      const tsRes = await fetchWithRetry(
        'https://github.com/trending/typescript?since=daily',
        { headers: htmlHeaders },
        { fetchImpl, timeoutMs, maxRetries: 0, signal }
      );
      const tsHtml = await tsRes.text();
      for (const row of parseGitHubTrendingHtml(tsHtml, now)) {
        if (!collected.has(row.canonicalUrl)) {
          collected.set(row.canonicalUrl, row);
        }
      }
    } catch {
      // Secondary language page failure is non-fatal when primary succeeded
    }
  }

  if (collected.size > 0) {
    return Array.from(collected.values());
  }

  // Fallback: unauthenticated GitHub Search Repositories API
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const query = `created:>=${sevenDaysAgo} topic:ai OR topic:nextjs OR topic:nodejs`;
  const fallbackUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=10`;

  try {
    const res = await fetchWithRetry(
      fallbackUrl,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': RESEARCH_USER_AGENT,
        },
      },
      { fetchImpl, timeoutMs, retryDelayMs, signal }
    );
    const payload = await res.json();
    const items = Array.isArray(payload?.items) ? payload.items : [];

    return items
      .filter((item) => item?.full_name && isValidHttpUrl(item?.html_url))
      .map((item) => {
        const description = stripHtml(item.description || '').slice(0, 600);
        const totalStars = Number(item.stargazers_count || 0);
        const language = item.language || undefined;
        const pushedAt = item.pushed_at ? new Date(item.pushed_at) : null;

        return {
          title: `${item.full_name}: ${description || 'Trending open-source repository'}`,
          description: description || `GitHub repository with ${totalStars} stars`,
          source: 'GitHub Trending',
          sourceType: 'github',
          sourceUrl: item.html_url,
          canonicalUrl: canonicalizeUrl(item.html_url),
          publishedAt: pushedAt && !Number.isNaN(pushedAt.getTime()) ? pushedAt : now,
          category: language ? `Open Source (${language})` : 'Open Source & GitHub',
          metrics: {
            totalStars,
            starsToday: 0,
            ...(language ? { language } : {}),
          },
          tags: Array.isArray(item.topics)
            ? item.topics.slice(0, 5)
            : language
              ? [language.toLowerCase()]
              : [],
        };
      });
  } catch (fallbackError) {
    throw primaryError || fallbackError;
  }
}

/**
 * Derive up to 3 concise Google News queries from configured topics.
 */
export function deriveGoogleNewsQueries(topics = []) {
  const queries = [];
  const seen = new Set();

  for (const rawTopic of topics) {
    const cleaned = String(rawTopic || '')
      .replace(/&/g, ' ')
      .replace(/[^\w\s.+/-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60)
      .trim();

    if (!cleaned || cleaned.length < 3) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    queries.push(cleaned);
    if (queries.length >= 3) break;
  }

  if (queries.length === 0) {
    return ['software engineering AI', 'Next.js Node.js TypeScript'];
  }

  return queries;
}

/**
 * Source 4: Google News RSS per-topic search feeds.
 */
export async function fetchGoogleNewsTrends(
  {
    topics = [],
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    signal,
  } = {},
  { fetchImpl = fetch } = {}
) {
  const queries = deriveGoogleNewsQueries(topics);
  const results = await Promise.allSettled(
    queries.map(async (query) => {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}+when:7d&hl=en-US&gl=US&ceid=US:en`;
      const res = await fetchWithRetry(
        url,
        {
          headers: {
            Accept: 'application/rss+xml, application/xml, text/xml',
          },
        },
        { fetchImpl, timeoutMs, retryDelayMs, signal }
      );
      const xmlText = await res.text();
      return parseFeedXml(xmlText, {
        name: `Google News (${query})`,
        category: query,
        sourceType: 'google_news',
      }).map((item) => ({
        ...item,
        sourceType: 'google_news',
        canonicalUrl: canonicalizeUrl(item.sourceUrl),
        metrics: {},
        tags: [query],
      }));
    })
  );

  let succeeded = 0;
  let firstError = null;
  const items = [];

  for (const res of results) {
    if (res.status === 'fulfilled') {
      succeeded += 1;
      items.push(...res.value);
    } else if (!firstError) {
      firstError = res.reason;
    }
  }

  if (succeeded === 0) {
    throw firstError || new Error('Failed to fetch Google News RSS feeds');
  }

  return items;
}

function getEngagementMagnitude(candidate) {
  const m = candidate?.metrics || {};
  switch (candidate?.sourceType) {
    case 'hackernews':
      return Number(m.points || 0) + 2 * Number(m.comments || 0);
    case 'devto':
      return Number(m.reactions || 0) + 2 * Number(m.comments || 0);
    case 'github':
      return Number(m.starsToday || 0) * 3 + Number(m.totalStars || 0) * 0.05;
    default:
      return 0;
  }
}

/**
 * Deduplicate trending candidates across sources by canonical URL, slug match, or >= 0.72 title similarity.
 * Tracks `corroborationCount` and `corroboratedSources[]`.
 */
export function deduplicateTrendingCandidates(candidates = []) {
  const kept = [];

  for (const raw of candidates) {
    if (!raw?.title || !raw?.sourceUrl) continue;

    const canonicalUrl = raw.canonicalUrl || canonicalizeUrl(raw.sourceUrl);
    const normalizedTitle = normalizeTitleForDedupe(raw.title);
    const titleSlug = slugForTitleDedupe(raw.title);
    const sourceLabel = raw.source || raw.sourceType || 'Unknown';

    const candidate = {
      ...raw,
      canonicalUrl,
      metrics: raw.metrics || {},
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      corroborationCount: raw.corroborationCount || 1,
      corroboratedSources: Array.isArray(raw.corroboratedSources) && raw.corroboratedSources.length
        ? [...new Set(raw.corroboratedSources)]
        : [sourceLabel],
    };

    let matchedIdx = -1;
    for (let i = 0; i < kept.length; i += 1) {
      const existing = kept[i];
      const existingNorm = normalizeTitleForDedupe(existing.title);
      const existingSlug = slugForTitleDedupe(existing.title);

      const urlMatch = canonicalUrl && existing.canonicalUrl && canonicalUrl === existing.canonicalUrl;
      const slugMatch = Boolean(titleSlug && existingSlug && titleSlug === existingSlug);
      const simMatch =
        normalizedTitle &&
        existingNorm &&
        computeSimilarity(normalizedTitle, existingNorm, 1) >= 0.72;

      if (urlMatch || slugMatch || simMatch) {
        matchedIdx = i;
        break;
      }
    }

    if (matchedIdx === -1) {
      kept.push(candidate);
    } else {
      const existing = kept[matchedIdx];
      const mergedSources = Array.from(
        new Set([...existing.corroboratedSources, ...candidate.corroboratedSources])
      );
      const preferIncoming =
        getEngagementMagnitude(candidate) > getEngagementMagnitude(existing);
      const primary = preferIncoming ? candidate : existing;
      const secondary = preferIncoming ? existing : candidate;

      kept[matchedIdx] = {
        ...primary,
        description:
          primary.description && primary.description.length >= (secondary.description || '').length
            ? primary.description
            : secondary.description || primary.description,
        tags: Array.from(new Set([...primary.tags, ...secondary.tags])),
        corroborationCount: mergedSources.length,
        corroboratedSources: mergedSources,
      };
    }
  }

  return kept;
}

/**
 * Compute deterministic, reproducible Viral + GEO + Niche composite score in [0, 1].
 */
export function scoreTrendingCandidate(
  candidate,
  { topics = [], contentPillars = [], now = new Date() } = {}
) {
  const m = candidate?.metrics || {};
  const sourceType = candidate?.sourceType || 'rss';
  const title = String(candidate?.title || '');
  const description = String(candidate?.description || '');
  const tags = Array.isArray(candidate?.tags) ? candidate.tags : [];
  const corroborationCount = Math.max(
    1,
    Number(candidate?.corroborationCount || candidate?.corroboratedSources?.length || 1)
  );
  const corroboratedSources = Array.isArray(candidate?.corroboratedSources)
    ? candidate.corroboratedSources
    : [candidate?.source || sourceType];

  // 1. viralScore (0..1, weight 0.45)
  let engagementNorm = 0.35;
  if (sourceType === 'hackernews') {
    const points = Number(m.points || 0);
    const comments = Number(m.comments || 0);
    engagementNorm = clamp(Math.log10(1 + points + 2 * comments) / Math.log10(1 + 500), 0, 1);
  } else if (sourceType === 'devto') {
    const reactions = Number(m.reactions || 0);
    const comments = Number(m.comments || 0);
    engagementNorm = clamp(Math.log10(1 + reactions + 2 * comments) / Math.log10(1 + 300), 0, 1);
  } else if (sourceType === 'github') {
    const starsToday = Number(m.starsToday || 0);
    const totalStars = Number(m.totalStars || 0);
    engagementNorm = clamp(
      Math.log10(1 + starsToday * 3 + totalStars * 0.05) / Math.log10(1 + 1500),
      0,
      1
    );
  }

  let recencyDecay = 0.6;
  if (candidate?.publishedAt) {
    const pubDate = candidate.publishedAt instanceof Date
      ? candidate.publishedAt
      : new Date(candidate.publishedAt);
    if (!Number.isNaN(pubDate.getTime())) {
      const ageHours = Math.max(0, (now.getTime() - pubDate.getTime()) / 3600000);
      recencyDecay = clamp(Math.exp((-Math.LN2 * ageHours) / 48), 0.2, 1.0);
    }
  }

  const corroborationBonus = Math.min(0.15, (corroborationCount - 1) * 0.08);
  const viralScore = round4(
    clamp(engagementNorm * 0.7 + recencyDecay * 0.3 + corroborationBonus, 0, 1)
  );

  // 2. geoOpportunityScore (0..1, weight 0.30)
  const combinedText = `${title} ${description}`.toLowerCase();
  const intentHits = new Set();
  const intentMatches = combinedText.match(GEO_INTENT_RE) || [];
  for (const hit of intentMatches) {
    intentHits.add(hit.toLowerCase());
  }
  const intentScore = Math.min(0.45, intentHits.size * 0.15);

  let entityHits = 0;
  for (const entity of HIGH_VALUE_ENTITIES) {
    const escaped = entity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const entityRe = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (entityRe.test(combinedText)) {
      entityHits += 1;
    }
  }
  const entityScore = Math.min(0.4, entityHits * 0.1);
  const specificityScore = title.length >= 25 && title.length <= 115 ? 0.15 : 0;
  const geoOpportunityScore = round4(
    clamp(intentScore + entityScore + specificityScore, 0, 1)
  );

  // 3. nicheScore (0..1, weight 0.25)
  const nicheHaystack = `${title} ${description} ${tags.join(' ')}`.toLowerCase();
  const topicWords = [...topics, ...contentPillars]
    .flatMap((phrase) => String(phrase || '').toLowerCase().split(/[^a-z0-9.+]+/))
    .filter((w) => w.length >= 2);
  const nicheKeywords = new Set([...topicWords, ...CORE_ENGINEERING_STACK]);

  let nicheHits = 0;
  for (const kw of nicheKeywords) {
    if (nicheHaystack.includes(kw)) {
      nicheHits += 1;
    }
  }
  const nicheScore = round4(clamp(0.25 + nicheHits * 0.15, 0, 1));

  // 4. Final composite score
  const compositeScore = round4(
    0.45 * viralScore + 0.3 * geoOpportunityScore + 0.25 * nicheScore
  );

  return {
    ...candidate,
    relevanceScore: compositeScore,
    scoreBreakdown: {
      compositeScore,
      viralScore,
      geoOpportunityScore,
      nicheScore,
      sourceType,
      metrics: m,
      corroboratedSources,
    },
  };
}

/**
 * Discover, deduplicate, and score trending topics across public unauthenticated sources.
 * One failing source never crashes discovery; failures are captured in `sourceErrors`.
 */
export async function discoverTrendingTopics(
  {
    topics = [],
    contentPillars = [],
    extraFeeds = [],
    limitPerSource = 5,
    maxHnCandidates = 20,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    now = new Date(),
    signal,
  } = {},
  deps = {}
) {
  const fetchImpl = deps.fetchImpl || fetch;

  const sourceTasks = [
    {
      name: 'Hacker News',
      run: () =>
        fetchHackerNewsTrends(
          { maxCandidates: maxHnCandidates, timeoutMs, retryDelayMs, signal },
          { fetchImpl }
        ),
    },
    {
      name: 'Dev.to',
      run: () =>
        fetchDevToTrends({ topics, timeoutMs, retryDelayMs, signal }, { fetchImpl }),
    },
    {
      name: 'GitHub Trending',
      run: () =>
        fetchGitHubTrends({ topics, timeoutMs, retryDelayMs, now, signal }, { fetchImpl }),
    },
    {
      name: 'Google News',
      run: () =>
        fetchGoogleNewsTrends({ topics, timeoutMs, retryDelayMs, signal }, { fetchImpl }),
    },
  ];

  for (const feed of extraFeeds) {
    sourceTasks.push({
      name: feed.name,
      run: async () => {
        const res = await fetchWithRetry(
          feed.url,
          {
            headers: {
              Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
            },
          },
          { fetchImpl, timeoutMs, retryDelayMs, signal }
        );
        const xmlText = await res.text();
        return parseFeedXml(xmlText, { ...feed, sourceType: feed.sourceType || 'rss' }).map(
          (item) => ({
            ...item,
            sourceType: feed.sourceType || item.sourceType || 'rss',
            canonicalUrl: canonicalizeUrl(item.sourceUrl),
            metrics: {},
            tags: [],
          })
        );
      },
    });
  }

  const settled = await Promise.allSettled(sourceTasks.map((task) => task.run()));

  const rawCandidates = [];
  const sourceErrors = [];

  for (let i = 0; i < settled.length; i += 1) {
    const task = sourceTasks[i];
    const outcome = settled[i];
    if (outcome.status === 'fulfilled') {
      const items = Array.isArray(outcome.value) ? outcome.value : [];
      if (items.length === 0) {
        const msg = 'Source returned 0 candidates';
        sourceErrors.push({ source: task.name, error: msg });
        logger.warn('Trending source returned empty results', { source: task.name });
      } else {
        rawCandidates.push(...items);
      }
    } else {
      const msg = outcome.reason?.message || 'Unknown source fetch error';
      sourceErrors.push({ source: task.name, error: msg });
      logger.warn('Trending source fetch failed', { source: task.name, error: msg });
    }
  }

  const deduplicated = deduplicateTrendingCandidates(rawCandidates);
  const scored = deduplicated
    .map((candidate) => scoreTrendingCandidate(candidate, { topics, contentPillars, now }))
    .sort((a, b) => b.scoreBreakdown.compositeScore - a.scoreBreakdown.compositeScore);

  const perSourceCounts = new Map();
  const trends = [];
  const cap = Number(limitPerSource) > 0 ? Number(limitPerSource) : 5;

  for (const item of scored) {
    const bucketKey = item.sourceType === 'rss' ? item.source : item.sourceType;
    const count = perSourceCounts.get(bucketKey) || 0;
    if (count < cap) {
      perSourceCounts.set(bucketKey, count + 1);
      trends.push(item);
    }
  }

  return {
    trends,
    sourceErrors,
    discoveredAt: now.toISOString(),
  };
}
