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
process.env.TIKTOK_CLIENT_KEY = 'tt-key-123';
process.env.TIKTOK_CLIENT_SECRET = 'tt-secret-456';
process.env.TIKTOK_REDIRECT_URI = 'http://localhost:5000/api/tiktok/callback';

const { resetEnvCache } = await import('../src/config/env.js');
resetEnvCache();

const { encryptSecret, sha256Hex } = await import('../src/utils/crypto.js');
const { buildTikTokAuthorizationUrl, createTikTokClient } = await import(
  '../src/modules/tiktok/tiktok.client.js'
);
const {
  getTikTokReadinessStatus,
  handleTikTokCallback,
  publishContentToTikTokAccount,
  startTikTokOAuth,
} = await import('../src/modules/tiktok/tiktok.service.js');
const { scheduleContentItem } = await import('../src/modules/scheduler/scheduler.service.js');
const { createApp } = await import('../src/app.js');

test('TikTok OAuth PKCE start and callback connect creator account cleanly', async () => {
  const readiness = getTikTokReadinessStatus();
  assert.equal(readiness.configured, true);

  let savedOAuthState = null;
  let upsertedAccount = null;

  const mockPrisma = {
    oAuthState: {
      create: async ({ data }) => {
        savedOAuthState = { id: 'tt-st-1', usedAt: null, ...data };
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
        upsertedAccount = { id: 'acc-tt-1', ...create };
        return upsertedAccount;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const started = await startTikTokOAuth('u-1', { prisma: mockPrisma });
  const parsedUrl = new URL(started.authUrl);
  assert.equal(parsedUrl.searchParams.get('client_key'), 'tt-key-123');
  assert.equal(parsedUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(savedOAuthState.codeVerifierEncrypted);

  const rawState = parsedUrl.searchParams.get('state');
  assert.equal(sha256Hex(rawState), savedOAuthState.stateHash);

  const mockClient = {
    exchangeCodeForToken: async ({ codeVerifier }) => {
      assert.ok(codeVerifier && codeVerifier.length > 20);
      return {
        open_id: 'tt-open-99',
        access_token: 'tt-access-abc',
        refresh_token: 'tt-refresh-xyz',
        expires_in: 86400,
        refresh_expires_in: 31536000,
        scope: 'user.info.basic,video.upload,video.publish',
      };
    },
    getUserInfo: async () => ({
      open_id: 'tt-open-99',
      username: 'jawadiqbal362',
      display_name: 'Jawad Iqbal',
    }),
    queryCreatorInfo: async () => ({
      privacy_level_options: ['SELF_ONLY'],
    }),
  };

  const cb = await handleTikTokCallback(
    { code: 'auth-code-1', state: rawState },
    { prisma: mockPrisma, tiktokClient: mockClient }
  );

  assert.equal(cb.ok, true);
  assert.equal(cb.account.platform, 'TIKTOK');
  assert.equal(cb.account.accountName, '@jawadiqbal362');
  assert.equal(cb.account.publishingEnabled, true);

  // Verify real client omits `username` (which requires user.info.profile) unless explicitly granted
  let requestedFields = '';
  const basicClient = createTikTokClient({
    fetchImpl: async (url) => {
      requestedFields = new URL(url).searchParams.get('fields') || '';
      return new Response(
        JSON.stringify({
          error: { code: 'ok' },
          data: { user: { open_id: 'o1', display_name: 'Jawad' } },
        }),
        { status: 200 }
      );
    },
  });
  await basicClient.getUserInfo({ accessToken: 'tok', scopes: ['user.info.basic'] });
  assert.equal(requestedFields, 'open_id,union_id,avatar_url,display_name');
});

test('TikTok client publishes video MP4 via FILE_UPLOAD with creator privacy fallback and auto token refresh', async () => {
  const calls = [];
  const client = createTikTokClient({
    fetchImpl: async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', headers: init.headers, body: init.body });
      if (url.includes('/oauth/token/')) {
        return new Response(
          JSON.stringify({
            access_token: 'tt-fresh-token',
            refresh_token: 'tt-fresh-refresh',
            expires_in: 86400,
          }),
          { status: 200 }
        );
      }
      if (url.includes('/creator_info/query/')) {
        return new Response(
          JSON.stringify({ error: { code: 'ok' }, data: { privacy_level_options: ['SELF_ONLY'] } }),
          { status: 200 }
        );
      }
      if (url.includes('/post/publish/video/init/')) {
        return new Response(
          JSON.stringify({
            error: { code: 'ok' },
            data: {
              publish_id: 'v_pub_file~777',
              upload_url: 'https://open-upload.tiktokapis.com/upload/part1',
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('open-upload.tiktokapis.com')) {
        return new Response('', { status: 201 });
      }
      if (url.includes('/status/fetch/')) {
        return new Response(
          JSON.stringify({ error: { code: 'ok' }, data: { status: 'PUBLISH_COMPLETE' } }),
          { status: 200 }
        );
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

  const published = await publishContentToTikTokAccount({
    content: {
      id: 'cnt-tt-1',
      body: 'Automating production AI pipelines.',
      hashtags: ['#AI', '#NodeJS'],
      mediaAsset: {
        id: 'med-tt-1',
        assetType: 'SHORT_VIDEO_MP4',
        binaryData: Buffer.alloc(6000, 0x22),
        slideData: { renderStatus: 'READY' },
      },
    },
    account: {
      id: 'acc-tt-1',
      platform: 'TIKTOK',
      connectionStatus: 'CONNECTED',
      tokenExpiresAt: new Date(Date.now() - 60_000), // expired -> triggers refresh
      accessTokenEncrypted: encryptSecret('old-tok', process.env.TOKEN_ENCRYPTION_KEY),
      refreshTokenEncrypted: encryptSecret('old-ref', process.env.TOKEN_ENCRYPTION_KEY),
      permissions: ['user.info.basic', 'video.upload', 'video.publish'],
    },
    prisma: mockPrisma,
    tiktokClient: client,
  });

  assert.ok(updatedToken, 'Expected expired TikTok token to refresh cleanly');
  assert.equal(published.externalPostId, 'v_pub_file~777');
  assert.equal(published.privacyLevel, 'SELF_ONLY');
  const putCall = calls.find((c) => c.method === 'PUT');
  assert.ok(putCall && putCall.headers['Content-Range'] === 'bytes 0-5999/6000');
});

test('publishContentToTikTokAccount falls back from PUBLIC_TO_EVERYONE to SELF_ONLY and INBOX on unaudited client rejection', async () => {
  const initAttempts = [];
  const client = createTikTokClient({
    fetchImpl: async (url, init = {}) => {
      if (url.includes('/creator_info/query/')) {
        return new Response(
          JSON.stringify({
            error: { code: 'ok' },
            data: { privacy_level_options: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'] },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/post/publish/video/init/')) {
        const body = JSON.parse(init.body || '{}');
        initAttempts.push({ mode: 'DIRECT', privacy: body?.post_info?.privacy_level });
        return new Response(
          JSON.stringify({
            error: {
              code: 'unaudited_client_can_only_post_to_private_accounts',
              message:
                'Please review our integration guidelines at https://developers.tiktok.com/doc/content-sharing-guidelines/',
            },
          }),
          { status: 403 }
        );
      }
      if (url.includes('/post/publish/inbox/video/init/')) {
        initAttempts.push({ mode: 'INBOX' });
        return new Response(
          JSON.stringify({
            error: { code: 'ok' },
            data: { publish_id: 'v_inbox~888', upload_url: 'https://upload.tiktokapis.com/inbox' },
          }),
          { status: 200 }
        );
      }
      if (url.includes('upload.tiktokapis.com/inbox')) {
        return new Response(null, { status: 201 });
      }
      if (url.includes('/status/fetch/')) {
        return new Response(
          JSON.stringify({ error: { code: 'ok' }, data: { status: 'SEND_TO_USER_INBOX' } }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 200 });
    },
  });

  const published = await publishContentToTikTokAccount({
    content: {
      id: 'cnt-tt-fallback',
      body: 'Testing unaudited sandbox fallback cleanly.',
      hashtags: ['#AI'],
      mediaAsset: {
        id: 'med-tt-fallback',
        assetType: 'SHORT_VIDEO_MP4',
        binaryData: Buffer.alloc(5000, 0x33),
        slideData: { renderStatus: 'READY' },
      },
    },
    account: {
      id: 'acc-tt-fallback',
      platform: 'TIKTOK',
      connectionStatus: 'CONNECTED',
      tokenExpiresAt: new Date(Date.now() + 3600_000),
      accessTokenEncrypted: encryptSecret('tok-ok', process.env.TOKEN_ENCRYPTION_KEY),
      permissions: ['user.info.basic', 'video.upload', 'video.publish'],
    },
    prisma: {},
    tiktokClient: client,
  });

  assert.deepEqual(initAttempts, [
    { mode: 'DIRECT', privacy: 'PUBLIC_TO_EVERYONE' },
    { mode: 'DIRECT', privacy: 'SELF_ONLY' },
    { mode: 'INBOX' },
  ]);
  assert.equal(published.mode, 'INBOX');
  assert.equal(published.privacyLevel, 'INBOX_DRAFT');
  assert.equal(published.externalPostId, 'v_inbox~888');
});

test('TikTok verification routes serve text/plain across root, /api/, /api/media/, and /api/tiktok/ without auth', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const tokens = [
    '9WsMHbpDmSOlMeMj3B3VelVinSqVMBkv',
    'nUr9ovbYm7df8q5JvTJyXLWIWwJRLALV',
  ];
  for (const token of tokens) {
    for (const prefix of ['', '/api', '/api/media', '/api/tiktok']) {
      for (const suffix of ['', '/']) {
        const path = `${prefix}/tiktok${token}.txt${suffix}`;
        const res = await request(app)
          .get(path)
          .set('Origin', 'https://developers.tiktok.com');
        assert.equal(res.statusCode, 200, `Expected 200 for ${path}`);
        assert.equal(res.headers['access-control-allow-origin'], '*');
        assert.match(res.headers['content-type'] || '', /text\/plain/);
        assert.equal(res.text, `tiktok-developers-site-verification=${token}`);
      }
    }
  }
});

test('TikTok routes enforce authentication and scheduler blocks non-video TikTok posts', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const statusRes = await request(app).get('/api/tiktok/status');
  assert.equal(statusRes.statusCode, 401);

  const mockPrisma = {
    content: {
      findFirst: async () => ({
        id: 'cnt-img',
        brandId: 'b-1',
        socialAccountId: 'acc-tt',
        targetPlatform: 'TIKTOK',
        status: 'DRAFT',
        brand: { id: 'b-1', userId: 'u-1', name: 'Personal', timezone: 'Asia/Karachi' },
        mediaAsset: { id: 'med-img', assetType: 'GRAPHIC_CARD_PNG' },
      }),
    },
    socialAccount: {
      findFirst: async () => ({ id: 'acc-tt', userId: 'u-1', platform: 'TIKTOK' }),
    },
  };

  await assert.rejects(
    () =>
      scheduleContentItem(
        'u-1',
        { contentId: 'cnt-img', scheduledAt: '2027-01-05T10:00:00.000Z' },
        mockPrisma
      ),
    /TikTok posts require a Short Video/
  );
});
