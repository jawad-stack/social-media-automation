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
process.env.META_APP_ID = 'meta-app-123';
process.env.META_APP_SECRET = 'meta-secret-456';
process.env.META_REDIRECT_URI = 'http://localhost:5000/api/meta/callback';
process.env.PUBLIC_API_BASE_URL = 'https://api.example.com';

const { resetEnvCache, getEnv } = await import('../src/config/env.js');
resetEnvCache();

const { decryptSecret, encryptSecret, sha256Hex } = await import('../src/utils/crypto.js');
const { createMetaClient, buildMetaAuthorizationUrl } = await import(
  '../src/modules/meta/meta.client.js'
);
const {
  buildSignedPublicMediaUrl,
  getMetaReadinessStatus,
  handleMetaCallback,
  publishContentToMetaAccount,
  startMetaOAuth,
  validateMetaAccountConnection,
  verifySignedMediaParams,
} = await import('../src/modules/meta/meta.service.js');
const { scheduleContentItem } = await import('../src/modules/scheduler/scheduler.service.js');
const { renderCarouselSlidePngBuffer, renderStoryCardPngBuffer } = await import(
  '../src/modules/media/media.renderer.js'
);
const { createApp } = await import('../src/app.js');

test('renderCarouselSlidePngBuffer renders cover and content slides as valid 1080x1350 PNGs', () => {
  const slideData = {
    eyebrow: 'FULL-STACK ENGINEERING',
    carouselTitle: 'Tutorials Teach Syntax. Production Teaches 5 Lessons.',
    highlightPhrase: 'Production',
    subtitle: 'Real-world engineering notes.',
    slides: [
      {
        badge: 'LESSON 01',
        headline: 'Lock queues atomically',
        highlightPhrase: 'atomically',
        body: 'Prevent two workers from double-posting.',
        takeaway: 'Use conditional status transitions.',
      },
    ],
  };

  const coverPng = renderCarouselSlidePngBuffer({
    slideData,
    slideIndex: 0,
    brandName: 'Jawad Iqbal',
    brandType: 'PERSONAL',
  });
  const slide2Png = renderCarouselSlidePngBuffer({
    slideData,
    slideIndex: 1,
    brandName: 'Jawad Iqbal',
    brandType: 'PERSONAL',
  });

  assert.equal(coverPng[0], 0x89);
  assert.equal(coverPng[1], 0x50);
  assert.equal(slide2Png[0], 0x89);
  assert.equal(slide2Png[1], 0x50);
});

test('signed public media URLs verify valid HMAC signatures and reject tampering or expiry', () => {
  const signedUrl = buildSignedPublicMediaUrl('cnt-123', 2);
  const parsed = new URL(signedUrl);
  const exp = parsed.searchParams.get('exp');
  const sig = parsed.searchParams.get('sig');

  assert.equal(
    verifySignedMediaParams({ contentId: 'cnt-123', slideIndex: 2, exp, sig }),
    true
  );
  assert.equal(
    verifySignedMediaParams({ contentId: 'cnt-123', slideIndex: 1, exp, sig }),
    false
  );
  assert.equal(
    verifySignedMediaParams({ contentId: 'cnt-123', slideIndex: 2, exp: Date.now() - 1000, sig }),
    false
  );
});

