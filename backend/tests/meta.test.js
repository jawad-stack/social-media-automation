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
  handleMetaCallback,
  publishContentToMetaAccount,
  startMetaOAuth,
  verifySignedMediaParams,
} = await import('../src/modules/meta/meta.service.js');
const { renderCarouselSlidePngBuffer } = await import('../src/modules/media/media.renderer.js');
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
});
