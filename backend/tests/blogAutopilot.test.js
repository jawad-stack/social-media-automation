import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.PORT = '5001';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-over-32-characters-long';
process.env.TOKEN_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WORKER_SECRET = 'test-worker-secret-that-is-over-32-characters-long';
process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';
process.env.GEMINI_API_KEY = 'test-gemini-key-value';
process.env.PORTFOLIO_GITHUB_TOKEN = '';

const { resetEnvCache } = await import('../src/config/env.js');
resetEnvCache();

const { publishPostToPortfolioRepo, verifyGithubRepoAccess } = await import(
  '../src/modules/blog-autopilot/githubPublisher.js'
);
const {
  generatePortfolioBlogPost,
  runDuePortfolioBlogPublishingJob,
  runWeeklyPortfolioBlogGenerationJob,
  sanitizeSiteConfig,
  updatePersonalSiteConfig,
} = await import('../src/modules/blog-autopilot/blogAutopilot.service.js');
const {
  normalizeBodyMarkdown,
  runBlogSeoAudit,
} = await import('../src/modules/blog-autopilot/blogAutopilot.prompt.js');
const { createApp } = await import('../src/app.js');

function createMockPrisma() {
  const state = {
    configs: [
      {
        id: 'cfg-1',
        userId: 'user-1',
        siteName: 'Jawad Iqbal Blog',
        siteUrl: 'https://jawad-iqbal.vercel.app',
        githubOwner: 'jawad-stack',
        githubRepo: 'Portfolio-Website',
        githubBranch: 'master',
        postsFilePath: 'src/data/blog/posts.json',
        githubTokenEncrypted: null,
        toneOfVoice: 'Authentic senior engineer voice.',
        topics: ['Next.js Performance', 'Node.js Job Queues'],
        postsPerWeek: 2,
        postingDays: [2, 6],
        postingTime: '10:00',
        timezone: 'Asia/Karachi',
        autoPublish: true,
        isEnabled: true,
        lastGeneratedAt: null,
        lastPublishedAt: null,
      },
    ],
    posts: [],
    authors: [{ id: 1, name: 'Jawad Iqbal', slug: 'jawad-iqbal' }],
    notifications: [],
    logs: [],
    nextPostId: 1,
  };

  return {
    state,
    personalSiteConfig: {
      findUnique: async ({ where }) =>
        state.configs.find((c) => c.userId === where.userId) || null,
      findMany: async ({ where } = {}) =>
        state.configs.filter((c) => (where?.isEnabled !== undefined ? c.isEnabled === where.isEnabled : true)),
      create: async ({ data }) => {
        const created = { id: `cfg-${state.configs.length + 1}`, ...data };
        state.configs.push(created);
        return created;
      },
      update: async ({ where, data }) => {
        const idx = state.configs.findIndex((c) => c.id === where.id);
        state.configs[idx] = { ...state.configs[idx], ...data };
        return state.configs[idx];
      },
    },
    blogPost: {
      findMany: async ({ where } = {}) =>
        state.posts.filter((p) => {
          if (where?.destination && p.destination !== where.destination) return false;
          if (where?.status && p.status !== where.status) return false;
          if (where?.attempts?.lt !== undefined && !(p.attempts < where.attempts.lt)) return false;
          return true;
        }),
      findUnique: async ({ where }) =>
        state.posts.find((p) => p.slug === where.slug) || null,
      findFirst: async ({ where }) =>
        state.posts.find(
          (p) =>
            (where.id === undefined || p.id === where.id) &&
            (where.destination === undefined || p.destination === where.destination)
        ) || null,
      create: async ({ data }) => {
        const created = {
          id: state.nextPostId++,
          attempts: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        state.posts.push(created);
        return created;
      },
      update: async ({ where, data }) => {
        const idx = state.posts.findIndex((p) => p.id === where.id);
        state.posts[idx] = { ...state.posts[idx], ...data, updatedAt: new Date() };
        return state.posts[idx];
      },
    },
    author: {
      findFirst: async () => state.authors[0] || null,
    },
    notification: {
      create: async ({ data }) => {
        state.notifications.push(data);
        return data;
      },
    },
    activityLog: {
      create: async ({ data }) => {
        state.logs.push(data);
        return data;
      },
    },
  };
}

test('publishPostToPortfolioRepo upserts idempotently and retries once on 409 conflict', async () => {
  const existingPosts = [
    {
      slug: 'existing-post',
      title: 'Existing Post',
      publishedAt: '2026-12-20T10:00:00.000Z',
    },
  ];
  const encodedExisting = Buffer.from(JSON.stringify(existingPosts), 'utf8').toString('base64');

  let putAttempts = 0;
  let lastCommittedJson = null;

  const mockFetch = async (_url, options = {}) => {
    if (!options.method || options.method === 'GET') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ sha: 'sha-1', content: encodedExisting }),
      };
    }

    putAttempts += 1;
    const body = JSON.parse(options.body);
    lastCommittedJson = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));

    if (putAttempts === 1) {
      return { ok: false, status: 409, json: async () => ({ message: 'SHA mismatch' }) };
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({
        commit: { sha: 'commit-abc', html_url: 'https://github.com/commit/abc' },
      }),
    };
  };

  const result = await publishPostToPortfolioRepo(
    {
      owner: 'jawad-stack',
      repo: 'Portfolio-Website',
      branch: 'master',
      postsFilePath: 'src/data/blog/posts.json',
      token: 'ghp_test_token',
      postEntry: {
        slug: 'existing-post',
        title: 'Updated Existing Post',
        publishedAt: '2026-12-30T10:00:00.000Z',
      },
    },
    mockFetch
  );

  assert.equal(putAttempts, 2);
  assert.equal(result.commitSha, 'commit-abc');
  assert.equal(lastCommittedJson.length, 1);
  assert.equal(lastCommittedJson[0].title, 'Updated Existing Post');
});