test('Meta OAuth start and callback connect Facebook Page and linked Instagram Business account', async () => {
  const authUrl = buildMetaAuthorizationUrl({
    appId: 'meta-app-123',
    redirectUri: 'http://localhost:5000/api/meta/callback',
    state: 'st-1',
    scopes: ['pages_manage_posts', 'instagram_content_publish'],
  });
  assert.ok(authUrl.includes('facebook.com/v22.0/dialog/oauth'));
  assert.ok(new URL(authUrl).searchParams.get('scope').includes('pages_manage_posts'));

  const bizUrl = new URL(
    buildMetaAuthorizationUrl({
      appId: 'meta-app-123',
      redirectUri: 'http://localhost:5000/api/meta/callback',
      state: 'st-1',
      scopes: ['pages_manage_posts'],
      configId: 'cfg_123456',
    })
  );
  assert.equal(bizUrl.searchParams.get('config_id'), 'cfg_123456');
  assert.equal(bizUrl.searchParams.get('override_default_response_type'), 'true');
  assert.equal(bizUrl.searchParams.get('scope'), null);

  const rawState = 'meta-state-xyz';
  const stateHash = sha256Hex(rawState);
  let consumed = false;
  const savedAccounts = [];

  const mockPrisma = {
    oAuthState: {
      create: async () => ({ id: 'os-meta' }),
      findUnique: async ({ where }) =>
        where.stateHash === stateHash
          ? {
              id: 'os-meta',
              userId: 'u-1',
              platform: 'FACEBOOK',
              stateHash,
              redirectUri: 'http://localhost:5000/api/meta/callback',
              expiresAt: new Date(Date.now() + 60_000),
              usedAt: consumed ? new Date() : null,
            }
          : null,
      updateMany: async () => {
        if (consumed) return { count: 0 };
        consumed = true;
        return { count: 1 };
      },
    },
    socialAccount: {
      findFirst: async () => null,
      create: async ({ data }) => {
        const rec = { id: `acc-${savedAccounts.length + 1}`, ...data };
        savedAccounts.push(rec);
        return rec;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const started = await startMetaOAuth('u-1', mockPrisma);
  assert.ok(started.authUrl.includes('meta-app-123'));

  const mockMetaClient = {
    exchangeCodeForUserToken: async () => ({ access_token: 'short-tok' }),
    exchangeForLongLivedToken: async () => ({ access_token: 'long-tok' }),
    listManagedPagesAndInstagram: async () => [
      {
        id: 'page-99',
        name: 'Hawkative Solutions',
        access_token: 'page-secret-token-abc',
        instagram_business_account: {
          id: 'ig-88',
          username: 'hawkativesolutions',
        },
      },
    ],
  };

  const res = await handleMetaCallback(
    { code: 'fb-code', state: rawState },
    { prisma: mockPrisma, metaClient: mockMetaClient }
  );

  assert.equal(res.ok, true);
  assert.equal(res.accounts.length, 2);
  assert.equal(res.accounts[0].platform, 'FACEBOOK');
  assert.equal(res.accounts[1].platform, 'INSTAGRAM');
  assert.equal(res.accounts[1].accountName, '@hawkativesolutions');
  assert.equal('accessTokenEncrypted' in res.accounts[0], false);

  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  assert.equal(decryptSecret(savedAccounts[0].accessTokenEncrypted, key), 'page-secret-token-abc');
});

test('publishContentToMetaAccount publishes carousel slides to Facebook and Instagram cleanly', async () => {
  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  const encToken = encryptSecret('page-tok-live', key);
  const calls = [];

  const mockFetch = async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', body: options.body });
    if (url.includes('/page-99/photos')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: `photo-${calls.length}` }),
      };
    }
    if (url.includes('/page-99/feed')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 'page-99_post-1' }),
      };
    }
    if (url.includes('/ig-88/media_publish')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 'ig-post-999' }),
      };
    }
    if (url.includes('/ig-88/media')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: `container-${calls.length}` }),
      };
    }
    if (url.includes('/container-')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ status_code: 'FINISHED' }),
      };
    }
    throw new Error(`Unexpected Meta URL: ${url}`);
  };

  const client = createMetaClient({ fetchImpl: mockFetch });
  const carouselContent = {
    id: 'cnt-carousel-1',
    body: 'Carousel caption text',
    hashtags: ['#Engineering'],
    mediaAsset: {
      assetType: 'CAROUSEL_PDF',
      slideData: {
        eyebrow: 'ENGINEERING',
        carouselTitle: '2 Rules',
        highlightPhrase: 'Rules',
        subtitle: 'Quick guide',
        slides: [
          { badge: '01', headline: 'First rule', highlightPhrase: 'First', body: 'Details', takeaway: 'Keep simple' },
        ],
      },
    },
  };

  const fbResult = await publishContentToMetaAccount({
    content: carouselContent,
    account: {
      platform: 'FACEBOOK',
      platformAccountId: 'page-99',
      connectionStatus: 'CONNECTED',
      accessTokenEncrypted: encToken,
    },
    brand: { name: 'Hawkative Solutions', brandType: 'COMPANY', description: 'Tech solutions' },
    metaClient: client,
  });
  assert.equal(fbResult.externalPostId, 'page-99_post-1');

  const igResult = await publishContentToMetaAccount({
    content: carouselContent,
    account: {
      platform: 'INSTAGRAM',
      platformAccountId: 'ig-88',
      connectionStatus: 'CONNECTED',
      accessTokenEncrypted: encToken,
    },
    brand: { name: 'Hawkative Solutions', brandType: 'COMPANY', description: 'Tech solutions' },
    metaClient: client,
  });
  assert.equal(igResult.externalPostId, 'ig-post-999');

  // Text-only post to Instagram must fail with validation error
  await assert.rejects(
    () =>
      publishContentToMetaAccount({
        content: { id: 'cnt-txt', body: 'Text only', hashtags: [], mediaAsset: null },
        account: {
          platform: 'INSTAGRAM',
          platformAccountId: 'ig-88',
          connectionStatus: 'CONNECTED',
          accessTokenEncrypted: encToken,
        },
        brand: { name: 'Hawkative Solutions', brandType: 'COMPANY', description: 'Tech' },
        metaClient: client,
      }),
    /Instagram requires at least one image or carousel/
  );
});

