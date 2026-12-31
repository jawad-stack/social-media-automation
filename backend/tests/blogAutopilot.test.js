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
  sanitizeSiteConfig,
  updatePersonalSiteConfig,
} = await import('../src/modules/blog-autopilot/blogAutopilot.service.js');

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