test('verifyGithubRepoAccess checks repo permissions and branch existence', async () => {
  const mockFetch = async (url) => {
    if (url.endsWith('/repos/jawad-stack/Portfolio-Website')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          full_name: 'jawad-stack/Portfolio-Website',
          default_branch: 'main',
          permissions: { push: true },
          private: false,
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({ name: 'master' }) };
  };

  const info = await verifyGithubRepoAccess(
    { owner: 'jawad-stack', repo: 'Portfolio-Website', branch: 'master', token: 'ghp_test' },
    mockFetch
  );

  assert.equal(info.fullName, 'jawad-stack/Portfolio-Website');
  assert.equal(info.canPush, true);
});

test('updatePersonalSiteConfig encrypts GitHub token and never exposes plaintext', async () => {
  const mockPrisma = createMockPrisma();
  const updated = await updatePersonalSiteConfig(
    'user-1',
    { githubToken: 'github_pat_secret_12345', postsPerWeek: 3 },
    mockPrisma
  );

  assert.equal(updated.hasGithubToken, true);
  assert.equal(updated.tokenSource, 'database');
  assert.equal(updated.postsPerWeek, 3);
  assert.equal(updated.githubToken, undefined);
  assert.equal(updated.githubTokenEncrypted, undefined);
  assert.ok(mockPrisma.state.configs[0].githubTokenEncrypted.startsWith('v1:'));

  const sanitized = sanitizeSiteConfig(mockPrisma.state.configs[0]);
  assert.equal(sanitized.hasGithubToken, true);
});

