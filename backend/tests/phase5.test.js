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

const { resetEnvCache, getEnv } = await import('../src/config/env.js');
resetEnvCache();

const { encryptSecret } = await import('../src/utils/crypto.js');
const { zonedWallClockToUtc, computeNextScheduleSlots } = await import(
  '../src/modules/scheduler/scheduler.timezone.js'
);
const { scheduleContentItem } = await import('../src/modules/scheduler/scheduler.service.js');
const { selectWeeklyFormats, runWeeklyContentGenerationJob } = await import(
  '../src/modules/jobs/jobs.service.js'
);
const {
  computeRetryDelayMs,
  processSinglePublishingJob,
  recoverStalePublishingLocks,
} = await import('../src/modules/publishing/publishing.service.js');
const { createLinkedInClient } = await import('../src/modules/linkedin/linkedin.client.js');
const { createApp } = await import('../src/app.js');

test('zonedWallClockToUtc converts Asia/Karachi (UTC+5) accurately and computes Mon/Wed/Fri slots', () => {
  const utc = zonedWallClockToUtc(
    { year: 2026, month: 12, day: 21, hour: 9, minute: 0 },
    'Asia/Karachi'
  );
  // 09:00 PKT = 04:00 UTC
  assert.equal(utc.toISOString(), '2026-12-21T04:00:00.000Z');

  // Dec 20, 2026 is Sunday -> next Mon/Wed/Fri are Dec 21, Dec 23, Dec 25
  const occupiedDec23 = new Date('2026-12-23T04:00:00.000Z');
  const slots = computeNextScheduleSlots({
    postingDays: [1, 3, 5],
    postingTime: '09:00',
    timezone: 'Asia/Karachi',
    fromDate: new Date('2026-12-20T12:00:00.000Z'),
    count: 3,
    occupiedTimestamps: [occupiedDec23],
  });

  assert.equal(slots.length, 3);
  assert.equal(slots[0].toISOString(), '2026-12-21T04:00:00.000Z');
  assert.equal(slots[1].toISOString(), '2026-12-25T04:00:00.000Z');
  assert.equal(slots[2].toISOString(), '2026-12-28T04:00:00.000Z');
});

test('processSinglePublishingJob enforces atomic lock and skips already-locked jobs', async () => {
  const lockedPrisma = {
    publishingJob: {
      updateMany: async () => ({ count: 0 }),
    },
  };

  const outcome = await processSinglePublishingJob('job-1', { prisma: lockedPrisma });
  assert.equal(outcome.outcome, 'SKIPPED_LOCKED');
});

test('processSinglePublishingJob enforces idempotency when content already has externalPostId', async () => {
  let jobUpdated = null;
  let linkedInCalled = false;

  const mockPrisma = {
    publishingJob: {
      updateMany: async () => ({ count: 1 }),
      findUnique: async () => ({
        id: 'job-1',
        contentId: 'cnt-1',
        attempts: 0,
        maxAttempts: 3,
        content: {
          id: 'cnt-1',
          status: 'PUBLISHED',
          externalPostId: 'urn:li:share:999',
          body: 'Already published body.',
          hashtags: [],
          brand: { id: 'b-1', userId: 'u-1', brandType: 'PERSONAL' },
        },
      }),
      update: async ({ data }) => {
        jobUpdated = data;
        return data;
      },
    },
  };

  const mockClient = {
    createPost: async () => {
      linkedInCalled = true;
      return {};
    },
  };

  const outcome = await processSinglePublishingJob('job-1', {
    prisma: mockPrisma,
    linkedInClient: mockClient,
  });

  assert.equal(linkedInCalled, false);
  assert.equal(outcome.outcome, 'ALREADY_PUBLISHED_IDEMPOTENT');
  assert.equal(jobUpdated.status, 'COMPLETED');
});