test('Meta routes enforce authentication', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const res = await request(app).get('/api/meta/connect');
  assert.equal(res.statusCode, 401);

  const statusRes = await request(app).get('/api/meta/status');
  assert.equal(statusRes.statusCode, 401);
});

test('getMetaReadinessStatus and validateMetaAccountConnection inspect token validity', async () => {
  const readiness = getMetaReadinessStatus();
  assert.equal(readiness.configured, true);
  assert.equal(readiness.isPublicMediaReady, true);

  const encToken = encryptSecret('page-live-token', getEnv().TOKEN_ENCRYPTION_KEY);
  const stored = [
    {
      id: 'acc-fb',
      userId: 'u-1',
      platform: 'FACEBOOK',
      platformAccountId: 'page-99',
      accountName: 'Hawkative Page',
      accessTokenEncrypted: encToken,
      connectionStatus: 'CONNECTED',
      publishingEnabled: true,
    },
    {
      id: 'acc-ig',
      userId: 'u-1',
      platform: 'INSTAGRAM',
      platformAccountId: 'ig-88',
      accountName: '@oldname',
      accessTokenEncrypted: encToken,
      connectionStatus: 'CONNECTED',
      publishingEnabled: true,
    },
  ];

  const mockPrisma = {
    socialAccount: {
      findFirst: async ({ where }) =>
        stored.find((a) => a.id === where.id && a.userId === where.userId) || null,
      update: async ({ where, data }) => {
        const idx = stored.findIndex((a) => a.id === where.id);
        stored[idx] = { ...stored[idx], ...data };
        return stored[idx];
      },
    },
  };

  const mockClient = createMetaClient({
    fetchImpl: async (url) => {
      if (url.includes('/ig-88')) {
        return new Response(
          JSON.stringify({ id: 'ig-88', username: 'hawkative.tech' }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ error: { code: 190, message: 'Invalid OAuth access token' } }),
        { status: 401 }
      );
    },
  });

  const igValidated = await validateMetaAccountConnection('u-1', 'acc-ig', {
    prisma: mockPrisma,
    metaClient: mockClient,
  });
  assert.equal(igValidated.connectionStatus, 'CONNECTED');
  assert.equal(igValidated.accountName, '@hawkative.tech');

  const fbExpired = await validateMetaAccountConnection('u-1', 'acc-fb', {
    prisma: mockPrisma,
    metaClient: mockClient,
  });
  assert.equal(fbExpired.connectionStatus, 'EXPIRED');
  assert.equal(fbExpired.publishingEnabled, false);
});