test('generatePortfolioBlogPost + runDuePortfolioBlogPublishingJob completes full autopilot flow', async () => {
  const mockPrisma = createMockPrisma();
  await updatePersonalSiteConfig(
    'user-1',
    { githubToken: 'github_pat_valid_token', autoPublish: true },
    mockPrisma
  );

  const longMarkdown =
    'Production Node.js job queues need idempotent locking before touching third-party APIs. Skipping locks causes duplicate writes when concurrent cron triggers overlap.\n\n' +
    '## Why Do In-Memory Timers Fail on Free Hosts?\n\nFree-tier Node services sleep on idle and restart across deploys, dropping all timers. '.repeat(
      14
    );

  const fakeAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          slug: 'idempotent-nodejs-job-queues',
          title: 'Designing Idempotent Node.js Job Queues on Free Hosting',
          description:
            'Learn how to build database-backed idempotent job queues in Node.js and PostgreSQL for serverless and free-tier hosts.',
          category: 'Backend Architecture',
          tags: ['Node.js', 'PostgreSQL', 'Architecture'],
          primaryKeyword: 'idempotent nodejs job queues',
          readingTimeMinutes: 6,
          bodyMd: longMarkdown,
          faq: [
            {
              q: 'How do idempotency keys prevent double publishing?',
              a: 'Each scheduled slot checks completion status before calling external APIs.',
            },
          ],
        }),
      }),
    },
  };

  const pastDue = new Date('2026-12-30T08:00:00.000Z');
  const created = await generatePortfolioBlogPost(
    'user-1',
    { topic: 'Idempotent Node.js Job Queues', scheduledAt: pastDue.toISOString() },
    { prisma: mockPrisma, aiClient: fakeAiClient }
  );

  assert.equal(created.status, 'scheduled');
  assert.equal(created.destination, 'PORTFOLIO');
  assert.equal(created.slug, 'idempotent-nodejs-job-queues');

  const mockFetch = async (_url, options = {}) => {
    if (!options.method || options.method === 'GET') {
      return { ok: false, status: 404, json: async () => ({ message: 'Not Found' }) };
    }
    return {
      ok: true,
      status: 201,
      json: async () => ({ commit: { sha: 'sha-live-123' } }),
    };
  };

  const summary = await runDuePortfolioBlogPublishingJob({
    prisma: mockPrisma,
    now: new Date('2026-12-30T09:00:00.000Z'),
    fetchImpl: mockFetch,
  });

  assert.equal(summary.processedCount, 1);
  assert.equal(summary.outcomes[0].outcome, 'PUBLISHED');
  assert.equal(mockPrisma.state.posts[0].status, 'published');
  assert.equal(mockPrisma.state.posts[0].externalCommitSha, 'sha-live-123');
  assert.equal(
    mockPrisma.state.posts[0].externalUrl,
    'https://jawad-iqbal.vercel.app/blog/idempotent-nodejs-job-queues'
  );
  assert.equal(mockPrisma.state.notifications.length, 1);
});

function buildValidGeneratedPayload(overrides = {}) {
  const defaultBody =
    'Idempotent Node.js job queues prevent duplicate writes by locking database rows atomically before calling third-party APIs. Using unique idempotency keys stops concurrent cron workers from double-publishing.\n\n' +
    '## Why Do In-Memory Timers Fail on Free Hosts?\n\n' +
    'In-memory timers drop scheduled work whenever a container sleeps or redeploys. Persisting scheduled jobs in PostgreSQL guarantees durability across restarts.\n\n' +
    '| Approach / Pattern | Best When | Production Trade-Off |\n' +
    '| --- | --- | --- |\n' +
    '| DB Row Locking | Moderate throughput cron jobs | Requires indexed status column |\n' +
    '| Redis Queue | High-frequency event streams | Adds extra memory infrastructure |\n\n' +
    '## How Should You Structure Retry Backoff in PostgreSQL?\n\n' +
    'Use exponential backoff paired with a maximum attempt cap so transient 5xx outages recover automatically without infinite retry loops.\n\n' +
    '```ts\n' +
    'export async function claimJob(id: string) {\n' +
    '  return { id, status: "locked" };\n' +
    '}\n' +
    '```\n\n' +
    'Explore [Jawad Iqbal Engineering Projects](/#projects) and [more engineering articles](/blog). ' +
    'Consistent transaction boundaries keep distributed services predictable under load. '.repeat(8);

  return {
    slug: 'idempotent-postgres-job-queues',
    title: 'Idempotent PostgreSQL Job Queues in Node.js',
    description:
      'Learn how to build idempotent PostgreSQL job queues in Node.js with atomic row locking, bounded retries, and safe cron scheduling.',
    category: 'Backend Architecture',
    tags: ['Node.js', 'PostgreSQL', 'Architecture'],
    primaryKeyword: 'idempotent postgresql job queues',
    keyTakeaways: [
      'Lock job rows atomically before calling external APIs.',
      'Cap retries with exponential backoff to handle transient 5xx responses.',
      'Separate scheduled state from HTTP request handlers.',
    ],
    readingTimeMinutes: 5,
    bodyMd: defaultBody,
    faq: [
      {
        q: 'Why do in-memory timers fail in production Node.js apps?',
        a: 'Container restarts and idle sleep cycles wipe process memory, dropping any pending timer callbacks.',
      },
      {
        q: 'How do idempotency keys prevent double publishing?',
        a: 'A unique key checked inside a database transaction ensures only the first worker executes the external side effect.',
      },
    ],
    ...overrides,
  };
}