test('processSinglePublishingJob retries transient 500 with backoff and stops permanently on 401', async () => {
  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  assert.equal(computeRetryDelayMs(0, 'TRANSIENT'), 5 * 60 * 1000);
  assert.equal(computeRetryDelayMs(1, 'TRANSIENT'), 10 * 60 * 1000);
  assert.equal(computeRetryDelayMs(0, 'RATE_LIMIT', 120), 120 * 1000);

  const buildPrisma = (attempts = 0) => {
    const updates = { job: null, content: null, account: null };
    const prisma = {
      $transaction: async (ops) => Promise.all(ops),
      publishingJob: {
        updateMany: async () => ({ count: 1 }),
        findUnique: async () => ({
          id: 'job-1',
          contentId: 'cnt-1',
          attempts,
          maxAttempts: 3,
          content: {
            id: 'cnt-1',
            title: 'Test Post',
            body: 'A valid LinkedIn post body for retry testing.',
            hashtags: ['#NodeJS'],
            status: 'SCHEDULED',
            externalPostId: null,
            brandId: 'b-1',
            brand: { id: 'b-1', userId: 'u-1', name: 'Personal', brandType: 'PERSONAL' },
            socialAccount: {
              id: 'acc-1',
              userId: 'u-1',
              accountType: 'PERSONAL',
              accountName: 'Personal',
              platformUrn: 'urn:li:person:abc',
              connectionStatus: 'CONNECTED',
              publishingEnabled: true,
              accessTokenEncrypted: encryptSecret('tok', key),
              tokenExpiresAt: new Date(Date.now() + 3600_000),
            },
          },
        }),
        update: async ({ data }) => {
          updates.job = data;
          return data;
        },
      },
      content: {
        update: async ({ data }) => {
          updates.content = data;
          return data;
        },
      },
      socialAccount: {
        update: async ({ data }) => {
          updates.account = data;
          return data;
        },
      },
      notification: { create: async () => ({}) },
      activityLog: { create: async () => ({}) },
    };
    return { prisma, updates };
  };

  // 1. Transient 500 -> schedules retry
  const t1 = buildPrisma(0);
  const transientClient = createLinkedInClient({
    fetchImpl: async () => ({
      ok: false,
      status: 500,
      headers: new Headers(),
      text: async () => JSON.stringify({ message: 'Upstream LinkedIn 500' }),
    }),
  });
  const res1 = await processSinglePublishingJob('job-1', {
    prisma: t1.prisma,
    linkedInClient: transientClient,
  });
  assert.equal(res1.outcome, 'RETRY_SCHEDULED');
  assert.equal(t1.updates.job.status, 'PENDING');
  assert.equal(t1.updates.job.attempts, 1);
  assert.equal(t1.updates.content.status, 'SCHEDULED');

  // 2. Auth 401 -> permanent failure on first attempt (never retries)
  const t2 = buildPrisma(0);
  const authClient = createLinkedInClient({
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      headers: new Headers(),
      text: async () => JSON.stringify({ message: 'Revoked token' }),
    }),
  });
  const res2 = await processSinglePublishingJob('job-1', {
    prisma: t2.prisma,
    linkedInClient: authClient,
  });
  assert.equal(res2.outcome, 'FAILED');
  assert.equal(res2.category, 'AUTH_PERMANENT');
  assert.equal(t2.updates.job.status, 'FAILED');
  assert.equal(t2.updates.account.connectionStatus, 'EXPIRED');
  assert.equal(t2.updates.account.publishingEnabled, false);
});

