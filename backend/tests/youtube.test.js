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
process.env.YOUTUBE_CLIENT_ID = 'yt-client-123.apps.googleusercontent.com';
process.env.YOUTUBE_CLIENT_SECRET = 'yt-secret-456';
process.env.YOUTUBE_REDIRECT_URI = 'http://localhost:5000/api/youtube/callback';

const { resetEnvCache } = await import('../src/config/env.js');
resetEnvCache();

const { encryptSecret, sha256Hex } = await import('../src/utils/crypto.js');
const { createYouTubeClient, normalizeShortMetadata } = await import(
  '../src/modules/youtube/youtube.client.js'
);
const {
  getYouTubeReadinessStatus,
  handleYouTubeCallback,
  publishContentToYouTubeAccount,
  startYouTubeOAuth,
} = await import('../src/modules/youtube/youtube.service.js');
const { scheduleContentItem } = await import('../src/modules/scheduler/scheduler.service.js');
const { createApp } = await import('../src/app.js');

test('YouTube OAuth PKCE start and callback connect channel cleanly', async () => {
  const readiness = getYouTubeReadinessStatus();
  assert.equal(readiness.configured, true);

  let savedOAuthState = null;
  let upsertedAccount = null;

  const mockPrisma = {
    oAuthState: {
      create: async ({ data }) => {
        savedOAuthState = { id: 'yt-st-1', usedAt: null, ...data };
        return savedOAuthState;
      },
      findUnique: async ({ where }) =>
        savedOAuthState && savedOAuthState.stateHash === where.stateHash ? savedOAuthState : null,
      updateMany: async ({ data }) => {
        if (!savedOAuthState || savedOAuthState.usedAt !== null) return { count: 0 };
        savedOAuthState.usedAt = data.usedAt;
        return { count: 1 };
      },
    },
    socialAccount: {
      upsert: async ({ create }) => {
        upsertedAccount = { id: 'acc-yt-1', ...create };
        return upsertedAccount;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const started = await startYouTubeOAuth('u-1', { prisma: mockPrisma });
  const parsedUrl = new URL(started.authUrl);
  assert.equal(parsedUrl.searchParams.get('client_id'), 'yt-client-123.apps.googleusercontent.com');
  assert.equal(parsedUrl.searchParams.get('access_type'), 'offline');
  assert.equal(parsedUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(savedOAuthState.codeVerifierEncrypted);

  const rawState = parsedUrl.searchParams.get('state');
  assert.equal(sha256Hex(rawState), savedOAuthState.stateHash);

  const mockClient = {
    exchangeCodeForToken: async ({ codeVerifier }) => {
      assert.ok(codeVerifier && codeVerifier.length > 20);
      return {
        access_token: 'yt-access-abc',
        refresh_token: 'yt-refresh-xyz',
        expires_in: 3599,
        scope:
          'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
      };
    },
    getMyChannel: async () => ({
      channelId: 'UC_TEST_CHANNEL_123',
      title: 'Jawad Iqbal Dev',
    }),
  };

  const cb = await handleYouTubeCallback(
    { code: 'google-code-1', state: rawState },
    { prisma: mockPrisma, youtubeClient: mockClient }
  );

  assert.equal(cb.ok, true);
  assert.equal(cb.account.platform, 'YOUTUBE');
  assert.equal(cb.account.accountName, 'Jawad Iqbal Dev');
  assert.equal(cb.account.publishingEnabled, true);
});

test('YouTube client uploads Short MP4 via resumable PUT with #Shorts metadata and auto token refresh', async () => {
  const calls = [];
  let initPayload = null;

  const client = createYouTubeClient({
    fetchImpl: async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', headers: init.headers });
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'yt-fresh-token',
            expires_in: 3599,
          }),
          { status: 200 }
        );
      }
      if (url.includes('upload_id=up-99')) {
        return new Response(
          JSON.stringify({
            id: 'ytShortId99',
            status: { privacyStatus: 'public' },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/upload/youtube/v3/videos')) {
        initPayload = JSON.parse(init.body || '{}');
        return new Response(null, {
          status: 200,
          headers: { Location: 'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=up-99' },
        });
      }
      return new Response('{}', { status: 200 });
    },
  });

  let updatedToken = null;
  const mockPrisma = {
    socialAccount: {
      update: async ({ data }) => {
        updatedToken = data.accessTokenEncrypted;
        return data;
      },
    },
  };

  const longTitle = 'A'.repeat(130);
  const published = await publishContentToYouTubeAccount({
    content: {
      id: 'cnt-yt-1',
      title: longTitle,
      body: 'Shipping production AI systems cleanly.',
      hashtags: ['#AI', '#NextJS'],
      mediaAsset: {
        id: 'med-yt-1',
        assetType: 'SHORT_VIDEO_MP4',
        binaryData: Buffer.alloc(6000, 0x44),
        slideData: { renderStatus: 'READY' },
      },
    },
    account: {
      id: 'acc-yt-1',
      platform: 'YOUTUBE',
      connectionStatus: 'CONNECTED',
      tokenExpiresAt: new Date(Date.now() - 60_000),
      accessTokenEncrypted: encryptSecret('old-yt-tok', process.env.TOKEN_ENCRYPTION_KEY),
      refreshTokenEncrypted: encryptSecret('old-yt-ref', process.env.TOKEN_ENCRYPTION_KEY),
      permissions: ['https://www.googleapis.com/auth/youtube.upload'],
    },
    prisma: mockPrisma,
    youtubeClient: client,
  });

  assert.ok(updatedToken, 'Expected expired YouTube token to refresh cleanly');
  assert.equal(published.externalPostId, 'ytShortId99');
  assert.equal(published.externalPostUrl, 'https://youtube.com/shorts/ytShortId99');
  assert.equal(initPayload.snippet.title.length, 100);
  assert.match(initPayload.snippet.description, /#Shorts/);
  assert.equal(initPayload.status.privacyStatus, 'public');

  const metaCheck = normalizeShortMetadata({
    title: 'Quick Tip',
    description: 'Already tagged #shorts here',
    tags: ['#Dev'],
  });
  assert.equal((metaCheck.description.match(/#shorts/gi) || []).length, 1);
});

test('YouTube routes enforce authentication and scheduler blocks non-video YouTube posts', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const statusRes = await request(app).get('/api/youtube/status');
  assert.equal(statusRes.statusCode, 401);

  const mockPrisma = {
    content: {
      findFirst: async () => ({
        id: 'cnt-txt',
        brandId: 'b-1',
        socialAccountId: 'acc-yt',
        targetPlatform: 'YOUTUBE',
        status: 'DRAFT',
        brand: { id: 'b-1', userId: 'u-1', name: 'Personal', timezone: 'Asia/Karachi' },
        mediaAsset: { id: 'med-img', assetType: 'GRAPHIC_CARD_PNG' },
      }),
    },
    socialAccount: {
      findFirst: async () => ({ id: 'acc-yt', userId: 'u-1', platform: 'YOUTUBE' }),
    },
  };

  await assert.rejects(
    () =>
      scheduleContentItem(
        'u-1',
        { contentId: 'cnt-txt', scheduledAt: '2027-01-05T10:00:00.000Z' },
        mockPrisma
      ),
    /YouTube Shorts require a Short Video/
  );
});

test('YouTube client uploads 16:9 long-form video (>8MB) via multi-chunk PUT without #Shorts tag', async () => {
  const chunkHeaders = [];
  let initBody = null;

  const client = createYouTubeClient({
    fetchImpl: async (url, init = {}) => {
      if (url.includes('upload_id=long-99')) {
        chunkHeaders.push(init.headers['Content-Range']);
        const isLast = String(init.headers['Content-Range'] || '').startsWith('bytes 8388608-');
        if (!isLast) {
          return new Response('', { status: 308 });
        }
        return new Response(
          JSON.stringify({ id: 'ytLongId99', status: { privacyStatus: 'public' } }),
          { status: 200 }
        );
      }
      if (url.includes('/upload/youtube/v3/videos')) {
        initBody = JSON.parse(init.body || '{}');
        return new Response(null, {
          status: 200,
          headers: {
            Location: 'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=long-99',
          },
        });
      }
      return new Response('{}', { status: 200 });
    },
  });

  const published = await publishContentToYouTubeAccount({
    content: {
      id: 'cnt-yt-long',
      title: 'How Distributed Queues Scale cleanly',
      body: 'Full architecture walkthrough for production workers.',
      hashtags: ['#SystemDesign', '#Backend'],
      mediaAsset: {
        id: 'med-yt-long',
        assetType: 'SHORT_VIDEO_MP4',
        binaryData: Buffer.alloc(9 * 1024 * 1024, 0x55),
        slideData: {
          renderStatus: 'READY',
          aspectRatio: '16:9',
          estimatedDurationSec: 180,
        },
      },
    },
    account: {
      id: 'acc-yt-1',
      platform: 'YOUTUBE',
      connectionStatus: 'CONNECTED',
      tokenExpiresAt: new Date(Date.now() + 3600_000),
      accessTokenEncrypted: encryptSecret('tok-ok', process.env.TOKEN_ENCRYPTION_KEY),
      permissions: ['https://www.googleapis.com/auth/youtube.upload'],
    },
    prisma: {},
    youtubeClient: client,
  });

  assert.equal(chunkHeaders.length, 2);
  assert.equal(chunkHeaders[0], 'bytes 0-8388607/9437184');
  assert.equal(chunkHeaders[1], 'bytes 8388608-9437183/9437184');
  assert.equal(published.externalPostUrl, 'https://www.youtube.com/watch?v=ytLongId99');
  assert.doesNotMatch(initBody.snippet.description, /#Shorts/i);
});

test('scheduler enforces minimum 6-hour same-platform gap while allowing YouTube Short + Long-Form >=6h apart', async () => {
  const { scheduleContentItem } = await import('../src/modules/scheduler/scheduler.service.js');
  const { computeNextScheduleSlots } = await import('../src/modules/scheduler/scheduler.timezone.js');

  const occupied = [
    {
      id: 'cnt-yt-short-1',
      title: 'Morning Short',
      scheduledAt: new Date('2027-01-06T06:00:00.000Z'), // 11:00 PKT
      mediaAsset: { slideData: { aspectRatio: '9:16', estimatedDurationSec: 45 } },
    },
  ];
  const createdJobs = [];
  const makePrisma = (newRatio) => ({
    $transaction: async (fn) => fn(makePrisma(newRatio)),
    content: {
      findFirst: async () => ({
        id: 'cnt-yt-new',
        brandId: 'b-1',
        socialAccountId: 'acc-yt-1',
        targetPlatform: 'YOUTUBE',
        contentType: 'VIDEO',
        status: 'DRAFT',
        brand: { id: 'b-1', userId: 'u-1', name: 'Personal', timezone: 'Asia/Karachi' },
        socialAccount: { id: 'acc-yt-1', userId: 'u-1', platform: 'YOUTUBE' },
        mediaAsset: {
          id: 'med-yt-new',
          assetType: 'SHORT_VIDEO_MP4',
          slideData: {
            aspectRatio: newRatio,
            estimatedDurationSec: newRatio === '16:9' ? 150 : 45,
          },
        },
      }),
      findMany: async () => occupied,
      update: async ({ data }) => ({ id: 'cnt-yt-new', ...data }),
    },
    socialAccount: {
      findFirst: async () => ({ id: 'acc-yt-1', userId: 'u-1', platform: 'YOUTUBE' }),
    },
    publishingJob: {
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => {
        createdJobs.push(data);
        return { id: `job-${createdJobs.length}`, ...data };
      },
    },
    activityLog: { create: async () => ({}) },
  });

  // 14:30 PKT is only 3.5h after 11:00 PKT -> must reject with PLATFORM_MIN_GAP_CONFLICT even with confirmSameDay=true
  await assert.rejects(
    () =>
      scheduleContentItem(
        'u-1',
        {
          contentId: 'cnt-yt-new',
          scheduledAt: '2027-01-06T09:30:00.000Z',
          confirmSameDay: true,
        },
        makePrisma('16:9')
      ),
    (err) => err.code === 'PLATFORM_MIN_GAP_CONFLICT'
  );

  // 19:00 PKT (14:00Z) is 8h after 11:00 PKT -> Long-Form 16:9 coexists on same day cleanly without conflict
  const okLong = await scheduleContentItem(
    'u-1',
    {
      contentId: 'cnt-yt-new',
      scheduledAt: '2027-01-06T14:00:00.000Z',
      confirmSameDay: false,
    },
    makePrisma('16:9')
  );
  assert.equal(okLong.content.status, 'SCHEDULED');

  // Auto-slot computation with fallbackHours slides conflicting Wed Short to >=6h away from 14:00 PKT
  const wedLong = new Date('2027-01-06T09:00:00.000Z'); // 14:00 PKT
  const computed = computeNextScheduleSlots({
    postingDays: [3],
    postingTime: '11:00',
    timezone: 'Asia/Karachi',
    fromDate: new Date('2027-01-05T18:00:00.000Z'),
    count: 1,
    occupiedTimestamps: [],
    occupiedGapTimestamps: [wedLong],
    minGapHours: 6,
    fallbackHours: [8, 20, 21],
  });
  assert.equal(computed.length, 1);
  assert.ok(Math.abs(computed[0].getTime() - wedLong.getTime()) >= 6 * 60 * 60 * 1000);
});

test('weekly job schedules 6 TikTok Shorts, 6 YouTube Shorts + 2 configurable Long-Form + 2 auto IG Promo Stories with 6h gap & reuse', async () => {
  const { runWeeklyContentGenerationJob } = await import('../src/modules/jobs/jobs.service.js');
  const { generateInstagramPromoStoryFromVideo } = await import(
    '../src/modules/media/media.service.js'
  );
  const { updateAccountScheduleConfig } = await import('../src/modules/accounts/accounts.service.js');

  const createdContents = [];
  const createdAssets = [];
  const createdJobs = [];
  let seq = 0;

  const personalBrand = {
    id: 'b-personal',
    slug: 'personal-linkedin',
    name: 'Personal LinkedIn',
    description: 'Senior Full-Stack & AI Engineer',
    userId: 'u-1',
    brandType: 'PERSONAL',
    defaultAccountId: 'acc-li',
    isActive: true,
    autoScheduleStartAt: null,
    postsPerWeek: 4,
    postingDays: [1, 3, 5, 6],
    postingTime: '13:00',
    timezone: 'Asia/Karachi',
    contentPillars: ['Backend Architecture', 'AI Agents'],
    topics: ['Node.js', 'Next.js', 'TypeScript', 'PostgreSQL', 'AI Agents', 'Remotion'],
    hashtags: ['#SoftwareEngineering'],
  };

  const accounts = [
    { id: 'acc-li', userId: 'u-1', platform: 'LINKEDIN', accountName: 'Muhammad Jawad Iqbal', connectionStatus: 'CONNECTED', publishingEnabled: true, autoScheduleEnabled: true },
    { id: 'acc-ig', userId: 'u-1', platform: 'INSTAGRAM', accountName: '@jawadiqbal362', connectionStatus: 'CONNECTED', publishingEnabled: true, autoScheduleEnabled: true },
    { id: 'acc-fb', userId: 'u-1', platform: 'FACEBOOK', accountName: 'Jawad Iqbal Official', connectionStatus: 'CONNECTED', publishingEnabled: true, autoScheduleEnabled: true },
    { id: 'acc-tt', userId: 'u-1', platform: 'TIKTOK', accountName: 'Jawad TikTok', connectionStatus: 'CONNECTED', publishingEnabled: true, autoScheduleEnabled: true, scheduleConfig: { shortsPostsPerWeek: 6, shortsPostingDays: [1, 2, 3, 4, 5, 6], shortsPostingTime: '15:00', minGapHours: 6 } },
    {
      id: 'acc-yt',
      userId: 'u-1',
      platform: 'YOUTUBE',
      accountName: 'Jawad YouTube',
      connectionStatus: 'CONNECTED',
      publishingEnabled: true,
      autoScheduleEnabled: true,
      scheduleConfig: {
        shortsPostsPerWeek: 6,
        shortsPostingDays: [1, 2, 3, 4, 5, 6],
        shortsPostingTime: '11:00',
        longFormEnabled: true,
        longFormPostsPerWeek: 2,
        longFormDays: [3, 0],
        longFormTime: '19:00',
        longFormDurationSec: 150,
        shareLongFormToIgStory: true,
        minGapHours: 6,
      },
    },
  ];

  const mockAiClient = {
    models: {
      generateContent: async ({ config }) => {
        const idx = ++seq;
        const props = config?.responseJsonSchema?.properties || {};
        if (props.slides) {
          return {
            text: JSON.stringify({
              title: `Carousel ${idx}`,
              hook: `Opening carousel hook ${idx}`,
              body: `Carousel body ${idx} for production teams building scalable software.`.repeat(2),
              hashtags: ['#Backend'],
              contentPillar: 'Backend Architecture',
              eyebrow: 'ENGINEERING',
              carouselTitle: `Rule ${idx}`,
              highlightPhrase: 'Rule',
              subtitle: `Subtitle ${idx}`,
              slides: Array.from({ length: 5 }, (_, s) => ({
                badge: `STEP 0${s + 1}`,
                headline: `Step ${s + 1}`,
                highlightPhrase: 'Step',
                body: `Details for step ${s + 1}.`,
                takeaway: `Takeaway ${s + 1}.`,
              })),
              reasoning: 'Balanced carousel.',
            }),
          };
        }
        if (props.card) {
          return {
            text: JSON.stringify({
              title: `Graphic ${idx}`,
              hook: `Graphic hook ${idx}`,
              body: `Native takeaway ${idx} for builders shipping reliable cloud systems.`.repeat(2),
              hashtags: ['#NextJS'],
              contentPillar: 'Backend Architecture',
              card: {
                eyebrow: 'DEV TIP',
                headline: `Insight ${idx}`,
                highlightPhrase: 'Insight',
                subtext: 'Keep queues idempotent.',
                bullets: ['Atomic locks', '6h cooldown'],
                ctaBadge: 'YOUR TAKE?',
                footerTag: '#Engineering',
              },
              reasoning: 'Card.',
            }),
          };
        }
        if (props.storyType) {
          return {
            text: JSON.stringify({
              title: `Story ${idx}`,
              storyType: 'POLL',
              eyebrow: 'DAILY NOTE',
              headline: `Story Topic ${idx}`,
              highlightPhrase: 'Topic',
              body: `Daily dev check-in ${idx}.`,
              pollOptions: ['Option A', 'Option B'],
              ctaPill: 'VOTE',
              contentPillar: 'AI Agents',
              hashtags: ['#SoftwareEngineering'],
              reasoning: 'Story.',
            }),
          };
        }
        if (props.scenes) {
          return {
            text: JSON.stringify({
              title: `Video Topic ${idx}`,
              hook: `Video hook ${idx}`,
              body: `Practical walkthrough ${idx} for production systems, queues, and architecture.`.repeat(2),
              hashtags: ['#NodeJS', '#SystemDesign'],
              contentPillar: 'Backend Architecture',
              eyebrow: 'DEEP DIVE',
              videoTitle: `System Design ${idx}`,
              highlightPhrase: 'System',
              subtitle: 'Real production lessons.',
              hookVoiceover: 'Here is how we prevent queue spikes in production.',
              scenes: [
                {
                  badge: 'THE PAIN',
                  headline: 'Race Spike',
                  highlightPhrase: 'Race',
                  keyPoint: 'Duplicate jobs triggered',
                  visualTheme: 'PROBLEM_CHAOS',
                  visualAccent: 'CYAN',
                  visualCodeOrStat: '2x jobs',
                  voiceover: 'Two workers grabbed the same row at the same time.',
                },
                {
                  badge: 'THE FIX',
                  headline: 'Atomic Guard',
                  highlightPhrase: 'Atomic',
                  keyPoint: 'Zero double-publish',
                  visualTheme: 'ARCHITECTURE_FLOW',
                  visualAccent: 'EMERALD',
                  visualCodeOrStat: '6h gap OK',
                  voiceover: 'Add atomic locks and enforce 6 hour upload cooldowns.',
                },
              ],
              outroCta: 'Follow for more',
              outroVoiceover: 'Subscribe for full system breakdowns.',
              reasoning: 'Relatable engineering breakdown.',
            }),
          };
        }
          return {
            text: JSON.stringify({
              title: `Question ${idx}`,
              hook: `Question hook ${idx}: How do you handle upload cooldowns?`,
              body: `Engineering question ${idx}: How do you enforce per-platform upload gaps in production worker queues for distributed teams?`,
              hashtags: ['#Backend'],
              contentPillar: 'Backend Architecture',
              suggestedPostingTime: '11:00',
              reasoning: 'Question.',
            }),
          };
      },
    },
  };

  const mockPrisma = {
    $transaction: async (fn) => fn(mockPrisma),
    brand: {
      findMany: async () => [personalBrand],
      findFirst: async () => personalBrand,
    },
    socialAccount: {
      findMany: async () => accounts,
      findFirst: async ({ where }) => accounts.find((a) => a.id === where.id) || null,
      update: async ({ where, data }) => {
        const idx = accounts.findIndex((a) => a.id === where.id);
        accounts[idx] = { ...accounts[idx], ...data };
        return accounts[idx];
      },
    },
    contentIdea: { findMany: async () => [] },
    content: {
      findFirst: async ({ where }) => createdContents.find((c) => c.id === where.id) || null,
      findMany: async ({ where }) =>
        createdContents.filter((c) => {
          if (where.id?.not && c.id === where.id.not) return false;
          if (where.brandId && c.brandId !== where.brandId) return false;
          if (where.socialAccountId && c.socialAccountId !== where.socialAccountId) return false;
          if (where.targetPlatform && c.targetPlatform !== where.targetPlatform) return false;
          if (where.contentType === 'VIDEO' && c.contentType !== 'VIDEO') return false;
          if (where.contentType === 'STORY' && c.contentType !== 'STORY') return false;
          if (where.contentType?.not === 'STORY' && c.contentType === 'STORY') return false;
          if (where.status?.in && !where.status.in.includes(c.status)) return false;
          return true;
        }),
      create: async ({ data }) => {
        const row = {
          id: `cnt-${createdContents.length + 1}`,
          ...data,
          brand: personalBrand,
          socialAccount: accounts.find((a) => a.id === data.socialAccountId) || null,
          mediaAsset: null,
        };
        createdContents.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const idx = createdContents.findIndex((c) => c.id === where.id);
        createdContents[idx] = { ...createdContents[idx], ...data };
        return createdContents[idx];
      },
    },
    mediaAsset: {
      findUnique: async ({ where }) => createdAssets.find((a) => a.id === where.id) || null,
      findFirst: async ({ where }) => {
        const asset = createdAssets.find((a) => a.contentId === where.contentId) || null;
        if (!asset) return null;
        return { ...asset, content: createdContents.find((c) => c.id === asset.contentId) };
      },
      findMany: async ({ where }) =>
        createdAssets.filter((a) => {
          if (where?.id?.not && a.id === where.id.not) return false;
          if (where?.assetType && a.assetType !== where.assetType) return false;
          return true;
        }),
      create: async ({ data }) => {
        const asset = { id: `med-${createdAssets.length + 1}`, ...data };
        createdAssets.push(asset);
        const owner = createdContents.find((c) => c.id === data.contentId);
        if (owner) owner.mediaAsset = asset;
        return asset;
      },
      update: async ({ where, data }) => {
        const idx = createdAssets.findIndex((a) => a.id === where.id);
        if (idx !== -1) createdAssets[idx] = { ...createdAssets[idx], ...data };
        return createdAssets[idx] || { id: where.id, ...data };
      },
    },
    publishingJob: {
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => {
        const job = { id: `job-${createdJobs.length + 1}`, ...data };
        createdJobs.push(job);
        return job;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  let dispatchCount = 0;
  const result = await runWeeklyContentGenerationJob({
    prisma: mockPrisma,
    aiClient: mockAiClient,
    now: new Date('2027-01-03T13:00:00.000Z'), // Sunday 18:00 PKT -> Mon..Sun week ahead
    githubToken: 'gh-tok',
    fetchImpl: async () => {
      dispatchCount += 1;
      return new Response(null, { status: 204 });
    },
    feeds: [],
  });

  // Total renders dispatched: 6 shared 9:16 Shorts + 2 YouTube 16:9 Long-Form = 8 (zero duplicate Shorts renders!)
  assert.equal(dispatchCount, 8);

  const ttRes = result.metaAccounts.find((m) => m.platform === 'TIKTOK');
  assert.equal(ttRes.scheduled, 6);
  assert.equal(ttRes.reused, 3);

  const ytRes = result.metaAccounts.find((m) => m.platform === 'YOUTUBE');
  assert.equal(ytRes.scheduled, 6);
  assert.equal(ytRes.reused, 6); // All 6 Shorts reused from LI/IG/TT pool!
  assert.equal(ytRes.longForm.scheduled, 2);

  // Verify ALL non-story uploads on YOUTUBE respect >= 6h minimum gap
  const ytScheduled = createdContents
    .filter((c) => c.socialAccountId === 'acc-yt' && c.status === 'SCHEDULED')
    .map((c) => new Date(c.scheduledAt).getTime())
    .sort((a, b) => a - b);
  assert.equal(ytScheduled.length, 8);
  for (let i = 1; i < ytScheduled.length; i += 1) {
    assert.ok(
      ytScheduled[i] - ytScheduled[i - 1] >= 6 * 60 * 60 * 1000,
      `YouTube gap violation between index ${i - 1} and ${i}`
    );
  }

  // Verify Instagram scheduled 7 Stories including 2 YOUTUBE_PROMO cards linking YouTube Long-Form videos
  const igRes = result.metaAccounts.find((m) => m.platform === 'INSTAGRAM');
  assert.equal(igRes.stories.scheduled, 7);
  assert.equal(
    igRes.stories.storyTypes.filter((t) => t === 'YOUTUBE_PROMO').length,
    2
  );

  // Verify 1-click Story generator works on a Long-Form YouTube video + scheduleConfig updates cleanly
  const ytLong = createdContents.find(
    (c) => c.socialAccountId === 'acc-yt' && c.mediaAsset?.slideData?.aspectRatio === '16:9'
  );
  const manualPromo = await generateInstagramPromoStoryFromVideo(
    'u-1',
    { videoContentId: ytLong.id, socialAccountId: 'acc-ig' },
    { prisma: mockPrisma }
  );
  assert.equal(manualPromo.item.contentType, 'STORY');
  assert.equal(manualPromo.item.mediaAsset.slideData.storyType, 'YOUTUBE_PROMO');
  assert.equal(manualPromo.item.mediaAsset.slideData.promotedContentId, ytLong.id);

  const updatedAcc = await updateAccountScheduleConfig(
    'u-1',
    'acc-yt',
    { longFormDays: [2, 5], longFormTime: '20:30', minGapHours: 8, shortsPostsPerWeek: 7 },
    mockPrisma
  );
  assert.deepEqual(updatedAcc.scheduleConfig.longFormDays, [2, 5]);
  assert.equal(updatedAcc.scheduleConfig.longFormTime, '20:30');
  assert.equal(updatedAcc.scheduleConfig.minGapHours, 8);
});