test('generatePortfolioBlogPost with blank/whitespace topic triggers fresh trending research, skips duplicates, and passes source context', async () => {
  const mockPrisma = createMockPrisma();
  // Pre-seed a recent portfolio post matching candidate #1 so it must be excluded
  mockPrisma.state.posts.push({
    id: 99,
    destination: 'PORTFOLIO',
    slug: 'already-covered-trend',
    title: 'Already Covered Trend on Next.js',
    bodyMd: 'Existing article body about already covered trend.',
    primaryKeyword: 'already covered trend',
    sourceUrl: 'https://example.com/already-covered',
  });

  let discoverCalls = 0;
  let capturedPrompt = '';

  const fakeDiscoverTrends = async () => {
    discoverCalls += 1;
    return {
      trends: [
        {
          title: 'Already Covered Trend on Next.js',
          description: 'Should be skipped as duplicate.',
          source: 'Hacker News',
          sourceType: 'hackernews',
          sourceUrl: 'https://example.com/already-covered?utm_source=hn',
          scoreBreakdown: { compositeScore: 0.95 },
        },
        {
          title: 'Zero-Downtime Prisma Schema Migrations at Scale',
          description: 'Expand-and-contract patterns for live PostgreSQL traffic.',
          researchSummary: 'Community breakdown of expand-and-contract PostgreSQL migrations.',
          source: 'Hacker News',
          sourceType: 'hackernews',
          sourceUrl: 'https://news.ycombinator.com/item?id=424242',
          metrics: { points: 310, comments: 78 },
          scoreBreakdown: { compositeScore: 0.88, viralScore: 0.85, geoOpportunityScore: 0.9, nicheScore: 0.89 },
        },
      ],
      sourceErrors: [],
      discoveredAt: '2026-12-31T06:00:00.000Z',
    };
  };

  const fakeAiClient = {
    models: {
      generateContent: async (req) => {
        capturedPrompt = req.contents;
        return {
          text: JSON.stringify(
            buildValidGeneratedPayload({
              slug: 'zero-downtime-prisma-migrations',
              title: 'Zero-Downtime Prisma Migrations in Production',
            })
          ),
        };
      },
    },
  };

  const created = await generatePortfolioBlogPost(
    'user-1',
    { topic: '   ' },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      discoverPortfolioBlogTrends: fakeDiscoverTrends,
    }
  );

  assert.equal(discoverCalls, 1);
  assert.match(capturedPrompt, /Zero-Downtime Prisma Schema Migrations at Scale/);
  assert.match(capturedPrompt, /expand-and-contract PostgreSQL migrations/);
  assert.match(capturedPrompt, /https:\/\/news\.ycombinator\.com\/item\?id=424242/);
  assert.equal(created.sourceUrl, 'https://news.ycombinator.com/item?id=424242');
});

test('runWeeklyPortfolioBlogGenerationJob runs fresh trending research without a PERSONAL Brand and prioritizes fresh trends over ContentIdea rows', async () => {
  const mockPrisma = createMockPrisma();
  mockPrisma.state.configs[0].postsPerWeek = 2;
  // No brand.findFirst (no PERSONAL Brand exists), yet contentIdea exists to confirm ordering if present
  mockPrisma.brand = { findFirst: async () => ({ id: 'brand-personal' }) };
  mockPrisma.contentIdea = {
    findMany: async () => [
      {
        id: 'idea-old-1',
        topic: 'Pre-Saved Legacy Content Idea',
        description: 'Older saved idea',
        source: 'RSS',
        sourceUrl: 'https://example.com/saved-idea',
        relevanceScore: 0.99,
      },
    ],
  };

  const generatedTopics = [];
  const fakeDiscoverTrends = async () => ({
    trends: [
      {
        title: 'Fresh Trending Topic Alpha',
        description: 'High viral momentum topic',
        source: 'Dev.to',
        sourceUrl: 'https://dev.to/fresh-alpha',
        scoreBreakdown: { compositeScore: 0.85 },
      },
    ],
    sourceErrors: [],
    discoveredAt: '2026-12-31T06:00:00.000Z',
  });

  const fakeAiClient = {
    models: {
      generateContent: async (req) => {
        generatedTopics.push(req.contents);
        const idx = generatedTopics.length;
        return {
          text: JSON.stringify(
            buildValidGeneratedPayload({
              slug: `weekly-post-${idx}`,
              title: `Weekly Engineering Guide Number ${idx}`,
            })
          ),
        };
      },
    },
  };

  // First test without PERSONAL Brand
  const noBrandPrisma = {
    ...mockPrisma,
    brand: { findFirst: async () => null },
  };
  const noBrandSummary = await runWeeklyPortfolioBlogGenerationJob({
    prisma: noBrandPrisma,
    now: new Date('2026-12-31T06:00:00.000Z'),
    dryRun: true,
    discoverPortfolioBlogTrends: fakeDiscoverTrends,
    aiClient: fakeAiClient,
  });

  assert.equal(noBrandSummary.dryRun, true);
  assert.equal(noBrandSummary.sites[0].needed, 2);
  assert.match(generatedTopics[0], /Fresh Trending Topic Alpha/);

  // Second test with PERSONAL Brand + ContentIdea: fresh trend ranks #1 ahead of pre-saved ContentIdea
  generatedTopics.length = 0;
  const withBrandSummary = await runWeeklyPortfolioBlogGenerationJob({
    prisma: mockPrisma,
    now: new Date('2026-12-31T06:00:00.000Z'),
    dryRun: true,
    discoverPortfolioBlogTrends: fakeDiscoverTrends,
    aiClient: fakeAiClient,
  });

  assert.equal(withBrandSummary.sites[0].previews.length, 2);
  assert.match(generatedTopics[0], /Target topic \/ focus: Fresh Trending Topic Alpha/);
  assert.match(generatedTopics[1], /Target topic \/ focus: Pre-Saved Legacy Content Idea/);
});