test('processSinglePublishingJob moves unauthorized company posts to MANUAL_REQUIRED / PENDING_MANUAL', async () => {
  let jobUpdate = null;
  let contentUpdate = null;
  let notificationCreated = null;

  const mockPrisma = {
    $transaction: async (ops) => Promise.all(ops),
    publishingJob: {
      updateMany: async () => ({ count: 1 }),
      findUnique: async () => ({
        id: 'job-org-1',
        contentId: 'cnt-org-1',
        attempts: 0,
        maxAttempts: 3,
        content: {
          id: 'cnt-org-1',
          title: 'Hawkative Automation Post',
          body: 'Practical business automation post for Hawkative Solutions.',
          hashtags: ['#HawkativeSolutions'],
          status: 'SCHEDULED',
          externalPostId: null,
          brandId: 'b-org',
          brand: { id: 'b-org', userId: 'u-1', name: 'Hawkative Solutions', brandType: 'COMPANY' },
          socialAccount: {
            id: 'acc-org',
            userId: 'u-1',
            accountType: 'ORGANIZATION',
            connectionStatus: 'DISCONNECTED',
            publishingEnabled: false,
            capabilityReason: 'Community Management API not approved',
          },
        },
      }),
      update: async ({ data }) => {
        jobUpdate = data;
        return data;
      },
    },
    content: {
      update: async ({ data }) => {
        contentUpdate = data;
        return data;
      },
    },
    notification: {
      create: async ({ data }) => {
        notificationCreated = data;
        return data;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const outcome = await processSinglePublishingJob('job-org-1', { prisma: mockPrisma });
  assert.equal(outcome.outcome, 'MANUAL_REQUIRED');
  assert.equal(jobUpdate.status, 'MANUAL_REQUIRED');
  assert.equal(contentUpdate.status, 'PENDING_MANUAL');
  assert.equal(notificationCreated.type, 'MANUAL_PUBLISH_REQUIRED');
});

test('recoverStalePublishingLocks unlocks stale jobs older than 10 minutes', async () => {
  let recoveredData = null;
  const mockPrisma = {
    publishingJob: {
      findMany: async () => [{ id: 'stale-1', contentId: 'cnt-1', attempts: 0, maxAttempts: 3 }],
      update: async ({ data }) => {
        recoveredData = data;
        return data;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const count = await recoverStalePublishingLocks(mockPrisma, new Date());
  assert.equal(count, 1);
  assert.equal(recoveredData.status, 'PENDING');
  assert.equal(recoveredData.lockedAt, null);
  assert.equal(recoveredData.attempts, 1);
});

test('worker endpoints enforce X-Worker-Secret and scheduler routes enforce JWT auth', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });

  const noSecret = await request(app).post('/api/jobs/run-publishing');
  assert.equal(noSecret.statusCode, 401);

  const badSecret = await request(app)
    .post('/api/jobs/weekly-generation')
    .set('X-Worker-Secret', 'wrong-secret');
  assert.equal(badSecret.statusCode, 403);

  const noAuth = await request(app).get('/api/scheduler/queue');
  assert.equal(noAuth.statusCode, 401);
});

test('computeNextScheduleSlots skips entire calendar date when a post exists at a different time on that day', () => {
  // Occupied on Dec 23 at 14:30 UTC (19:30 PKT) -> Dec 23 09:00 PKT slot must still be skipped!
  const occupiedDec23Evening = new Date('2026-12-23T14:30:00.000Z');
  const slots = computeNextScheduleSlots({
    postingDays: [1, 3, 5],
    postingTime: '09:00',
    timezone: 'Asia/Karachi',
    fromDate: new Date('2026-12-20T12:00:00.000Z'),
    count: 2,
    occupiedTimestamps: [occupiedDec23Evening],
  });

  assert.equal(slots[0].toISOString(), '2026-12-21T04:00:00.000Z');
  assert.equal(slots[1].toISOString(), '2026-12-25T04:00:00.000Z');
});

test('scheduleContentItem raises SAME_DAY_CONFLICT unless confirmSameDay is true', async () => {
  const mockPrisma = {
    $transaction: async (fn) => fn(mockPrisma),
    content: {
      findFirst: async () => ({
        id: 'cnt-new',
        brandId: 'b-1',
        status: 'DRAFT',
        externalPostId: null,
        socialAccountId: 'acc-1',
        brand: { id: 'b-1', name: 'Personal LinkedIn', timezone: 'Asia/Karachi', defaultAccountId: 'acc-1' },
      }),
      findMany: async () => [
        {
          id: 'cnt-existing',
          title: 'Existing Morning Post',
          scheduledAt: new Date('2026-12-23T04:00:00.000Z'),
        },
      ],
      update: async ({ data }) => ({ id: 'cnt-new', ...data }),
    },
    publishingJob: {
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => ({ id: 'job-new', ...data }),
    },
    activityLog: { create: async () => ({}) },
  };

  await assert.rejects(
    () =>
      scheduleContentItem(
        'u-1',
        { contentId: 'cnt-new', scheduledAt: '2026-12-23T12:00:00.000Z' },
        mockPrisma
      ),
    (err) => err.code === 'SAME_DAY_CONFLICT'
  );

  const confirmed = await scheduleContentItem(
    'u-1',
    { contentId: 'cnt-new', scheduledAt: '2026-12-23T12:00:00.000Z', confirmSameDay: true },
    mockPrisma
  );
  assert.equal(confirmed.content.status, 'SCHEDULED');
});

test('selectWeeklyFormats targets 1 CAROUSEL + 1 IMAGE + 1 TEXT and runWeeklyContentGenerationJob respects autoScheduleStartAt', async () => {
  assert.deepEqual(selectWeeklyFormats([], 3), ['CAROUSEL', 'IMAGE', 'TEXT']);
  assert.deepEqual(selectWeeklyFormats(['TEXT'], 2), ['CAROUSEL', 'IMAGE']);

  const mockPrisma = {
    brand: {
      findMany: async () => [
        {
          id: 'b-personal',
          slug: 'personal-linkedin',
          name: 'Personal LinkedIn',
          userId: 'u-1',
          isActive: true,
          autoScheduleStartAt: new Date('2026-12-26T19:00:00.000Z'), // Dec 27 PKT
          postsPerWeek: 3,
          postingDays: [1, 3, 5],
          postingTime: '09:00',
          timezone: 'Asia/Karachi',
        },
        {
          id: 'b-company',
          slug: 'hawkative-solutions',
          name: 'Hawkative Solutions',
          userId: 'u-1',
          isActive: true,
          autoScheduleStartAt: null,
          postsPerWeek: 3,
          postingDays: [2, 4, 6],
          postingTime: '09:00',
          timezone: 'Asia/Karachi',
        },
      ],
    },
    content: {
      findMany: async () => [
        { contentType: 'CAROUSEL', scheduledAt: new Date('2026-12-22T04:00:00.000Z') },
        { contentType: 'IMAGE', scheduledAt: new Date('2026-12-24T04:00:00.000Z') },
        { contentType: 'TEXT', scheduledAt: new Date('2026-12-26T04:00:00.000Z') },
      ],
    },
  };

  // On coming Sunday Dec 20, 2026 -> Personal must pause, Hawkative already filled -> 0 generated
  const res = await runWeeklyContentGenerationJob({
    prisma: mockPrisma,
    now: new Date('2026-12-20T13:00:00.000Z'),
  });

  assert.equal(res.brands[0].brandSlug, 'personal-linkedin');
  assert.equal(res.brands[0].skipped, 'AUTO_SCHEDULE_PAUSED_UNTIL');
  assert.equal(res.brands[1].brandSlug, 'hawkative-solutions');
  assert.equal(res.brands[1].skipped, 'WEEK_ALREADY_FILLED');
});