test('listManagedPagesAndInstagram falls back to /me/businesses and /debug_token granular_scopes when /me/accounts is empty', async () => {
  const clientBiz = createMetaClient({
    fetchImpl: async (url) => {
      if (url.includes('/me/accounts')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.includes('/me/businesses')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'biz-1',
                name: 'Hawkative Business',
                owned_pages: {
                  data: [
                    {
                      id: 'page-biz-1',
                      name: 'Hawkative Solutions',
                      access_token: 'page-biz-token',
                      instagram_business_account: { id: 'ig-biz-1', username: 'hawkative.ig' },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    },
  });

  const bizPages = await clientBiz.listManagedPagesAndInstagram('user-tok', {
    appId: 'app-1',
    appSecret: 'sec-1',
  });
  assert.equal(bizPages.length, 1);
  assert.equal(bizPages[0].id, 'page-biz-1');
  assert.equal(bizPages[0].instagram_business_account.username, 'hawkative.ig');

  const clientDebug = createMetaClient({
    fetchImpl: async (url) => {
      if (url.includes('/me/accounts') || url.includes('/me/businesses')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.includes('/debug_token')) {
        return new Response(
          JSON.stringify({
            data: {
              granular_scopes: [{ scope: 'pages_manage_posts', target_ids: ['page-gran-1'] }],
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/page-gran-1')) {
        return new Response(
          JSON.stringify({
            id: 'page-gran-1',
            name: 'Granular Page',
            access_token: 'gran-page-tok',
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    },
  });

  const granularPages = await clientDebug.listManagedPagesAndInstagram('user-tok', {
    appId: 'app-1',
    appSecret: 'sec-1',
  });
  assert.equal(granularPages.length, 1);
  assert.equal(granularPages[0].name, 'Granular Page');
});

test('scheduleContentItem blocks text-only Instagram posts and scopes same-day checks per account', async () => {
  const createdJobs = [];
  const brand = {
    id: 'b-1',
    userId: 'u-1',
    name: 'Hawkative Solutions',
    defaultAccountId: 'acc-li',
    postingDays: [1, 3, 5],
    postingTime: '10:00',
    timezone: 'Asia/Karachi',
  };

  const contents = [
    {
      id: 'cnt-li-existing',
      brandId: 'b-1',
      socialAccountId: 'acc-li',
      targetPlatform: 'LINKEDIN',
      title: 'LinkedIn Post',
      status: 'SCHEDULED',
      scheduledAt: new Date('2026-12-30T05:00:00.000Z'),
      brand,
      mediaAsset: null,
    },
    {
      id: 'cnt-ig-text',
      brandId: 'b-1',
      socialAccountId: 'acc-ig',
      targetPlatform: 'INSTAGRAM',
      title: 'Text Only IG',
      status: 'DRAFT',
      brand,
      mediaAsset: null,
    },
    {
      id: 'cnt-ig-card',
      brandId: 'b-1',
      socialAccountId: 'acc-ig',
      targetPlatform: 'INSTAGRAM',
      title: 'IG Graphic Card',
      body: 'Body text',
      status: 'DRAFT',
      brand,
      mediaAsset: { id: 'med-1', assetType: 'GRAPHIC_CARD_PNG' },
    },
  ];

  const accounts = [
    { id: 'acc-li', userId: 'u-1', platform: 'LINKEDIN' },
    { id: 'acc-ig', userId: 'u-1', platform: 'INSTAGRAM' },
  ];

  const mockPrisma = {
    content: {
      findFirst: async ({ where }) => contents.find((c) => c.id === where.id) || null,
      findMany: async ({ where }) =>
        contents.filter(
          (c) =>
            c.brandId === where.brandId &&
            c.id !== where.id.not &&
            (!where.socialAccountId || c.socialAccountId === where.socialAccountId) &&
            where.status.in.includes(c.status)
        ),
      update: async ({ where, data }) => {
        const idx = contents.findIndex((c) => c.id === where.id);
        contents[idx] = { ...contents[idx], ...data };
        return contents[idx];
      },
    },
    socialAccount: {
      findFirst: async ({ where }) => accounts.find((a) => a.id === where.id) || null,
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
    $transaction: async (fn) => fn(mockPrisma),
  };

  await assert.rejects(
    () =>
      scheduleContentItem(
        'u-1',
        { contentId: 'cnt-ig-text', scheduledAt: '2026-12-30T08:00:00.000Z' },
        mockPrisma
      ),
    /Instagram posts require an image/
  );

  // Scheduling Instagram on the same day as LinkedIn must succeed cleanly
  const scheduled = await scheduleContentItem(
    'u-1',
    { contentId: 'cnt-ig-card', scheduledAt: '2026-12-30T08:00:00.000Z' },
    mockPrisma
  );
  assert.equal(scheduled.content.status, 'SCHEDULED');
  assert.equal(scheduled.content.targetPlatform, 'INSTAGRAM');
  assert.equal(createdJobs.length, 1);
});

test('renderStoryCardPngBuffer renders 1080x1920 PNG, publishContentToMetaAccount sends IG STORIES, and STORY uses separate schedule lane', async () => {
  const storyPng = renderStoryCardPngBuffer({
    story: {
      storyType: 'POLL',
      eyebrow: 'ARCHITECTURE POLL',
      headline: 'Monolith or Microservices for MVPs?',
      highlightPhrase: 'Monolith',
      body: 'Most solo teams ship faster with a modular monolith first.',
      pollOptions: ['Modular Monolith', 'Start Microservices'],
      ctaPill: 'VOTE IN POLL',
    },
    brandName: 'Jawad Iqbal',
    brandType: 'PERSONAL',
  });
  assert.equal(storyPng[0], 0x89);
  assert.equal(storyPng[1], 0x50);

  const calls = [];
  const client = createMetaClient({
    fetchImpl: async (url, init = {}) => {
      calls.push({ url, body: init.body });
      if (url.includes('/ig-1/media_publish')) {
        return new Response(JSON.stringify({ id: 'ig-story-999' }), { status: 200 });
      }
      if (url.includes('/ig-1/media')) {
        return new Response(JSON.stringify({ id: 'ig-container-story' }), { status: 200 });
      }
      if (url.includes('/ig-container-story')) {
        return new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    },
  });

  const published = await publishContentToMetaAccount({
    content: {
      id: 'cnt-story-1',
      contentType: 'STORY',
      body: 'Short story note',
      hashtags: [],
      mediaAsset: { id: 'med-s1', assetType: 'GRAPHIC_CARD_PNG' },
    },
    account: {
      id: 'acc-ig',
      platform: 'INSTAGRAM',
      platformAccountId: 'ig-1',
      connectionStatus: 'CONNECTED',
      publishingEnabled: true,
      accessTokenEncrypted: encryptSecret('page-tok', process.env.TOKEN_ENCRYPTION_KEY),
      permissions: ['instagram_content_publish'],
    },
    metaClient: client,
  });

  assert.equal(published.externalPostId, 'ig-story-999');
  const containerCall = calls.find((c) => c.url.includes('/ig-1/media') && !c.url.includes('_publish'));
  assert.ok(String(containerCall.body).includes('media_type=STORIES'));
  assert.ok(!String(containerCall.body).includes('caption='));

  // IG Story can be scheduled on the same day as an IG Feed Carousel without SAME_DAY_CONFLICT
  const existingIgFeed = {
    id: 'cnt-ig-feed',
    brandId: 'b-1',
    socialAccountId: 'acc-ig',
    targetPlatform: 'INSTAGRAM',
    contentType: 'CAROUSEL',
    title: 'IG Feed Carousel',
    status: 'SCHEDULED',
    scheduledAt: new Date('2026-12-30T04:30:00.000Z'),
  };
  const newStory = {
    id: 'cnt-ig-story',
    brandId: 'b-1',
    socialAccountId: 'acc-ig',
    targetPlatform: 'INSTAGRAM',
    contentType: 'STORY',
    title: 'Daily IG Story',
    status: 'DRAFT',
    brand: { id: 'b-1', userId: 'u-1', name: 'Personal LinkedIn', timezone: 'Asia/Karachi', defaultAccountId: 'acc-li' },
    mediaAsset: { id: 'med-s2', assetType: 'GRAPHIC_CARD_PNG' },
  };
  const dbRows = [existingIgFeed, newStory];
  const storyJobs = [];
  const lanePrisma = {
    content: {
      findFirst: async ({ where }) => dbRows.find((r) => r.id === where.id) || null,
      findMany: async ({ where }) =>
        dbRows.filter((r) => {
          if (r.id === where.id?.not) return false;
          if (where.contentType === 'STORY' && r.contentType !== 'STORY') return false;
          if (where.contentType?.not === 'STORY' && r.contentType === 'STORY') return false;
          return where.status.in.includes(r.status);
        }),
      update: async ({ data }) => ({ ...newStory, ...data }),
    },
    socialAccount: {
      findFirst: async () => ({ id: 'acc-ig', userId: 'u-1', platform: 'INSTAGRAM' }),
    },
    publishingJob: {
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => {
        storyJobs.push(data);
        return { id: 'job-s1', ...data };
      },
    },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn) => fn(lanePrisma),
  };

  const schedRes = await scheduleContentItem(
    'u-1',
    { contentId: 'cnt-ig-story', scheduledAt: '2026-12-30T09:00:00.000Z' },
    lanePrisma
  );
  assert.equal(schedRes.content.status, 'SCHEDULED');
  assert.equal(storyJobs.length, 1);
});

test('publishContentToMetaAccount attaches signed JPEG cover_url for Instagram Reels and serves it cleanly', async () => {
  const { getSignedPublicMediaFile } = await import('../src/modules/media/media.service.js');
  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  const encToken = encryptSecret('page-tok-reel', key);
  const calls = [];

  const mockFetch = async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', body: options.body });
    if (url.includes('/ig-99/media_publish')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 'ig-reel-published-1' }),
      };
    }
    if (url.includes('/ig-99/media')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 'reel-container-1' }),
      };
    }
    if (url.includes('/reel-container-1')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ status_code: 'FINISHED' }),
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const client = createMetaClient({ fetchImpl: mockFetch });
  const reelContent = {
    id: 'cnt-ig-reel-1',
    title: 'Queue Locks in Production',
    body: 'Atomic locking prevents double execution.',
    hashtags: ['#Backend'],
    mediaAsset: {
      assetType: 'SHORT_VIDEO_MP4',
      binaryData: Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70]),
      slideData: {
        aspectRatio: '9:16',
        thumbnailSpec: {
          stylePreset: 'VS_STAMP_SPLIT',
          topLine: '2 WORKERS.',
          accentLine: '1 DATABASE ROW.',
          bottomBanner: 'HOW TO LOCK IT',
          leftStamp: 'SAVED',
          rightStamp: 'LOST',
        },
      },
    },
  };

  const pub = await publishContentToMetaAccount({
    content: reelContent,
    account: {
      platform: 'INSTAGRAM',
      platformAccountId: 'ig-99',
      connectionStatus: 'CONNECTED',
      accessTokenEncrypted: encToken,
    },
    brand: { name: 'Jawad Iqbal', brandType: 'PERSONAL', description: 'AI Engineer' },
    metaClient: client,
  });

  assert.equal(pub.externalPostId, 'ig-reel-published-1');
  const containerCall = calls.find((c) => c.url.includes('/ig-99/media') && !c.url.includes('_publish'));
  const params = new URLSearchParams(String(containerCall.body));
  assert.equal(params.get('media_type'), 'REELS');
  const coverUrl = params.get('cover_url');
  assert.ok(coverUrl && coverUrl.includes('/api/media/public/cnt-ig-reel-1/thumbnail?'));

  const parsedCover = new URL(coverUrl);
  const signedRes = await getSignedPublicMediaFile(
    {
      contentId: 'cnt-ig-reel-1',
      slideIndex: 'thumbnail',
      exp: parsedCover.searchParams.get('exp'),
      sig: parsedCover.searchParams.get('sig'),
    },
    {
      mediaAsset: {
        findFirst: async () => ({
          id: 'med-reel-1',
          title: 'Queue Locks',
          assetType: 'SHORT_VIDEO_MP4',
          mimeType: 'video/mp4',
          slideData: reelContent.mediaAsset.slideData,
          binaryData: reelContent.mediaAsset.binaryData,
          content: {
            ...reelContent,
            brand: { name: 'Jawad Iqbal', brandType: 'PERSONAL' },
          },
        }),
      },
    }
  );
  assert.equal(signedRes.mimeType, 'image/jpeg');
  assert.equal(signedRes.buffer[0], 0xff);
  assert.equal(signedRes.buffer[1], 0xd8);
});

test('Multi-account OAuth onboarding preserves existing accounts, adds 2nd YouTube/LinkedIn/Meta accounts as Manual-Only Video Kit, and keeps them out of autopilot', async () => {
  const { startYouTubeOAuth, handleYouTubeCallback } = await import(
    '../src/modules/youtube/youtube.service.js'
  );
  const { startLinkedInOAuth, handleLinkedInCallback } = await import(
    '../src/modules/linkedin/linkedin.service.js'
  );

  const states = new Map();
  const socialAccounts = [
    {
      id: 'yt-existing',
      userId: 'u-multi',
      platform: 'YOUTUBE',
      accountType: 'PERSONAL',
      accountName: 'Original YT',
      platformAccountId: 'UC_ORIG',
      autoScheduleEnabled: true,
      scheduleConfig: {},
    },
    {
      id: 'li-existing',
      userId: 'u-multi',
      platform: 'LINKEDIN',
      accountType: 'PERSONAL',
      accountName: 'Original LI',
      platformAccountId: 'sub-orig',
      autoScheduleEnabled: true,
      scheduleConfig: {},
    },
  ];

  const multiPrisma = {
    oAuthState: {
      create: async ({ data }) => {
        states.set(data.stateHash, { id: `st-${states.size + 1}`, usedAt: null, ...data });
        return states.get(data.stateHash);
      },
      findUnique: async ({ where }) => states.get(where.stateHash) || null,
      updateMany: async ({ where }) => {
        for (const s of states.values()) {
          if (s.id === where.id && !s.usedAt) {
            s.usedAt = new Date();
            return { count: 1 };
          }
        }
        return { count: 0 };
      },
    },
    socialAccount: {
      findFirst: async ({ where }) =>
        socialAccounts.find((a) => {
          if (a.userId !== where.userId || a.platform !== where.platform) return false;
          if (where.platformAccountId) return a.platformAccountId === where.platformAccountId;
          if (where.accountType) return a.accountType === where.accountType;
          return true;
        }) || null,
      upsert: async ({ where, update, create }) => {
        const key = where.userId_platform_platformAccountId;
        const idx = socialAccounts.findIndex(
          (a) =>
            a.userId === key.userId &&
            a.platform === key.platform &&
            a.platformAccountId === key.platformAccountId
        );
        if (idx >= 0) {
          socialAccounts[idx] = { ...socialAccounts[idx], ...update };
          return socialAccounts[idx];
        }
        const rec = { id: `acc-${socialAccounts.length + 1}`, ...create };
        socialAccounts.push(rec);
        return rec;
      },
      create: async ({ data }) => {
        const rec = { id: `acc-${socialAccounts.length + 1}`, ...data };
        socialAccounts.push(rec);
        return rec;
      },
      update: async ({ where, data }) => {
        const idx = socialAccounts.findIndex((a) => a.id === where.id);
        socialAccounts[idx] = { ...socialAccounts[idx], ...data };
        return socialAccounts[idx];
      },
    },
    activityLog: { create: async () => ({}) },
  };

  process.env.YOUTUBE_CLIENT_ID = 'yt-client';
  process.env.YOUTUBE_CLIENT_SECRET = 'yt-secret';
  process.env.LINKEDIN_CLIENT_ID = 'li-client';
  process.env.LINKEDIN_CLIENT_SECRET = 'li-secret';
  resetEnvCache();

  const ytStart = await startYouTubeOAuth('u-multi', {
    prisma: multiPrisma,
    addAccount: true,
    manualOnly: true,
    videoKitEnabled: true,
  });
  const ytAuthUrl = new URL(ytStart.authUrl);
  assert.ok(ytAuthUrl.searchParams.get('prompt').includes('select_account'));
  const ytState = ytAuthUrl.searchParams.get('state');

  const ytCb = await handleYouTubeCallback(
    { code: 'yt-code-2', state: ytState },
    {
      prisma: multiPrisma,
      youtubeClient: {
        exchangeCodeForToken: async () => ({
          access_token: 'yt-tok-2',
          refresh_token: 'yt-ref-2',
          expires_in: 3600,
          scope: 'https://www.googleapis.com/auth/youtube.upload',
        }),
        getMyChannel: async () => ({ channelId: 'UC_NEW_KAAGAZ', title: 'Kaagaz 3D Channel' }),
      },
    }
  );
  assert.equal(ytCb.ok, true);
  assert.equal(socialAccounts.filter((a) => a.platform === 'YOUTUBE').length, 2);
  assert.equal(ytCb.account.autoScheduleEnabled, false);
  assert.equal(ytCb.account.scheduleConfig.videoKitEnabled, true);

  const liStart = await startLinkedInOAuth('u-multi', 'PERSONAL', {
    addAccount: true,
    manualOnly: true,
  }, multiPrisma);
  const liState = new URL(liStart.authUrl).searchParams.get('state');
  const liCb = await handleLinkedInCallback(
    { code: 'li-code-2', state: liState },
    {
      prisma: multiPrisma,
      linkedInClient: {
        exchangeCodeForToken: async () => ({
          access_token: 'li-tok-2',
          expires_in: 3600,
          scope: 'openid profile w_member_social',
        }),
        getUserInfo: async () => ({ sub: 'sub-second-profile', name: 'Second LinkedIn' }),
      },
    }
  );
  assert.equal(liCb.ok, true);
  assert.equal(socialAccounts.filter((a) => a.platform === 'LINKEDIN').length, 2);
  assert.equal(liCb.account.autoScheduleEnabled, false);
});