test('dryRun: true in generatePortfolioBlogPost (even with publishNow: true) and runWeeklyPortfolioBlogGenerationJob performs zero writes or external publishes', async () => {
  const mockPrisma = createMockPrisma();
  let createCalled = false;
  let configUpdated = false;
  let activityLogged = false;
  let externalPublishFetchCalled = false;

  mockPrisma.blogPost.create = async () => {
    createCalled = true;
    throw new Error('Must not call prisma.blogPost.create during dryRun');
  };
  mockPrisma.personalSiteConfig.update = async () => {
    configUpdated = true;
    throw new Error('Must not call prisma.personalSiteConfig.update during dryRun');
  };
  mockPrisma.activityLog.create = async () => {
    activityLogged = true;
    throw new Error('Must not call recordActivity during dryRun');
  };

  const fakeFetch = async () => {
    externalPublishFetchCalled = true;
    throw new Error('Must not invoke GitHub/LinkedIn fetchImpl during dryRun');
  };

  const fakeAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify(buildValidGeneratedPayload()),
      }),
    },
  };

  const singleDryRun = await generatePortfolioBlogPost(
    'user-1',
    {
      topic: 'Deterministic AI Workflows',
      publishNow: true,
      dryRun: true,
      idea: {
        title: 'Deterministic AI Workflows',
        source: 'Hacker News',
        sourceUrl: 'https://news.ycombinator.com/item?id=555',
        scoreBreakdown: { compositeScore: 0.91 },
      },
    },
    { prisma: mockPrisma, aiClient: fakeAiClient, fetchImpl: fakeFetch }
  );

  assert.equal(singleDryRun.dryRun, true);
  assert.ok(singleDryRun.item);
  assert.ok(singleDryRun.portfolioEntry);
  assert.ok(singleDryRun.research);
  assert.equal(singleDryRun.seoAudit.passed, true);
  assert.equal(singleDryRun.portfolioEntry.sourceName, 'Hacker News');
  assert.equal(singleDryRun.portfolioEntry.trendingScore, 91);
  assert.equal(singleDryRun.portfolioEntry.keyTakeaways.length, 3);

  const weeklyDryRun = await runWeeklyPortfolioBlogGenerationJob({
    prisma: mockPrisma,
    now: new Date('2026-12-31T06:00:00.000Z'),
    dryRun: true,
    discoverPortfolioBlogTrends: async () => ({
      trends: [
        {
          title: 'Dry Run Trend Topic',
          source: 'Dev.to',
          sourceUrl: 'https://dev.to/dry-run-trend',
          scoreBreakdown: { compositeScore: 0.8 },
        },
      ],
      sourceErrors: [],
      discoveredAt: '2026-12-31T06:00:00.000Z',
    }),
    aiClient: fakeAiClient,
    fetchImpl: fakeFetch,
  });

  assert.equal(weeklyDryRun.dryRun, true);
  assert.equal(weeklyDryRun.sites[0].created, 0);
  assert.equal(weeklyDryRun.sites[0].previews.length, 2);
  assert.equal(createCalled, false);
  assert.equal(configUpdated, false);
  assert.equal(activityLogged, false);
  assert.equal(externalPublishFetchCalled, false);
});

