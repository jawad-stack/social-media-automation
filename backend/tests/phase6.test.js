import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.PORT = '5001';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-over-32-characters-long';
process.env.TOKEN_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WORKER_SECRET = 'test-worker-secret-that-is-over-32-characters-long';
process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';

const { resetEnvCache } = await import('../src/config/env.js');
resetEnvCache();

const {
  listManualPublishingQueue,
  markContentManuallyPublished,
} = await import('../src/modules/content/content.service.js');
const { suggestCommentReply } = await import('../src/modules/engagement/engagement.service.js');
const { getAnalyticsOverview } = await import('../src/modules/analytics/analytics.service.js');
const { createApp } = await import('../src/app.js');

test('listManualPublishingQueue returns copyReadyText without private aiReasoning', async () => {
  const mockPrisma = {
    content: {
      findMany: async () => [
        {
          id: 'cnt-m1',
          title: 'Hawkative School Automation',
          body: 'Digital attendance reduces manual register errors for growing schools.',
          hashtags: ['#HawkativeSolutions', '#EdTech'],
          aiReasoning: 'PRIVATE_REASONING',
          status: 'PENDING_MANUAL',
        },
      ],
    },
  };

  const queue = await listManualPublishingQueue('u-1', mockPrisma);
  assert.equal(queue.length, 1);
  assert.equal('aiReasoning' in queue[0], false);
  assert.match(queue[0].copyReadyText, /#HawkativeSolutions #EdTech$/);
});

test('markContentManuallyPublished completes manual jobs and prevents double marking', async () => {
  let jobUpdated = null;
  const mockPrisma = {
    $transaction: async (fn) => fn(mockPrisma),
    content: {
      findFirst: async () => ({
        id: 'cnt-m1',
        brandId: 'b-org',
        status: 'PENDING_MANUAL',
      }),
      update: async ({ data }) => ({
        id: 'cnt-m1',
        brandId: 'b-org',
        ...data,
      }),
    },
    publishingJob: {
      updateMany: async ({ data }) => {
        jobUpdated = data;
        return { count: 1 };
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const published = await markContentManuallyPublished(
    'u-1',
    'cnt-m1',
    { externalPostUrl: 'https://www.linkedin.com/feed/update/urn:li:activity:123/' },
    mockPrisma
  );

  assert.equal(published.status, 'PUBLISHED');
  assert.equal(
    published.externalPostUrl,
    'https://www.linkedin.com/feed/update/urn:li:activity:123/'
  );
  assert.equal(jobUpdated.status, 'COMPLETED');

  // Double-mark must be rejected
  mockPrisma.content.findFirst = async () => ({ id: 'cnt-m1', status: 'PUBLISHED' });
  await assert.rejects(
    () => markContentManuallyPublished('u-1', 'cnt-m1', {}, mockPrisma),
    /already marked as published/
  );
});

test('suggestCommentReply generates brand-aligned reply options without auto-posting', async () => {
  let savedEngagement = null;
  const mockPrisma = {
    brand: {
      findFirst: async () => ({
        id: 'b-org',
        name: 'Hawkative Solutions',
        brandType: 'COMPANY',
        description: 'Technology solutions provider',
        targetAudience: 'Schools and SMBs',
        toneOfVoice: 'Professional and helpful',
        languagePreferences: 'English',
        defaultAccountId: 'acc-org',
      }),
    },
    commentEngagement: {
      create: async ({ data }) => {
        savedEngagement = { id: 'eng-1', ...data };
        return savedEngagement;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const mockAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          contextSummary: 'School principal asking about attendance system integration.',
          replies: [
            'Thank you for reaching out! We would be happy to share how attendance workflows integrate with daily reporting.',
            'Great question—automated attendance tracking can fit into existing school schedules smoothly.',
          ],
        }),
      }),
    },
  };

  const result = await suggestCommentReply(
    'u-1',
    {
      brandId: 'b-org',
      authorName: 'Tariq Mahmood',
      commentText: 'Does this support multi-campus school attendance?',
    },
    { prisma: mockPrisma, aiClient: mockAiClient }
  );

  assert.equal(result.replyOptions.length, 2);
  assert.equal(savedEngagement.status, 'PENDING_REVIEW');
  assert.match(savedEngagement.suggestedReply, /Thank you for reaching out/);
});

test('suggestCommentReply passes selected content post body or customPostContext to Gemini prompt', async () => {
  const capturedPrompts = [];
  const mockPrisma = {
    content: {
      findFirst: async () => ({
        id: 'c-42',
        brandId: 'b-personal',
        socialAccountId: 'acc-p',
        title: 'Idempotent PostgreSQL Queues',
        hook: 'Most background schedulers silently double-post.',
        body: 'Adding lockedAt and idempotencyKey stops duplicate runs across restarts.',
        brand: {
          id: 'b-personal',
          name: 'Personal LinkedIn',
          brandType: 'PERSONAL',
          description: 'Senior Software Engineer',
          targetAudience: 'Engineers',
          toneOfVoice: 'Direct and practical',
          languagePreferences: 'English',
          defaultAccountId: 'acc-p',
        },
      }),
    },
    brand: {
      findFirst: async () => ({
        id: 'b-personal',
        name: 'Personal LinkedIn',
        brandType: 'PERSONAL',
        description: 'Senior Software Engineer',
        targetAudience: 'Engineers',
        toneOfVoice: 'Direct and practical',
        languagePreferences: 'English',
        defaultAccountId: 'acc-p',
      }),
    },
    commentEngagement: {
      create: async ({ data }) => ({ id: 'eng-2', ...data }),
    },
    activityLog: { create: async () => ({}) },
  };

  const mockAiClient = {
    models: {
      generateContent: async (req) => {
        capturedPrompts.push(req.contents);
        return {
          text: JSON.stringify({
            contextSummary: 'Peer asking about row locking mechanics.',
            replies: [
              'Appreciate the comment! Using lockedAt inside a conditional update avoids two workers picking the same row.',
              'Great point—let me know if you want to compare Postgres row locking vs Redis.',
            ],
          }),
        };
      },
    },
  };

  await suggestCommentReply(
    'u-1',
    {
      contentId: 'c-42',
      authorName: 'Ali',
      commentText: 'How do you clear stale locks if a worker crashes?',
    },
    { prisma: mockPrisma, aiClient: mockAiClient }
  );
  assert.match(capturedPrompts[0], /Idempotent PostgreSQL Queues/);
  assert.match(capturedPrompts[0], /Adding lockedAt and idempotencyKey/);

  await suggestCommentReply(
    'u-1',
    {
      brandId: 'b-personal',
      customPostContext: 'Manual post about Next.js App Router caching headers.',
      commentText: 'Which Cache-Control header worked best for ISR?',
    },
    { prisma: mockPrisma, aiClient: mockAiClient }
  );
  assert.match(capturedPrompts[1], /Next\.js App Router caching headers/);
});

test('suggestCommentReply retains original post context and prior turns on follow-up comments', async () => {
  const capturedPrompts = [];
  let updatedParent = null;
  let createdFollowUp = null;

  const parentTurn = {
    id: 'eng-root',
    contentId: null,
    socialAccountId: 'acc-p',
    parentId: null,
    threadId: 'eng-root',
    authorName: 'Sarah Khan',
    commentText: 'How do you handle OAuth expiry in your scheduler?',
    customPostContext: 'Original external LinkedIn post explaining AES-encrypted OAuth queues.',
    suggestedReply: 'Option 1: We track tokenExpiresAt and alert 7 days before expiry.',
    chosenReply: null,
    status: 'PENDING_REVIEW',
    content: null,
    socialAccount: { id: 'acc-p', accountName: 'Personal' },
  };

  const mockPrisma = {
    brand: {
      findFirst: async () => ({
        id: 'b-personal',
        name: 'Personal LinkedIn',
        brandType: 'PERSONAL',
        description: 'Senior Software Engineer',
        targetAudience: 'Engineers',
        toneOfVoice: 'Direct and practical',
        languagePreferences: 'English',
        defaultAccountId: 'acc-p',
      }),
    },
    commentEngagement: {
      findFirst: async () => parentTurn,
      findMany: async () => [parentTurn],
      update: async ({ where, data }) => {
        if (where.id === 'eng-root') {
          updatedParent = { ...parentTurn, ...data };
          return updatedParent;
        }
        return { ...createdFollowUp, ...data };
      },
      create: async ({ data }) => {
        createdFollowUp = { id: 'eng-turn-2', ...data };
        return createdFollowUp;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const mockAiClient = {
    models: {
      generateContent: async (req) => {
        capturedPrompts.push(req.contents);
        return {
          text: JSON.stringify({
            contextSummary: 'Follow-up asking about refresh token support.',
            replies: [
              'LinkedIn refresh tokens are restricted to approved partners, so we surface an early reconnect prompt in the dashboard.',
              'Good follow-up—for standard scopes we rely on proactive re-auth reminders rather than silent refresh.',
            ],
          }),
        };
      },
    },
  };

  const res = await suggestCommentReply(
    'u-1',
    {
      parentEngagementId: 'eng-root',
      previousSentReply: 'We store tokenExpiresAt and notify operators 7 days ahead.',
      commentText: 'Got it, do you auto-refresh tokens silently too?',
    },
    { prisma: mockPrisma, aiClient: mockAiClient }
  );

  assert.equal(res.threadHistoryLength, 1);
  assert.equal(updatedParent.chosenReply, 'We store tokenExpiresAt and notify operators 7 days ahead.');
  assert.equal(createdFollowUp.threadId, 'eng-root');
  assert.equal(createdFollowUp.parentId, 'eng-root');
  assert.match(capturedPrompts[0], /AES-encrypted OAuth queues/);
  assert.match(capturedPrompts[0], /How do you handle OAuth expiry in your scheduler\?/);
  assert.match(capturedPrompts[0], /We store tokenExpiresAt and notify operators 7 days ahead\./);
  assert.match(capturedPrompts[0], /Got it, do you auto-refresh tokens silently too\?/);
});

test('suggestCommentReply drafts outbound comments on another person post and retains thread on reply', async () => {
  const capturedPrompts = [];
  const savedTurns = [];

  const mockPrisma = {
    brand: {
      findFirst: async () => ({
        id: 'b-personal',
        name: 'Personal LinkedIn',
        brandType: 'PERSONAL',
        description: 'Senior Software Engineer',
        targetAudience: 'Engineers',
        toneOfVoice: 'Direct, authentic, zero hype',
        languagePreferences: 'English',
        defaultAccountId: 'acc-p',
      }),
    },
    commentEngagement: {
      create: async ({ data }) => {
        const created = { id: `eng-${savedTurns.length + 1}`, ...data };
        savedTurns.push(created);
        return created;
      },
      update: async ({ where, data }) => {
        const target = savedTurns.find((t) => t.id === where.id);
        if (target) Object.assign(target, data);
        return target;
      },
      findFirst: async ({ where }) => savedTurns.find((t) => t.id === where.id) || null,
      findMany: async () => [...savedTurns],
    },
    activityLog: { create: async () => ({}) },
  };

  const mockAiClient = {
    models: {
      generateContent: async (req) => {
        capturedPrompts.push(req.contents);
        return {
          text: JSON.stringify({
            contextSummary: 'Author discussing Next.js App Router caching pitfalls.',
            replies: [
              'Splitting public marketing SSR routes from authenticated /app paths fixed our slowest cold route bottleneck too.',
              'Good breakdown on revalidate timing—how are you handling stale-while-revalidate for dynamic blog posts?',
            ],
          }),
        };
      },
    },
  };

  const outbound = await suggestCommentReply(
    'u-1',
    {
      brandId: 'b-personal',
      engagementType: 'OUTBOUND_COMMENT',
      commentGoal: 'EXPERIENCE',
      authorName: 'Bilal Ahmed',
      externalPostUrl: 'https://www.linkedin.com/posts/bilal-nextjs-caching',
      customPostContext:
        'Next.js App Router becomes much faster once you stop blocking public pages behind client auth API calls.',
    },
    { prisma: mockPrisma, aiClient: mockAiClient }
  );

  assert.equal(outbound.engagement.engagementType, 'OUTBOUND_COMMENT');
  assert.equal(outbound.engagement.externalPostUrl, 'https://www.linkedin.com/posts/bilal-nextjs-caching');
  assert.match(capturedPrompts[0], /another person's LinkedIn post/);
  assert.match(capturedPrompts[0], /Next\.js App Router becomes much faster/);

  // Simulate post author replying back to our outbound comment
  const followUp = await suggestCommentReply(
    'u-1',
    {
      parentEngagementId: outbound.engagement.id,
      previousSentReply:
        'Splitting public marketing SSR routes from authenticated /app paths fixed our slowest cold route bottleneck too.',
      commentText: 'Agreed! Did you move auth checks to Next middleware as well?',
    },
    { prisma: mockPrisma, aiClient: mockAiClient }
  );

  assert.equal(followUp.engagement.engagementType, 'OUTBOUND_COMMENT');
  assert.equal(followUp.threadHistoryLength, 1);
  assert.match(capturedPrompts[1], /Our initial comment on Bilal Ahmed's post/);
  assert.match(capturedPrompts[1], /Did you move auth checks to Next middleware as well\?/);
});

test('getAnalyticsOverview never fabricates metrics and reports missing analytics API scopes', async () => {
  const mockPrisma = {
    socialAccount: {
      findMany: async () => [
        {
          id: 'acc-1',
          accountName: 'Personal',
          accountType: 'PERSONAL',
          connectionStatus: 'CONNECTED',
          publishingEnabled: true,
          permissions: ['openid', 'profile', 'w_member_social'],
        },
      ],
    },
    content: {
      groupBy: async () => [
        { status: 'PUBLISHED', _count: { _all: 4 } },
        { status: 'PENDING_MANUAL', _count: { _all: 2 } },
      ],
    },
    analyticsSnapshot: {
      aggregate: async () => ({
        _sum: { impressions: null, reactions: null, comments: null, shares: null, clicks: null },
        _count: { _all: 0 },
      }),
      findMany: async () => [],
    },
  };

  const overview = await getAnalyticsOverview('u-1', {}, mockPrisma);
  assert.equal(overview.apiSyncAvailable, false);
  assert.equal(overview.contentStats.published, 4);
  assert.equal(overview.contentStats.pendingManual, 2);
  assert.equal(overview.metrics.impressions, 0);
  assert.equal(overview.metrics.snapshotCount, 0);
});

test('Phase 6 routes enforce authentication', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const endpoints = [
    ['get', '/api/content/manual-queue'],
    ['get', '/api/engagement'],
    ['get', '/api/analytics'],
    ['get', '/api/notifications'],
    ['get', '/api/logs'],
    ['get', '/api/overview'],
  ];

  for (const [method, path] of endpoints) {
    const res = await request(app)[method](path);
    assert.equal(res.statusCode, 401, `${method.toUpperCase()} ${path} should require auth`);
  }
});
