import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.PORT = '5001';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-over-32-characters-long';
process.env.TOKEN_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WORKER_SECRET = 'test-worker-secret-that-is-over-32-characters-long';
process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';
process.env.GEMINI_API_KEY = '';

const { resetEnvCache } = await import('../src/config/env.js');
resetEnvCache();

const {
  canonicalizeUrl,
  deduplicateTrendingCandidates,
  deriveDevToTags,
  deriveGoogleNewsQueries,
  discoverTrendingTopics,
  fetchDevToTrends,
  fetchGitHubTrends,
  fetchGoogleNewsTrends,
  fetchHackerNewsTrends,
  fetchWithRetry,
  normalizeTitleForDedupe,
  parseGitHubTrendingHtml,
  scoreTrendingCandidate,
} = await import('../src/modules/research/research.trending.js');
const {
  discoverPortfolioBlogTrends,
  discoverTopicsForBrand,
} = await import('../src/modules/research/research.service.js');

const FIXED_NOW = new Date('2026-12-31T06:00:00.000Z');

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

function textResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
    json: async () => JSON.parse(body),
  };
}

function buildGoogleNewsXml(items) {
  const entries = items
    .map(
      (item) => `
      <item>
        <title>${item.title}</title>
        <link>${item.link}</link>
        <pubDate>${item.pubDate || 'Wed, 30 Dec 2026 12:00:00 GMT'}</pubDate>
        <description>${item.description || ''}</description>
      </item>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0">
      <channel>
        <title>Google News</title>
        ${entries}
      </channel>
    </rss>`;
}

const SAMPLE_GITHUB_HTML = `
<html>
  <body>
    <article class="Box-row">
      <h2 class="h3 lh-condensed">
        <a href="/vercel/next.js">vercel / next.js</a>
      </h2>
      <p class="col-9 color-fg-muted my-1 pr-4">The React Framework for Production</p>
      <div class="f6 color-fg-muted mt-2">
        <span itemprop="programmingLanguage">TypeScript</span>
        <a href="/vercel/next.js/stargazers">130,450</a>
        <span class="d-inline-block float-sm-right">412 stars today</span>
      </div>
    </article>
    <article class="Box-row">
      <h2 class="h3 lh-condensed">
        <a href="/langchain-ai/langgraph">langchain-ai / langgraph</a>
      </h2>
      <p class="col-9 color-fg-muted my-1 pr-4">Build resilient language agents as graphs</p>
      <div class="f6 color-fg-muted mt-2">
        <span itemprop="programmingLanguage">Python</span>
        <a href="/langchain-ai/langgraph/stargazers">18,200</a>
        <span class="d-inline-block float-sm-right">290 stars today</span>
      </div>
    </article>
  </body>
</html>`;

test('fetchHackerNewsTrends deduplicates top/best stories, bounds fetches, filters dead/deleted/non-story items, and maps fields', async () => {
  const fetchedItemIds = [];

  const mockFetch = async (url) => {
    if (url.endsWith('/topstories.json')) {
      return jsonResponse([101, 102, 103, 104, 105, 106]);
    }
    if (url.endsWith('/beststories.json')) {
      return jsonResponse([102, 105, 107, 108]);
    }
    const idMatch = url.match(/\/item\/(\d+)\.json$/);
    if (idMatch) {
      const id = Number(idMatch[1]);
      fetchedItemIds.push(id);
      const fixtures = {
        101: {
          id: 101,
          type: 'story',
          title: 'How to Scale Node.js Worker Queues in Production',
          url: 'https://example.com/node-queues',
          score: 320,
          descendants: 94,
          time: 1798690000,
        },
        102: {
          id: 102,
          type: 'story',
          dead: true,
          title: 'Dead story should be skipped',
          url: 'https://example.com/dead',
          score: 999,
        },
        103: {
          id: 103,
          type: 'story',
          deleted: true,
          title: 'Deleted story should be skipped',
          url: 'https://example.com/deleted',
          score: 500,
        },
        104: {
          id: 104,
          type: 'job',
          title: 'Hiring Senior Engineer',
          url: 'https://example.com/job',
          score: 10,
        },
        105: {
          id: 105,
          type: 'story',
          title: 'Ask HN: Best PostgreSQL indexing checklist for multi-tenant SaaS?',
          text: '<p>Looking for practical composite index patterns.</p>',
          score: 185,
          descendants: 62,
          time: 1798685000,
        },
        106: { id: 106, type: 'story', title: 'Sixth item beyond maxCandidates=5', score: 10 },
        107: { id: 107, type: 'story', title: 'Seventh item beyond maxCandidates=5', score: 10 },
      };
      return jsonResponse(fixtures[id] || null);
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const items = await fetchHackerNewsTrends(
    { maxCandidates: 5, retryDelayMs: 1 },
    { fetchImpl: mockFetch }
  );

  // Ordered unique IDs from topstories + beststories capped at 5: [101, 102, 103, 104, 105]
  assert.equal(fetchedItemIds.length, 5);
  assert.deepEqual(new Set(fetchedItemIds), new Set([101, 102, 103, 104, 105]));
  assert.equal(items.length, 2);

  assert.equal(items[0].sourceType, 'hackernews');
  assert.equal(items[0].source, 'Hacker News');
  assert.equal(items[0].metrics.points, 320);
  assert.equal(items[0].metrics.comments, 94);
  assert.equal(items[0].sourceUrl, 'https://example.com/node-queues');
  assert.equal(items[0].publishedAt.getTime(), 1798690000 * 1000);

  // Story without external URL falls back to HN item URL and strips HTML from text
  assert.equal(items[1].sourceUrl, 'https://news.ycombinator.com/item?id=105');
  assert.equal(items[1].description, 'Looking for practical composite index patterns.');
});

test('fetchDevToTrends fetches top=7, rising, and tag-scoped endpoints and deduplicates keeping higher reactions', async () => {
  const requestedUrls = [];
  const tags = deriveDevToTags(['Next.js', 'PostgreSQL & Prisma', 'AI Agents']);
  assert.deepEqual(tags, ['nextjs', 'postgres']);

  const mockFetch = async (url) => {
    requestedUrls.push(url);
    if (url.includes('top=7&per_page=15')) {
      return jsonResponse([
        {
          title: 'Next.js Caching Deep Dive',
          url: 'https://dev.to/author/nextjs-caching?utm_source=dev',
          description: 'Detailed guide to Next.js caching layers.',
          public_reactions_count: 140,
          comments_count: 22,
          published_at: '2026-12-30T10:00:00Z',
          tag_list: ['nextjs', 'performance'],
        },
      ]);
    }
    if (url.includes('state=rising')) {
      return jsonResponse([
        {
          title: 'Next.js Caching Deep Dive',
          url: 'https://dev.to/author/nextjs-caching',
          description: 'Detailed guide to Next.js caching layers.',
          public_reactions_count: 210,
          comments_count: 35,
          published_at: '2026-12-30T10:00:00Z',
          tag_list: ['nextjs', 'react'],
        },
      ]);
    }
    if (url.includes('tag=nextjs')) {
      return jsonResponse([
        {
          title: 'App Router Streaming Patterns',
          url: 'https://dev.to/author/app-router-streaming',
          description: 'Streaming SSR boundaries in Next.js.',
          public_reactions_count: 88,
          comments_count: 12,
          published_at: '2026-12-29T18:00:00Z',
          tag_list: ['nextjs', 'typescript'],
        },
      ]);
    }
    if (url.includes('tag=postgres')) {
      return jsonResponse([]);
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const items = await fetchDevToTrends(
    { topics: ['Next.js', 'PostgreSQL & Prisma'], retryDelayMs: 1 },
    { fetchImpl: mockFetch }
  );

  assert.equal(requestedUrls.length, 4);
  assert.ok(requestedUrls.some((u) => u.includes('top=7&per_page=15')));
  assert.ok(requestedUrls.some((u) => u.includes('state=rising')));
  assert.ok(requestedUrls.some((u) => u.includes('tag=nextjs')));
  assert.ok(requestedUrls.some((u) => u.includes('tag=postgres')));

  assert.equal(items.length, 2);
  const cachingItem = items.find((i) => i.title === 'Next.js Caching Deep Dive');
  assert.equal(cachingItem.sourceType, 'devto');
  assert.equal(cachingItem.metrics.reactions, 210);
  assert.equal(cachingItem.metrics.comments, 35);
  assert.deepEqual(cachingItem.tags, ['nextjs', 'react']);
});

test('parseGitHubTrendingHtml and fetchGitHubTrends parse Box-row HTML, fall back on 0 rows/non-200, and degrade cleanly on 403/429', async () => {
  const parsed = parseGitHubTrendingHtml(SAMPLE_GITHUB_HTML, FIXED_NOW);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].sourceType, 'github');
  assert.equal(parsed[0].sourceUrl, 'https://github.com/vercel/next.js');
  assert.equal(parsed[0].metrics.language, 'TypeScript');
  assert.equal(parsed[0].metrics.totalStars, 130450);
  assert.equal(parsed[0].metrics.starsToday, 412);

  // Fallback when HTML returns 0 rows
  let searchCalled = false;
  const fallbackFetch = async (url) => {
    if (url.startsWith('https://github.com/trending')) {
      return textResponse('<html><body><div>Empty trending</div></body></html>', 200);
    }
    if (url.startsWith('https://api.github.com/search/repositories')) {
      searchCalled = true;
      return jsonResponse({
        items: [
          {
            full_name: 'acme/agent-router',
            description: 'Deterministic LLM workflow router',
            html_url: 'https://github.com/acme/agent-router',
            stargazers_count: 950,
            language: 'TypeScript',
            pushed_at: '2026-12-30T14:00:00Z',
            topics: ['ai', 'typescript'],
          },
        ],
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const fallbackItems = await fetchGitHubTrends(
    { topics: ['AI'], now: FIXED_NOW, retryDelayMs: 1 },
    { fetchImpl: fallbackFetch }
  );
  assert.equal(searchCalled, true);
  assert.equal(fallbackItems.length, 1);
  assert.equal(fallbackItems[0].sourceUrl, 'https://github.com/acme/agent-router');
  assert.equal(fallbackItems[0].metrics.totalStars, 950);

  // Fallback when HTML returns non-200, and Search API returns 403/429 without infinite retries
  let fetchCalls = 0;
  const rateLimitedFetch = async () => {
    fetchCalls += 1;
    return jsonResponse({ message: 'API rate limit exceeded' }, fetchCalls === 1 ? 404 : 429);
  };

  await assert.rejects(
    () => fetchGitHubTrends({ now: FIXED_NOW, retryDelayMs: 1 }, { fetchImpl: rateLimitedFetch }),
    /HTTP (404|429)/
  );
  // 404 HTML + 429 Search API -> neither 4xx status should be retried
  assert.equal(fetchCalls, 2);
});

test('fetchGoogleNewsTrends derives clean per-topic queries and parses RSS with sourceType google_news', async () => {
  const queries = deriveGoogleNewsQueries([
    'Next.js & React Performance!',
    'Node.js Job Queues',
    'AI Agents & LangGraph',
    'Extra Topic Ignored',
  ]);
  assert.equal(queries.length, 3);
  assert.deepEqual(queries, ['Next.js React Performance', 'Node.js Job Queues', 'AI Agents LangGraph']);

  const requestedUrls = [];
  const mockFetch = async (url) => {
    requestedUrls.push(url);
    return textResponse(
      buildGoogleNewsXml([
        {
          title: 'Next.js 16 Architecture Benchmark',
          link: 'https://news.google.com/articles/nextjs-16-benchmark?utm_source=gn',
          description: 'How server actions and caching affect production latency.',
        },
      ])
    );
  };

  const items = await fetchGoogleNewsTrends(
    { topics: ['Next.js Performance', 'Node.js Queues'], retryDelayMs: 1 },
    { fetchImpl: mockFetch }
  );

  assert.equal(requestedUrls.length, 2);
  assert.ok(requestedUrls.every((u) => u.startsWith('https://news.google.com/rss/search?q=')));
  assert.equal(items.length, 2);
  assert.equal(items[0].sourceType, 'google_news');
  assert.equal(items[0].canonicalUrl, 'https://news.google.com/articles/nextjs-16-benchmark');
});

test('fetchWithRetry retries transient 5xx/timeout once and never retries 403/429', async () => {
  let transientCalls = 0;
  const res = await fetchWithRetry(
    'https://example.com/transient',
    {},
    {
      retryDelayMs: 1,
      fetchImpl: async () => {
        transientCalls += 1;
        if (transientCalls === 1) return jsonResponse({ error: 'bad gateway' }, 502);
        return jsonResponse({ ok: true }, 200);
      },
    }
  );
  assert.equal(transientCalls, 2);
  assert.equal(res.status, 200);

  let forbiddenCalls = 0;
  await assert.rejects(
    () =>
      fetchWithRetry(
        'https://example.com/forbidden',
        {},
        {
          retryDelayMs: 1,
          fetchImpl: async () => {
            forbiddenCalls += 1;
            return jsonResponse({ error: 'rate limit' }, 429);
          },
        }
      ),
    /HTTP 429/
  );
  assert.equal(forbiddenCalls, 1);
});

test('discoverTrendingTopics degrades gracefully on partial timeout/failure and when all sources fail', async () => {
  // Partial failure: Hacker News times out, Dev.to returns 500, GitHub + Google News succeed
  const partialFetch = async (url) => {
    if (url.includes('hacker-news.firebaseio.com')) {
      const err = new Error('The operation was aborted due to timeout');
      err.name = 'TimeoutError';
      throw err;
    }
    if (url.includes('dev.to/api/articles')) {
      return jsonResponse({ error: 'Service Unavailable' }, 503);
    }
    if (url.startsWith('https://github.com/trending')) {
      return textResponse(SAMPLE_GITHUB_HTML, 200);
    }
    if (url.startsWith('https://news.google.com/rss/search')) {
      return textResponse(
        buildGoogleNewsXml([
          {
            title: 'Production Node.js Queue Patterns',
            link: 'https://example.com/node-queue-patterns',
            description: 'How to handle idempotency in Node.js.',
          },
        ])
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const partial = await discoverTrendingTopics(
    { topics: ['Node.js', 'Next.js'], retryDelayMs: 1, now: FIXED_NOW },
    { fetchImpl: partialFetch }
  );

  assert.ok(partial.trends.length > 0, 'Expected remaining sources to return trends');
  assert.equal(partial.sourceErrors.length, 2);
  assert.deepEqual(
    partial.sourceErrors.map((e) => e.source).sort(),
    ['Dev.to', 'Hacker News']
  );

  // Total failure: all sources fail, must return empty trends + sourceErrors without throwing
  const allFailFetch = async () => jsonResponse({ message: 'Forbidden' }, 403);
  const allFailed = await discoverTrendingTopics(
    { topics: ['Node.js'], retryDelayMs: 1, now: FIXED_NOW },
    { fetchImpl: allFailFetch }
  );

  assert.deepEqual(allFailed.trends, []);
  assert.equal(allFailed.sourceErrors.length, 4);
});

test('canonicalizeUrl and deduplicateTrendingCandidates strip tracking params and merge cross-source duplicates', () => {
  assert.equal(
    canonicalizeUrl('https://www.Example.com/blog/post/?utm_source=hn&fbclid=123&b=2&a=1#comments'),
    'https://example.com/blog/post?a=1&b=2'
  );
  assert.equal(
    canonicalizeUrl('https://example.com/article///#section'),
    'https://example.com/article'
  );
  assert.equal(
    normalizeTitleForDedupe('Scaling Node.js Queues - DEV Community'),
    'scaling node js queues'
  );

  const deduped = deduplicateTrendingCandidates([
    {
      title: 'Production LangGraph Workflows in TypeScript',
      description: 'Short desc',
      source: 'Google News (AI Agents)',
      sourceType: 'google_news',
      sourceUrl: 'https://example.com/langgraph-ts/?utm_medium=rss',
      metrics: {},
      tags: ['ai'],
    },
    {
      title: 'Production LangGraph Workflows in TypeScript - Hacker News',
      description: 'Detailed production architecture breakdown for LangGraph in TypeScript.',
      source: 'Hacker News',
      sourceType: 'hackernews',
      sourceUrl: 'https://www.example.com/langgraph-ts#top',
      metrics: { points: 420, comments: 85 },
      tags: ['typescript'],
    },
    {
      title: 'Different PostgreSQL Indexing Guide',
      description: 'Composite indexes for SaaS.',
      source: 'Dev.to',
      sourceType: 'devto',
      sourceUrl: 'https://dev.to/author/pg-indexing',
      metrics: { reactions: 90, comments: 10 },
      tags: ['postgres'],
    },
  ]);

  assert.equal(deduped.length, 2);
  const merged = deduped[0];
  assert.equal(merged.corroborationCount, 2);
  assert.deepEqual(merged.corroboratedSources.sort(), [
    'Google News (AI Agents)',
    'Hacker News',
  ]);
  // Prefers higher-engagement candidate (Hacker News) and merges tags
  assert.equal(merged.sourceType, 'hackernews');
  assert.deepEqual(merged.tags.sort(), ['ai', 'typescript']);
});

test('scoreTrendingCandidate computes deterministic weighted scoreBreakdown and ranks high-momentum GEO items higher', () => {
  const highMomentum = scoreTrendingCandidate(
    {
      title: 'How to Scale PostgreSQL and Next.js Queues in Production: Architecture Guide',
      description: 'Benchmark and tradeoffs for idempotent Node.js queues and React SSR.',
      source: 'Hacker News',
      sourceType: 'hackernews',
      sourceUrl: 'https://example.com/high',
      publishedAt: new Date(FIXED_NOW.getTime() - 2 * 3600 * 1000), // 2h ago
      metrics: { points: 450, comments: 120 },
      tags: ['nextjs', 'postgres'],
      corroborationCount: 2,
      corroboratedSources: ['Hacker News', 'Dev.to'],
    },
    { topics: ['Next.js', 'PostgreSQL', 'Node.js'], now: FIXED_NOW }
  );

  const staleLow = scoreTrendingCandidate(
    {
      title: 'Random Weekend Thoughts',
      description: 'Short note with little detail.',
      source: 'Hacker News',
      sourceType: 'hackernews',
      sourceUrl: 'https://example.com/low',
      publishedAt: new Date(FIXED_NOW.getTime() - 10 * 24 * 3600 * 1000), // 10 days ago
      metrics: { points: 3, comments: 0 },
      tags: [],
    },
    { topics: ['Next.js', 'PostgreSQL', 'Node.js'], now: FIXED_NOW }
  );

  const expectedComposite = Number(
    (
      0.45 * highMomentum.scoreBreakdown.viralScore +
      0.3 * highMomentum.scoreBreakdown.geoOpportunityScore +
      0.25 * highMomentum.scoreBreakdown.nicheScore
    ).toFixed(4)
  );
  assert.equal(highMomentum.scoreBreakdown.compositeScore, expectedComposite);
  assert.equal(highMomentum.relevanceScore, expectedComposite);
  assert.ok(highMomentum.scoreBreakdown.compositeScore > staleLow.scoreBreakdown.compositeScore);
  assert.ok(highMomentum.scoreBreakdown.viralScore > staleLow.scoreBreakdown.viralScore);
  assert.ok(
    highMomentum.scoreBreakdown.geoOpportunityScore > staleLow.scoreBreakdown.geoOpportunityScore
  );

  // Reproducibility: identical inputs yield identical breakdown
  const secondRun = scoreTrendingCandidate(
    {
      title: highMomentum.title,
      description: highMomentum.description,
      source: highMomentum.source,
      sourceType: highMomentum.sourceType,
      sourceUrl: highMomentum.sourceUrl,
      publishedAt: highMomentum.publishedAt,
      metrics: highMomentum.metrics,
      tags: highMomentum.tags,
      corroborationCount: 2,
      corroboratedSources: ['Hacker News', 'Dev.to'],
    },
    { topics: ['Next.js', 'PostgreSQL', 'Node.js'], now: FIXED_NOW }
  );
  assert.deepEqual(highMomentum.scoreBreakdown, secondRun.scoreBreakdown);
});

test('discoverTopicsForBrand honors legacy deps.feeds mode, maps feedErrors, persists valid ContentIdea columns, and skips duplicates', async () => {
  const createdPayloads = [];
  const activityLogs = [];

  const mockPrisma = {
    brand: {
      findFirst: async () => ({
        id: 'brand-1',
        userId: 'user-1',
        slug: 'personal-linkedin',
        name: 'Personal LinkedIn',
        topics: ['Node.js', 'Next.js'],
        contentPillars: ['Backend Architecture'],
      }),
    },
    contentIdea: {
      findMany: async () => [
        {
          sourceUrl: 'https://nodejs.org/en/blog/existing-post?utm_source=old',
          topic: 'Already Saved Topic',
        },
      ],
      create: async ({ data }) => {
        createdPayloads.push(data);
        return { id: `idea-${createdPayloads.length}`, ...data };
      },
    },
    activityLog: {
      create: async ({ data }) => {
        activityLogs.push(data);
        return data;
      },
    },
  };

  const requestedUrls = [];
  const legacyFeedFetch = async (url) => {
    requestedUrls.push(url);
    if (url === 'https://feeds.example.com/ok.xml') {
      return textResponse(`<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0">
          <channel>
            <item>
              <title>Already Saved Topic</title>
              <link>https://nodejs.org/en/blog/existing-post</link>
              <pubDate>Wed, 30 Dec 2026 10:00:00 GMT</pubDate>
              <description>Duplicate by canonical URL.</description>
            </item>
            <item>
              <title>How to Build Idempotent Node.js APIs</title>
              <link>https://nodejs.org/en/blog/idempotent-apis</link>
              <pubDate>Wed, 30 Dec 2026 12:00:00 GMT</pubDate>
              <description>Production patterns for Node.js and PostgreSQL.</description>
            </item>
          </channel>
        </rss>`);
    }
    if (url === 'https://feeds.example.com/broken.xml') {
      return textResponse('Internal Server Error', 500);
    }
    throw new Error(`Unexpected live trending call in legacy deps.feeds mode: ${url}`);
  };

  const result = await discoverTopicsForBrand(
    'user-1',
    'brand-1',
    { useAiAnalysis: false },
    {
      prisma: mockPrisma,
      fetchImpl: legacyFeedFetch,
      feeds: [
        { name: 'Working Feed', category: 'Backend', url: 'https://feeds.example.com/ok.xml' },
        { name: 'Broken Feed', category: 'Backend', url: 'https://feeds.example.com/broken.xml' },
      ],
    }
  );

  // Must not call HN/Dev.to/GitHub/Google News in legacy deps.feeds mode
  assert.deepEqual(requestedUrls.sort(), [
    'https://feeds.example.com/broken.xml',
    'https://feeds.example.com/ok.xml',
  ]);
  assert.equal(result.created.length, 1);
  assert.equal(result.skippedDuplicates, 1);
  assert.equal(result.feedErrors.length, 1);
  assert.equal(result.feedErrors[0].feed, 'Broken Feed');
  assert.equal(result.sourceErrors[0].source, 'Broken Feed');

  // Strict Prisma ContentIdea column allowlist check
  const allowedColumns = new Set([
    'brandId',
    'topic',
    'description',
    'source',
    'sourceUrl',
    'publishedAt',
    'category',
    'researchSummary',
    'relevanceScore',
    'isFactBased',
    'status',
  ]);
  for (const key of Object.keys(createdPayloads[0])) {
    assert.ok(allowedColumns.has(key), `Unexpected ContentIdea column: ${key}`);
  }
  assert.ok(typeof createdPayloads[0].relevanceScore === 'number' && createdPayloads[0].relevanceScore > 0);
  assert.equal(activityLogs.length, 1);
});

test('discoverPortfolioBlogTrends loads PersonalSiteConfig.topics and excludes recent PORTFOLIO BlogPost duplicates', async () => {
  const mockPrisma = {
    personalSiteConfig: {
      findUnique: async () => ({
        userId: 'user-1',
        topics: ['Next.js Performance', 'PostgreSQL Indexing'],
      }),
    },
    blogPost: {
      findMany: async () => [
        {
          id: 10,
          title: 'Production Next.js Performance Optimization Guide',
          sourceUrl: 'https://www.example.com/nextjs-perf?utm_source=hn',
        },
        {
          id: 11,
          title: 'Scaling PostgreSQL Connection Pools in Node.js',
          sourceUrl: 'https://example.com/other-url',
        },
      ],
    },
  };

  const requestedUrls = [];
  const mockFetch = async (url) => {
    requestedUrls.push(url);
    if (url.endsWith('/topstories.json')) return jsonResponse([1, 2, 3]);
    if (url.endsWith('/beststories.json')) return jsonResponse([]);
    if (url.endsWith('/item/1.json')) {
      return jsonResponse({
        id: 1,
        type: 'story',
        title: 'Unrelated Title Same Canonical URL',
        url: 'https://example.com/nextjs-perf',
        score: 300,
        descendants: 40,
        time: 1798690000,
      });
    }
    if (url.endsWith('/item/2.json')) {
      return jsonResponse({
        id: 2,
        type: 'story',
        title: 'Scaling PostgreSQL Connection Pools in Node.js',
        url: 'https://example.com/completely-new-url',
        score: 280,
        descendants: 30,
        time: 1798690000,
      });
    }
    if (url.endsWith('/item/3.json')) {
      return jsonResponse({
        id: 3,
        type: 'story',
        title: 'How to Build Zero-Downtime Prisma Migrations',
        url: 'https://example.com/prisma-migrations',
        score: 240,
        descendants: 45,
        time: 1798690000,
      });
    }
    if (url.includes('dev.to/api/articles')) return jsonResponse([]);
    if (url.startsWith('https://github.com/trending')) return textResponse('<html></html>', 200);
    if (url.startsWith('https://api.github.com/search/repositories')) return jsonResponse({ items: [] });
    if (url.startsWith('https://news.google.com/rss/search')) return textResponse(buildGoogleNewsXml([]));
    if (url.startsWith('https://nodejs.org') || url.startsWith('https://vercel.com') || url.startsWith('https://blog.langchain.dev')) {
      return textResponse(buildGoogleNewsXml([]));
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const result = await discoverPortfolioBlogTrends(
    'user-1',
    { limitPerSource: 5 },
    { prisma: mockPrisma, fetchImpl: mockFetch, retryDelayMs: 1, now: FIXED_NOW }
  );

  // Loaded PersonalSiteConfig.topics -> Dev.to tag query or Google News query should reflect Next.js/PostgreSQL
  assert.ok(
    requestedUrls.some((u) => u.includes('tag=nextjs') || u.includes('Next.js%20Performance')),
    'Expected PersonalSiteConfig.topics to drive trend queries'
  );
  // Item 1 excluded by canonical URL, Item 2 excluded by title similarity, Item 3 kept
  assert.equal(result.trends.length, 1);
  assert.equal(result.trends[0].title, 'How to Build Zero-Downtime Prisma Migrations');
  assert.ok(result.discoveredAt);
});