test('normalizeBodyMarkdown strips leading H1 and downgrades mid-body H1s outside fenced code blocks only', () => {
  const raw = [
    '# Leading Article Title',
    '',
    'Opening direct answer paragraph.',
    '',
    '# Mid-Body Accidental H1',
    '',
    '```bash',
    '# Comment inside fenced code block must remain intact',
    'echo "ok"',
    '```',
    '',
    '~~~python',
    '# Python comment inside tilde fence must remain intact',
    'print("ok")',
    '~~~',
    '',
    '## Valid H2 Heading',
  ].join('\n');

  const normalized = normalizeBodyMarkdown(raw);
  assert.ok(!normalized.startsWith('# Leading Article Title'));
  assert.match(normalized, /^Opening direct answer paragraph\./);
  assert.match(normalized, /^## Mid-Body Accidental H1$/m);
  assert.match(normalized, /^# Comment inside fenced code block must remain intact$/m);
  assert.match(normalized, /^# Python comment inside tilde fence must remain intact$/m);
  assert.match(normalized, /^## Valid H2 Heading$/m);
});

test('generatePortfolioBlogPost retries once on banned cliché and logs non-fatal warning if attempt 2 still contains cliché', async () => {
  const mockPrisma = createMockPrisma();

  // Case 1: Attempt 1 has cliché, Attempt 2 cleans it
  let calls1 = 0;
  let retryPrompt = '';
  const retryClient = {
    models: {
      generateContent: async (req) => {
        calls1 += 1;
        if (calls1 === 1) {
          return {
            text: JSON.stringify(
              buildValidGeneratedPayload({
                slug: 'cliche-retry-pass',
                bodyMd:
                  'In today\'s fast-paced world, we delve into Node.js queues. ' +
                  buildValidGeneratedPayload().bodyMd,
              })
            ),
          };
        }
        retryPrompt = req.contents;
        return {
          text: JSON.stringify(buildValidGeneratedPayload({ slug: 'cliche-retry-pass' })),
        };
      },
    },
  };

  const retriedResult = await generatePortfolioBlogPost(
    'user-1',
    { topic: 'Node.js Queues', dryRun: true },
    { prisma: mockPrisma, aiClient: retryClient }
  );
  assert.equal(calls1, 2);
  assert.match(retryPrompt, /Remove banned AI cliches/i);
  assert.equal(retriedResult.seoAudit.checks.noBannedCliches.passed, true);

  // Case 2: Attempt 2 still contains cliché -> non-fatal completion + audit warning
  let calls2 = 0;
  const persistentClicheClient = {
    models: {
      generateContent: async () => {
        calls2 += 1;
        return {
          text: JSON.stringify(
            buildValidGeneratedPayload({
              slug: 'cliche-non-fatal',
              bodyMd:
                'This game-changer pattern helps teams scale. ' +
                buildValidGeneratedPayload().bodyMd,
            })
          ),
        };
      },
    },
  };

  const nonFatalResult = await generatePortfolioBlogPost(
    'user-1',
    { topic: 'Node.js Queues', dryRun: true },
    { prisma: mockPrisma, aiClient: persistentClicheClient }
  );
  assert.equal(calls2, 2);
  assert.equal(nonFatalResult.seoAudit.passed, true);
  assert.equal(nonFatalResult.seoAudit.checks.noBannedCliches.severity, 'warning');
  assert.equal(nonFatalResult.seoAudit.checks.noBannedCliches.passed, false);
});

test('runBlogSeoAudit validates canonical slug, metadata bounds, H1/H2 structure, comparison table, and FAQs', () => {
  const validAudit = runBlogSeoAudit(buildValidGeneratedPayload());
  assert.equal(validAudit.passed, true);
  assert.equal(validAudit.checks.canonicalSlug.passed, true);
  assert.equal(validAudit.checks.noH1InBody.passed, true);
  assert.equal(validAudit.checks.minH2Count.passed, true);
  assert.equal(validAudit.checks.hasComparisonTable.passed, true);
  assert.equal(validAudit.checks.minFaqCount.passed, true);

  const failingAudit = runBlogSeoAudit({
    slug: 'Bad_Slug!',
    title: 'Short',
    description: 'Too short meta description',
    bodyMd: '# Unexpected H1\n\nOnly one paragraph with no H2 or table.',
    faq: [{ q: 'Only one?', a: 'Yes, only one FAQ.' }],
  });
  assert.equal(failingAudit.passed, false);
  assert.equal(failingAudit.checks.canonicalSlug.passed, false);
  assert.equal(failingAudit.checks.titleLength.passed, false);
  assert.equal(failingAudit.checks.descriptionLength.passed, false);
  assert.equal(failingAudit.checks.noH1InBody.passed, false);
  assert.equal(failingAudit.checks.minH2Count.passed, false);
  assert.equal(failingAudit.checks.hasComparisonTable.passed, false);
  assert.equal(failingAudit.checks.minFaqCount.passed, false);
});

test('Blog Autopilot HTTP routes enforce auth, accept blank topic, return un-nested dryRun data, and return discover-trends payload', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });

  // 1. Auth required
  const unauthGen = await request(app).post('/api/blog-autopilot/generate').send({ dryRun: true });
  assert.equal(unauthGen.status, 401);
  const unauthTrends = await request(app).post('/api/blog-autopilot/discover-trends').send({});
  assert.equal(unauthTrends.status, 401);

  const token = jwt.sign(
    { sub: 'user-1', email: 'jawad@example.com', name: 'Jawad Iqbal' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const mockPrisma = createMockPrisma();
  const prevPrisma = globalThis.__prismaClient;
  const prevFetch = globalThis.fetch;
  globalThis.__prismaClient = mockPrisma;

  try {
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify(
                        buildValidGeneratedPayload({
                          slug: 'blank-topic-dry-run-route',
                          title: 'Production Next.js Caching Architecture Guide',
                        })
                      ),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.endsWith('/topstories.json')) {
        return new Response(JSON.stringify([101]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (u.endsWith('/beststories.json')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (u.endsWith('/item/101.json')) {
        return new Response(
          JSON.stringify({
            id: 101,
            type: 'story',
            title: 'Production Next.js Caching Patterns',
            url: 'https://example.com/nextjs-caching-patterns',
            score: 260,
            descendants: 55,
            time: 1798690000,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.includes('dev.to/api/articles')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (u.startsWith('https://github.com/trending')) {
        return new Response('<html></html>', { status: 200 });
      }
      if (u.startsWith('https://api.github.com/search/repositories')) {
        return new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel></channel></rss>',
        { status: 200, headers: { 'content-type': 'application/xml' } }
      );
    };

    // 2. POST /api/blog-autopilot/discover-trends
    const trendsRes = await request(app)
      .post('/api/blog-autopilot/discover-trends')
      .set('Cookie', [`la_session=${token}`])
      .send({ topics: ['Next.js Performance'] });

    assert.equal(trendsRes.status, 200);
    assert.equal(trendsRes.body.success, true);
    assert.ok(Array.isArray(trendsRes.body.data.trends));
    assert.ok(trendsRes.body.data.trends.length >= 1);
    assert.ok(Array.isArray(trendsRes.body.data.sourceErrors));
    assert.ok(trendsRes.body.data.discoveredAt);

    // 3. POST /api/blog-autopilot/generate with blank/whitespace topic + dryRun: true
    for (const blankTopic of ['', '   ']) {
      const genRes = await request(app)
        .post('/api/blog-autopilot/generate')
        .set('Cookie', [`la_session=${token}`])
        .send({ topic: blankTopic, dryRun: true });

      assert.equal(genRes.status, 200);
      assert.equal(genRes.body.success, true);
      // Un-nested dryRun response (not data.item.dryRun)
      assert.equal(genRes.body.data.dryRun, true);
      assert.ok(genRes.body.data.item);
      assert.ok(genRes.body.data.portfolioEntry);
      assert.ok(genRes.body.data.seoAudit);
      assert.equal(genRes.body.data.item.sourceUrl, 'https://example.com/nextjs-caching-patterns');
    }
    assert.equal(mockPrisma.state.posts.length, 0);
  } finally {
    globalThis.__prismaClient = prevPrisma;
    globalThis.fetch = prevFetch;
  }
});
