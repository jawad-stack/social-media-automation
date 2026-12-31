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
