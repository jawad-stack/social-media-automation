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
process.env.PUBLIC_API_BASE_URL = 'https://api.example.com';
process.env.GEMINI_API_KEY = 'test-gemini-key';

const { resetEnvCache, getEnv } = await import('../src/config/env.js');
resetEnvCache();

const { encryptSecret } = await import('../src/utils/crypto.js');
const { renderVideoSceneFramePng, renderShortVideoMp4Buffer } = await import(
  '../src/modules/media/video.renderer.js'
);
const {
  generateShortVideoPost,
  getMediaAssetFile,
  dispatchRemotionGithubWorkflow,
  getVideoJobPayload,
  completeVideoRenderCallback,
  failVideoRenderCallback,
} = await import('../src/modules/media/media.service.js');
const { createMetaClient } = await import('../src/modules/meta/meta.client.js');
const { publishContentToMetaAccount } = await import('../src/modules/meta/meta.service.js');
const { createLinkedInClient } = await import('../src/modules/linkedin/linkedin.client.js');
const { createApp } = await import('../src/app.js');

test('renderVideoSceneFramePng renders a valid vertical PNG frame', () => {
  const png = renderVideoSceneFramePng({
    frameType: 'cover',
    eyebrow: 'ENGINEERING REEL',
    headline: 'Stop Blocking Event Loops in Node.js',
    highlightPhrase: 'Event Loops',
    bodyText: 'Three practical production rules for predictable API latency.',
    stepIndex: 0,
    totalSteps: 5,
    brandName: 'Jawad Iqbal',
    brandType: 'PERSONAL',
  });
  assert.ok(Buffer.isBuffer(png));
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.ok(png.length > 5000);
});

test('renderShortVideoMp4Buffer renders a real H.264/AAC MP4 using ffmpeg-static cleanly', async () => {
  const res = await renderShortVideoMp4Buffer({
    videoScript: {
      eyebrow: 'NODEJS TIPS',
      videoTitle: 'Keep Queues Idempotent',
      highlightPhrase: 'Idempotent',
      subtitle: 'Practical reliability note.',
      hookVoiceover: 'Always lock queued jobs atomically.',
      scenes: [
        {
          badge: 'STEP 01',
          headline: 'Use atomic locks',
          highlightPhrase: 'atomic',
          keyPoint: 'Only one worker should claim a due job.',
          visualTheme: 'CODE_TERMINAL',
          visualAccent: 'CYAN',
          visualCodeOrStat: 'db.claimNext(jobId)',
          voiceover: 'Use atomic locks so workers never double-post.',
        },
        {
          badge: 'STEP 02',
          headline: 'Store external IDs',
          highlightPhrase: 'external IDs',
          keyPoint: 'Verify externalPostId before making an API call.',
          visualTheme: 'ARCHITECTURE_FLOW',
          visualAccent: 'EMERALD',
          visualCodeOrStat: 'Queue -> Lock -> Publish',
          voiceover: 'Store external IDs for full idempotency.',
        },
      ],
      outroCta: 'Follow for engineering notes',
      outroVoiceover: 'Follow for more practical engineering notes.',
    },
    brandName: 'Jawad Iqbal',
    brandType: 'PERSONAL',
    enableTts: false,
  });

  assert.ok(Buffer.isBuffer(res.buffer));
  assert.equal(res.sceneCount, 4);
  assert.ok(res.buffer.length > 10_000);
  // Standard ISO BMFF MP4 container contains 'ftyp' in header
  assert.equal(res.buffer.subarray(4, 8).toString('ascii'), 'ftyp');
});

test('generateShortVideoPost persists VIDEO Content and SHORT_VIDEO_MP4 MediaAsset', async () => {
  const createdRecords = { content: null, asset: null };
  const brand = {
    id: 'b-1',
    userId: 'u-1',
    name: 'Personal LinkedIn',
    description: 'Senior Software Engineer',
    brandType: 'PERSONAL',
    defaultAccountId: 'acc-ig',
    toneOfVoice: 'Authentic and practical.',
    targetAudience: 'Engineers',
    contentPillars: ['Backend Architecture'],
    topics: ['Node.js'],
    hashtags: ['#NodeJS'],
  };

  const mockPrisma = {
    brand: { findFirst: async () => brand },
    socialAccount: {
      findFirst: async () => ({ id: 'acc-ig', platform: 'INSTAGRAM' }),
    },
    content: {
      create: async ({ data }) => {
        createdRecords.content = { id: 'cnt-vid-1', ...data };
        return createdRecords.content;
      },
    },
    mediaAsset: {
      create: async ({ data }) => {
        createdRecords.asset = { id: 'med-vid-1', ...data };
        return createdRecords.asset;
      },
    },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn) => fn(mockPrisma),
  };

  const fakeAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Two Node.js Queue Habits',
          hook: 'Why reliable workers start with database locks.',
          body: 'Here are two practical habits that keep background publishing workers deterministic and resilient under retries in production.',
          hashtags: ['#NodeJS', '#Backend'],
          contentPillar: 'Backend Architecture',
          eyebrow: 'BACKEND TIPS',
          videoTitle: 'Two Queue Habits That Save Incidents',
          highlightPhrase: 'Save Incidents',
          subtitle: 'Reliable background jobs in Node.js.',
          hookVoiceover: 'Two queue habits prevent duplicate worker posts.',
          scenes: [
            {
              badge: 'STEP 01',
              headline: 'Atomic claim updates',
              highlightPhrase: 'Atomic',
              keyPoint: 'Claim PENDING jobs in one conditional SQL update.',
              voiceover: 'Claim pending jobs atomically inside one query.',
            },
            {
              badge: 'STEP 02',
              headline: 'Idempotent external checks',
              highlightPhrase: 'Idempotent',
              keyPoint: 'Skip external API calls when externalPostId exists.',
              voiceover: 'Check external post IDs before publishing again.',
            },
          ],
          outroCta: 'Follow for backend notes',
          outroVoiceover: 'Follow for more backend notes.',
          reasoning: 'Concise technical Reel.',
        }),
      }),
    },
  };

  const res = await generateShortVideoPost(
    'u-1',
    { brandId: 'b-1', socialAccountId: 'acc-ig', sceneCount: 3, enableTts: false },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      execFileAsync: async (_bin, args) => {
        const outFile = args[args.length - 1];
        const fs = await import('node:fs/promises');
        await fs.writeFile(outFile, Buffer.from('00000018ftypmp42mockvideo', 'utf8'));
      },
    }
  );

  assert.equal(res.item.contentType, 'VIDEO');
  assert.equal(res.item.targetPlatform, 'INSTAGRAM');
  assert.equal(res.item.mediaAsset.assetType, 'SHORT_VIDEO_MP4');
  assert.equal(res.item.mediaAsset.mimeType, 'video/mp4');
  assert.equal(createdRecords.asset.slideData.sceneCount, 3);
});

test('Meta & LinkedIn clients support Reels/Video publishing cleanly', async () => {
  const calls = [];
  const mockMetaClient = createMetaClient({
    fetchImpl: async (url, opts = {}) => {
      calls.push({ url, method: opts.method || 'GET', body: opts.body });
      if (url.includes('/page-1/videos')) {
        return new Response(JSON.stringify({ id: 'fb-vid-99' }), { status: 200 });
      }
      if (url.includes('/ig-1/media_publish')) {
        return new Response(JSON.stringify({ id: 'ig-reel-77' }), { status: 200 });
      }
      if (url.includes('/ig-1/media')) {
        return new Response(JSON.stringify({ id: 'ctr-reel-1' }), { status: 200 });
      }
      if (url.includes('/ctr-reel-1')) {
        return new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    },
  });

  const encToken = encryptSecret('page-tok', getEnv().TOKEN_ENCRYPTION_KEY);
  const videoContent = {
    id: 'cnt-v1',
    title: 'My Reel',
    body: 'Watch this engineering breakdown.',
    hashtags: ['#Tech'],
    mediaAsset: {
      assetType: 'SHORT_VIDEO_MP4',
      mimeType: 'video/mp4',
      binaryData: Buffer.from('mp4-bytes'),
    },
  };

  const fbRes = await publishContentToMetaAccount({
    content: videoContent,
    account: {
      platform: 'FACEBOOK',
      platformAccountId: 'page-1',
      connectionStatus: 'CONNECTED',
      accessTokenEncrypted: encToken,
    },
    brand: { name: 'Jawad Iqbal Official' },
    metaClient: mockMetaClient,
  });
  assert.equal(fbRes.externalPostId, 'fb-vid-99');

  const igRes = await publishContentToMetaAccount({
    content: videoContent,
    account: {
      platform: 'INSTAGRAM',
      platformAccountId: 'ig-1',
      connectionStatus: 'CONNECTED',
      accessTokenEncrypted: encToken,
    },
    brand: { name: 'Jawad Iqbal' },
    metaClient: mockMetaClient,
  });
  assert.equal(igRes.externalPostId, 'ig-reel-77');
  const igCreateCall = calls.find((c) => c.url.includes('/ig-1/media') && !c.url.includes('publish'));
  assert.ok(String(igCreateCall.body).includes('media_type=REELS'));

  const liCalls = [];
  const liClient = createLinkedInClient({
    fetchImpl: async (url, opts = {}) => {
      liCalls.push({ url, method: opts.method || 'GET' });
      if (url.includes('videos?action=initializeUpload')) {
        return new Response(
          JSON.stringify({
            value: {
              video: 'urn:li:video:12345',
              uploadToken: 'tok-1',
              uploadInstructions: [
                { uploadUrl: 'https://upload.linkedin.test/part1', firstByte: 0, lastByte: 3 },
              ],
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('upload.linkedin.test')) {
        return new Response('', { status: 200, headers: { etag: '"etag-1"' } });
      }
      if (url.includes('videos?action=finalizeUpload')) {
        return new Response('{}', { status: 200 });
      }
      if (url.includes('/rest/videos/')) {
        return new Response(JSON.stringify({ status: 'AVAILABLE' }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    },
  });

  const videoUrn = await liClient.uploadVideoAsset({
    accessToken: 'li-tok',
    ownerUrn: 'urn:li:person:123',
    buffer: Buffer.from('abcd'),
  });
  assert.equal(videoUrn, 'urn:li:video:12345');
  assert.equal(liCalls.length, 4);
});

test('Video generate and auto-schedule routes enforce authentication', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const vRes = await request(app).post('/api/media/video/generate').send({ brandId: 'b-1' });
  assert.equal(vRes.statusCode, 401);

  const aRes = await request(app)
    .patch('/api/accounts/acc-1/auto-schedule')
    .send({ autoScheduleEnabled: false });
  assert.equal(aRes.statusCode, 401);
});

test('generateShortVideoPost async mode returns RENDERING immediately and resolves cleanly', async () => {
  let assetRecord = null;
  const mockPrisma = {
    brand: {
      findFirst: async () => ({
        id: 'b-1',
        userId: 'u-1',
        name: 'Personal LinkedIn',
        description: 'Senior Software Engineer',
        brandType: 'PERSONAL',
        defaultAccountId: 'acc-ig',
        toneOfVoice: 'Authentic',
        targetAudience: 'Engineers',
        contentPillars: ['Backend'],
        topics: ['Node.js'],
        hashtags: ['#NodeJS'],
      }),
    },
    socialAccount: {
      findFirst: async () => ({ id: 'acc-ig', platform: 'INSTAGRAM' }),
    },
    content: {
      create: async ({ data }) => ({ id: 'cnt-async-1', ...data }),
    },
    mediaAsset: {
      create: async ({ data }) => {
        assetRecord = { id: 'med-async-1', ...data };
        return assetRecord;
      },
      update: async ({ data }) => {
        assetRecord = { ...assetRecord, ...data };
        return assetRecord;
      },
      findFirst: async () => ({ ...assetRecord }),
    },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn) => fn(mockPrisma),
  };

  const fakeAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Async Queue Pattern',
          hook: 'Background video rendering avoids proxy timeouts.',
          body: 'Long media renders should return 202 Accepted cleanly and let workers persist the finished asset asynchronously.',
          hashtags: ['#NodeJS', '#Architecture'],
          contentPillar: 'Backend',
          eyebrow: 'ARCHITECTURE',
          videoTitle: 'Never Block HTTP on Media',
          highlightPhrase: 'Media',
          subtitle: 'Return 202 Accepted and poll cleanly.',
          hookVoiceover: 'Never block reverse proxies on slow renders.',
          scenes: [
            {
              badge: 'STEP 01',
              headline: 'Return 202 immediately',
              highlightPhrase: '202',
              keyPoint: 'Persist the storyboard first and enqueue background encoding.',
              visualTheme: 'AUTOMATION_PIPELINE',
              visualAccent: 'CYAN',
              visualCodeOrStat: 'POST -> 202 -> Poll',
              voiceover: 'Persist the storyboard first and return 202 immediately.',
            },
            {
              badge: 'STEP 02',
              headline: 'Poll asset status',
              highlightPhrase: 'Poll',
              keyPoint: 'Render cleanly in memory and notify client on READY.',
              visualTheme: 'GROWTH_METRICS',
              visualAccent: 'EMERALD',
              visualCodeOrStat: '0 proxy timeouts',
              voiceover: 'Poll status safely until rendering finishes cleanly.',
            },
          ],
          outroCta: 'Follow for architecture patterns',
          outroVoiceover: 'Follow for more architecture patterns.',
          reasoning: 'Async render test.',
        }),
      }),
    },
  };

  const res = await generateShortVideoPost(
    'u-1',
    { brandId: 'b-1', socialAccountId: 'acc-ig', sceneCount: 4, enableTts: false, async: true },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      returnRenderPromise: true,
      execFileAsync: async (_bin, args) => {
        const outFile = args[args.length - 1];
        const fs = await import('node:fs/promises');
        await fs.writeFile(outFile, Buffer.from('00000018ftypmp42asyncmock', 'utf8'));
      },
    }
  );

  assert.equal(res.rendering, true);
  assert.equal(res.item.mediaAsset.slideData.renderStatus, 'RENDERING');
  assert.equal(res.item.mediaAsset.sizeBytes, 0);

  await assert.rejects(() => getMediaAssetFile('u-1', 'cnt-async-1', mockPrisma), {
    code: 'VIDEO_STILL_RENDERING',
    statusCode: 409,
  });

  await res.renderPromise;

  assert.equal(assetRecord.slideData.renderStatus, 'READY');
  assert.ok(assetRecord.sizeBytes > 10);
  const readyAsset = await getMediaAssetFile('u-1', 'cnt-async-1', mockPrisma);
  assert.equal(readyAsset.slideData.renderStatus, 'READY');
});

test('Remotion GitHub Actions dispatch, payload retrieval, callback completion, and worker auth work cleanly', async () => {
  const dispatchCalls = [];
  const dispatched = await dispatchRemotionGithubWorkflow(
    { contentId: 'cnt-rem-1' },
    {
      githubToken: 'ghp-test-token',
      fetchImpl: async (url, opts) => {
        dispatchCalls.push({ url, method: opts.method, body: opts.body });
        return new Response(null, { status: 204 });
      },
    }
  );
  assert.equal(dispatched.dispatched, true);
  assert.equal(dispatchCalls.length, 1);
  assert.ok(dispatchCalls[0].url.includes('/workflows/remotion-render.yml/dispatches'));

  let savedAsset = {
    id: 'med-rem-1',
    contentId: 'cnt-rem-1',
    assetType: 'SHORT_VIDEO_MP4',
    title: 'Remotion Reel',
    fileName: 'remotion-reel.mp4',
    mimeType: 'video/mp4',
    sizeBytes: 0,
    slideData: {
      eyebrow: 'AI ENGINEERING',
      videoTitle: 'Kinetic Remotion Test',
      scenes: [{ badge: 'STEP 01', headline: 'Lock jobs', keyPoint: 'Atomic DB claims', voiceover: 'Lock jobs.' }],
      enableTts: true,
      renderStatus: 'RENDERING',
      renderEngine: 'REMOTION_GH_ACTIONS',
    },
    binaryData: Buffer.alloc(0),
    content: {
      id: 'cnt-rem-1',
      brandId: 'b-1',
      brand: {
        id: 'b-1',
        userId: 'u-1',
        name: 'Personal LinkedIn',
        description: 'Senior Software Engineer',
        brandType: 'PERSONAL',
      },
    },
  };

  const mockPrisma = {
    content: {
      findFirst: async () => ({ ...savedAsset.content, mediaAsset: savedAsset }),
    },
    mediaAsset: {
      findFirst: async () => savedAsset,
      update: async ({ data }) => {
        savedAsset = { ...savedAsset, ...data };
        return savedAsset;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const jobPayload = await getVideoJobPayload('cnt-rem-1', mockPrisma);
  assert.equal(jobPayload.contentId, 'cnt-rem-1');
  assert.equal(jobPayload.brandName, 'Jawad Iqbal');
  assert.equal(jobPayload.enableTts, true);

  const mp4Buf = Buffer.concat([Buffer.from('00000018ftypmp42'), Buffer.alloc(5000, 1)]);
  const completed = await completeVideoRenderCallback(
    'cnt-rem-1',
    mp4Buf,
    { durationSec: 21, renderEngine: 'REMOTION_GH_ACTIONS' },
    mockPrisma
  );
  assert.equal(completed.sizeBytes, mp4Buf.length);
  assert.equal(completed.slideData.renderStatus, 'READY');
  assert.equal(completed.slideData.renderEngine, 'REMOTION_GH_ACTIONS');

  const failed = await failVideoRenderCallback('cnt-rem-1', 'Chromium timeout', mockPrisma);
  assert.equal(failed.slideData.renderStatus, 'FAILED');
  assert.equal(failed.slideData.renderError, 'Chromium timeout');

  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const unauthPayload = await request(app).get('/api/jobs/video-payload/cnt-rem-1');
  assert.equal(unauthPayload.statusCode, 401);
  const unauthCb = await request(app).post('/api/jobs/video-callback/cnt-rem-1').send(mp4Buf);
  assert.equal(unauthCb.statusCode, 401);
});

test('buildVideoScriptPrompt defaults to 35-55s animated storytelling beats for REMOTION when sceneCount is omitted', async () => {
  const { buildVideoScriptPrompt } = await import('../src/modules/ai/ai.prompts.js');
  const prompt = buildVideoScriptPrompt({
    brand: { name: 'Personal LinkedIn', contentPillars: ['AI'], topics: ['Node.js'] },
    targetDurationSec: 45,
    renderEngine: 'REMOTION',
  });
  assert.ok(prompt.includes('35-55 second animated storytelling'));
  assert.ok(prompt.includes('PROBLEM_CHAOS'));
  assert.ok(prompt.includes('exactly 7 rapid story & diagram beats'));
});

test('BANG_MOTION renderEngine propagates through generateShortVideoPost, job payload, and callback', async () => {
  const {
    generateShortVideoPost,
    getVideoJobPayload,
    completeVideoRenderCallback,
  } = await import('../src/modules/media/media.service.js');

  let updatedSlideData = null;
  const mockContent = {
    id: 'cnt-bm-1',
    brandId: 'b-bm-1',
    brand: {
      id: 'b-bm-1',
      userId: 'u-1',
      name: 'Personal LinkedIn',
      description: 'AI Systems Engineer',
      brandType: 'PERSONAL',
    },
  };
  let mockAsset = {
    id: 'med-bm-1',
    contentId: 'cnt-bm-1',
    assetType: 'SHORT_VIDEO_MP4',
    title: 'Bang Motion Test',
    fileName: 'bang-motion.mp4',
    mimeType: 'video/mp4',
    sizeBytes: 0,
    slideData: {},
    binaryData: Buffer.alloc(0),
  };

  const mockPrisma = {
    brand: {
      findFirst: async () => ({
        id: 'b-bm-1',
        userId: 'u-1',
        name: 'Personal LinkedIn',
        description: 'AI Systems Engineer',
        brandType: 'PERSONAL',
        contentPillars: ['AI Agents'],
        topics: ['Orchestration'],
        tone: 'Practical',
      }),
    },
    user: { findUnique: async () => ({ id: 'u-1', name: 'Jawad Iqbal' }) },
    content: {
      create: async ({ data }) => {
        if (data?.mediaAsset?.create?.slideData) {
          mockAsset.slideData = data.mediaAsset.create.slideData;
        }
        return { ...mockContent, ...data, mediaAsset: mockAsset };
      },
      findFirst: async () => ({ ...mockContent, mediaAsset: mockAsset }),
    },
    mediaAsset: {
      create: async ({ data }) => {
        mockAsset = { ...mockAsset, ...data };
        return mockAsset;
      },
      update: async ({ data }) => {
        mockAsset = { ...mockAsset, ...data };
        updatedSlideData = mockAsset.slideData;
        return mockAsset;
      },
      findFirst: async () => ({ ...mockAsset, content: mockContent }),
    },
    activityLog: { create: async () => ({}) },
    socialAccount: { findFirst: async () => null },
    $transaction: async (fn) => fn(mockPrisma),
  };

  const fakeAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Durable Queues',
          hook: 'Stop running heavy jobs in web handlers.',
          body: 'Move rendering to workers so API requests return immediately with 202 Accepted and keep memory flat.',
          hashtags: ['#Nodejs'],
          contentPillar: 'Backend Architecture',
          eyebrow: 'ARCHITECTURE',
          videoTitle: 'Stop blocking web threads',
          highlightPhrase: 'web threads',
          subtitle: 'Offload heavy media builds',
          hookVoiceover: 'Stop blocking web threads on every request.',
          scenes: [
            { badge: 'ISOLATE', headline: 'Dispatch to workers', keyPoint: 'Atomic worker handoff', voiceover: 'Dispatch heavy work cleanly to async runners.' },
            { badge: 'SCALE', headline: 'Zero RAM spikes', keyPoint: 'Keep API web dynos light', voiceover: 'Keep your main API lean and fast.' },
          ],
          outroCta: 'Follow for architecture breakdowns',
          outroVoiceover: 'Follow for more engineering breakdowns.',
          reasoning: 'Bang Motion dispatch verification.',
        }),
      }),
    },
  };

  const res = await generateShortVideoPost(
    'u-1',
    {
      brandId: 'b-bm-1',
      topic: 'Durable Background Queues',
      targetDurationSec: 30,
      renderEngine: 'BANG_MOTION',
      async: true,
    },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      githubToken: 'ghp_test_token',
      env: { GITHUB_REPO: 'test/repo' },
      fetchImpl: async () => new Response(null, { status: 204 }),
    }
  );

  assert.equal(res.rendering, true);
  assert.equal(res.renderEngine, 'BANG_MOTION_GH_ACTIONS');
  assert.equal(updatedSlideData.preferredEngine, 'BANG_MOTION');
  assert.equal(updatedSlideData.renderEngine, 'BANG_MOTION_GH_ACTIONS');

  const payload = await getVideoJobPayload('cnt-bm-1', mockPrisma);
  assert.equal(payload.renderEngine, 'BANG_MOTION');

  const mp4Buf = Buffer.concat([Buffer.from('00000018ftypmp42'), Buffer.alloc(4096, 2)]);
  const done = await completeVideoRenderCallback(
    'cnt-bm-1',
    mp4Buf,
    { durationSec: 18, renderEngine: 'BANG_MOTION_GH_ACTIONS' },
    mockPrisma
  );
  assert.equal(done.slideData.renderStatus, 'READY');
  assert.equal(done.slideData.renderEngine, 'BANG_MOTION_GH_ACTIONS');
  assert.equal(done.sizeBytes, mp4Buf.length);
});

test('Multi-destination publishContentToDestination and scheduleContentItem fan out across LinkedIn, Facebook, and Instagram cleanly', async () => {
  const { publishContentToDestination } = await import('../src/modules/content/content.service.js');
  const { scheduleContentItem } = await import('../src/modules/scheduler/scheduler.service.js');

  const accounts = [
    {
      id: 'acc-li',
      userId: 'u-1',
      platform: 'LINKEDIN',
      accountType: 'PERSONAL',
      accountName: 'Muhammad Jawad Iqbal',
      platformUrn: 'urn:li:person:abc',
      connectionStatus: 'CONNECTED',
      publishingEnabled: true,
      accessTokenEncrypted: encryptSecret('li-secret-token', getEnv().TOKEN_ENCRYPTION_KEY),
      permissions: ['w_member_social'],
    },
    {
      id: 'acc-fb',
      userId: 'u-1',
      platform: 'FACEBOOK',
      accountType: 'ORGANIZATION',
      accountName: 'Jawad Iqbal Official',
      platformAccountId: 'fb-page-1',
      connectionStatus: 'CONNECTED',
      publishingEnabled: true,
      accessTokenEncrypted: encryptSecret('fb-secret-token', getEnv().TOKEN_ENCRYPTION_KEY),
    },
    {
      id: 'acc-ig',
      userId: 'u-1',
      platform: 'INSTAGRAM',
      accountType: 'ORGANIZATION',
      accountName: '@jawadiqbal362',
      platformAccountId: 'ig-1',
      connectionStatus: 'CONNECTED',
      publishingEnabled: true,
      accessTokenEncrypted: encryptSecret('ig-secret-token', getEnv().TOKEN_ENCRYPTION_KEY),
    },
  ];

  const contentsStore = new Map([
    [
      'cnt-multi-1',
      {
        id: 'cnt-multi-1',
        brandId: 'b-1',
        socialAccountId: 'acc-li',
        targetPlatform: 'LINKEDIN',
        contentType: 'IMAGE',
        title: 'Multi-platform release',
        hook: 'One post, three channels.',
        body: 'Publish simultaneously across LinkedIn, Facebook, and Instagram.',
        hashtags: ['#AI', '#Engineering'],
        language: 'EN',
        status: 'DRAFT',
        brand: { id: 'b-1', userId: 'u-1', name: 'Personal LinkedIn', timezone: 'Asia/Karachi', postingDays: [1, 3, 5], postingTime: '09:00', defaultAccountId: 'acc-li' },
        socialAccount: accounts[0],
        mediaAsset: {
          id: 'med-1',
          contentId: 'cnt-multi-1',
          assetType: 'GRAPHIC_CARD_PNG',
          title: 'Card',
          fileName: 'card.png',
          mimeType: 'image/png',
          sizeBytes: 1200,
          binaryData: Buffer.alloc(1200, 9),
          externalUrn: null,
        },
      },
    ],
  ]);

  let cloneCounter = 1;
  const createdJobs = [];
  const mockPrisma = {
    socialAccount: {
      findMany: async ({ where }) =>
        accounts.filter((a) => where.id.in.includes(a.id) && a.userId === where.userId),
      findFirst: async ({ where }) => accounts.find((a) => a.id === where.id) || null,
    },
    content: {
      findFirst: async ({ where }) => {
        const c = contentsStore.get(where.id);
        return c ? { ...c, socialAccount: accounts.find((a) => a.id === c.socialAccountId) } : null;
      },
      findMany: async () => [],
      create: async ({ data }) => {
        cloneCounter += 1;
        const id = `cnt-multi-${cloneCounter}`;
        const row = {
          id,
          ...data,
          brand: contentsStore.get('cnt-multi-1').brand,
          socialAccount: accounts.find((a) => a.id === data.socialAccountId),
          mediaAsset: null,
        };
        contentsStore.set(id, row);
        return row;
      },
      update: async ({ where, data }) => {
        const existing = contentsStore.get(where.id);
        const updated = { ...existing, ...data };
        contentsStore.set(where.id, updated);
        return {
          ...updated,
          brand: existing.brand,
          socialAccount: accounts.find((a) => a.id === updated.socialAccountId),
          mediaAsset: existing.mediaAsset,
        };
      },
    },
    mediaAsset: {
      create: async ({ data }) => {
        const parent = contentsStore.get(data.contentId);
        const asset = { id: `med-${data.contentId}`, ...data };
        parent.mediaAsset = asset;
        return asset;
      },
      update: async ({ where, data }) => data,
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

  // 1. Multi-destination scheduling across all 3 platforms
  const futureSlot = new Date(Date.now() + 3600_000).toISOString();
  const schedRes = await scheduleContentItem(
    'u-1',
    {
      contentId: 'cnt-multi-1',
      scheduledAt: futureSlot,
      socialAccountIds: ['acc-li', 'acc-fb', 'acc-ig'],
    },
    mockPrisma
  );
  assert.equal(schedRes.results.length, 3);
  assert.equal(createdJobs.length, 3);
  assert.deepEqual(
    schedRes.results.map((r) => r.platform),
    ['LINKEDIN', 'FACEBOOK', 'INSTAGRAM']
  );

  // Reset primary status to test multi-destination immediate publishing
  contentsStore.get('cnt-multi-1').status = 'DRAFT';
  contentsStore.get('cnt-multi-1').externalPostId = null;

  const mockMetaClient = {
    publishToFacebookPage: async () => ({ id: 'fb-post-99', url: 'https://fb.com/99' }),
    publishToInstagram: async () => ({ id: 'ig-post-99', url: 'https://instagram.com/p/99' }),
  };
  const mockLiClient = {
    uploadImageAsset: async () => 'urn:li:image:99',
    createPost: async () => ({ id: 'urn:li:share:99' }),
  };

  const pubRes = await publishContentToDestination('u-1', 'cnt-multi-1', {
    prisma: mockPrisma,
    socialAccountIds: ['acc-li', 'acc-fb', 'acc-ig'],
    metaClient: mockMetaClient,
    linkedInClient: mockLiClient,
  });

  assert.equal(pubRes.results.length, 3);
  assert.ok(pubRes.results.every((r) => r.ok));
  assert.deepEqual(
    pubRes.results.map((r) => r.platform),
    ['LINKEDIN', 'FACEBOOK', 'INSTAGRAM']
  );
});

test('Bang Motion and Remotion templates use tightened caption and content vertical spacing', async () => {
  const { buildBangMotionHtml } = await import('../../remotion/src/bang-motion/buildHtml.mjs');
  const html = buildBangMotionHtml({
    brandName: 'Jawad Iqbal',
    brandType: 'PERSONAL',
    videoTitle: 'Clean Queue Patterns',
    segments: [
      { type: 'hook', start: 0, end: 4, headline: 'Stop losing background jobs' },
      { type: 'scene', start: 4, end: 10, headline: 'Lock atomically' },
      { type: 'outro', start: 10, end: 14, headline: 'Follow for more' },
    ],
    totalDurationSec: 14,
  });

  assert.ok(html.includes('bottom: 245px;'));
  assert.ok(html.includes('.story-inner { justify-content: center; padding-top: 164px; }'));

  const { buildStoryExplainerHtml } = await import(
    '../../remotion/src/story-explainer/buildStoryHtml.mjs'
  );
  const storyHtml = buildStoryExplainerHtml({
    brandName: 'Jawad Iqbal',
    brandType: 'PERSONAL',
    videoTitle: 'Race Conditions',
    segments: [
      { type: 'hook', start: 0, end: 4, headline: 'Two workers one row', storyMode: 'BANG_CARD' },
      { type: 'outro', start: 4, end: 8, headline: 'Lock your database' },
    ],
    totalDurationSec: 8,
    aspectRatio: '9:16',
  });
  assert.ok(storyHtml.includes('left: 68px;'));
  assert.ok(storyHtml.includes('bottom: 240px;'));
  assert.ok(storyHtml.includes('140px 68px 320px'));
  assert.ok(storyHtml.includes("'xMidYMid meet'"));
});

test('CARTOON_3D renderEngine propagates through generateShortVideoPost, payload, callback, and Three.js HTML', async () => {
  const {
    generateShortVideoPost,
    getVideoJobPayload,
    completeVideoRenderCallback,
  } = await import('../src/modules/media/media.service.js');
  const { buildCartoon3dHtml } = await import('../../remotion/src/cartoon-3d/buildCartoonHtml.mjs');

  let updatedSlideData = null;
  const mockContent = {
    id: 'cnt-c3d-1',
    brandId: 'b-c3d-1',
    brand: {
      id: 'b-c3d-1',
      userId: 'u-1',
      name: 'Personal LinkedIn',
      description: 'AI Systems Engineer',
      brandType: 'PERSONAL',
    },
  };
  let mockAsset = {
    id: 'med-c3d-1',
    contentId: 'cnt-c3d-1',
    assetType: 'SHORT_VIDEO_MP4',
    title: 'Cartoon 3D Diorama',
    fileName: 'cartoon-3d.mp4',
    mimeType: 'video/mp4',
    sizeBytes: 0,
    slideData: {},
  };

  const mockPrisma = {
    brand: { findFirst: async () => mockContent.brand },
    content: {
      create: async ({ data }) => ({ ...mockContent, ...data }),
      findFirst: async () => ({ ...mockContent, mediaAsset: mockAsset }),
      findMany: async () => [],
    },
    mediaAsset: {
      create: async ({ data }) => {
        mockAsset = { ...mockAsset, ...data };
        return mockAsset;
      },
      update: async ({ data }) => {
        mockAsset = { ...mockAsset, ...data };
        updatedSlideData = mockAsset.slideData;
        return mockAsset;
      },
      findFirst: async () => ({ ...mockAsset, content: mockContent }),
    },
    activityLog: { create: async () => ({}) },
    socialAccount: { findFirst: async () => null },
    $transaction: async (fn) => fn(mockPrisma),
  };

  const fakeAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: '3D Queues Story',
          hook: 'Why async queues save APIs.',
          body: 'Move heavy video renders to background workers cleanly so API handlers return immediately with 202 Accepted.',
          hashtags: ['#Nodejs'],
          contentPillar: 'Backend Architecture',
          eyebrow: '3D STORY',
          videoTitle: 'Queues beat sync handlers',
          highlightPhrase: 'sync handlers',
          subtitle: 'Paper cutouts in a 3D world',
          hookVoiceover: 'Why queues beat synchronous handlers.',
          scenes: [
            {
              badge: 'THE PAIN',
              headline: 'Server timeouts',
              keyPoint: 'Long requests block workers',
              visualTheme: 'PROBLEM_CHAOS',
              voiceover: 'Blocking HTTP handlers stall users.',
            },
          ],
          outroCta: 'Follow for more',
          outroVoiceover: 'Follow for more.',
          reasoning: 'Cartoon 3D dispatch check.',
        }),
      }),
    },
  };

  const res = await generateShortVideoPost(
    'u-1',
    {
      brandId: 'b-c3d-1',
      topic: 'Async Queue Diorama',
      targetDurationSec: 30,
      renderEngine: 'CARTOON_3D',
      async: true,
    },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      githubToken: 'ghp_test_token',
      env: { GITHUB_REPO: 'test/repo' },
      fetchImpl: async () => new Response(null, { status: 204 }),
    }
  );

  assert.equal(res.rendering, true);
  assert.equal(res.renderEngine, 'CARTOON_3D_GH_ACTIONS');
  assert.equal(updatedSlideData.preferredEngine, 'CARTOON_3D');

  const payload = await getVideoJobPayload('cnt-c3d-1', mockPrisma);
  assert.equal(payload.renderEngine, 'CARTOON_3D');

  const mp4Buf = Buffer.concat([Buffer.from('00000018ftypmp42'), Buffer.alloc(4096, 3)]);
  const done = await completeVideoRenderCallback(
    'cnt-c3d-1',
    mp4Buf,
    { durationSec: 28, renderEngine: 'CARTOON_3D_GH_ACTIONS' },
    mockPrisma
  );
  assert.equal(done.slideData.renderStatus, 'READY');
  assert.equal(done.slideData.renderEngine, 'CARTOON_3D_GH_ACTIONS');

  const html = buildCartoon3dHtml({
    brandName: 'Jawad Iqbal',
    videoTitle: '3D Queue Story',
    segments: [{ type: 'hook', start: 0, end: 5, duration: 5, headline: 'Queues win' }],
    totalDurationSec: 15,
  });
  assert.ok(html.includes('createCutoutCharacter'));
  assert.ok(html.includes('window.CARTOON3D'));
  assert.ok(html.includes('webglOk'));
});

test('Roman Urdu directive prohibits Arabic/Urdu script and TTS routes UR/BILINGUAL to South-Asian Latin voices cleanly', async () => {
  const { buildVideoScriptPrompt } = await import('../src/modules/ai/ai.prompts.js');
  const { resolveVoicesForLanguage, buildFallbackWordTimings } = await import(
    '../../remotion/src/utils/ttsWordSync.mjs'
  );

  const prompt = buildVideoScriptPrompt({
    brand: { name: 'Jawad Iqbal', contentPillars: ['Backend'], topics: ['Node.js'] },
    topic: 'Queue Locks',
    language: 'UR',
    targetDurationSec: 45,
  });

  assert.match(prompt, /Roman Urdu using clean Latin\/English script ONLY/i);
  assert.match(prompt, /NEVER Arabic\/Urdu Unicode script/i);

  const urVoices = resolveVoicesForLanguage('UR');
  assert.equal(urVoices[0], 'en-IN-NeerjaExpressiveNeural');
  const bilingualVoices = resolveVoicesForLanguage('BILINGUAL');
  assert.equal(bilingualVoices[0], 'en-IN-NeerjaExpressiveNeural');
  const enVoices = resolveVoicesForLanguage('EN');
  assert.equal(enVoices[0], 'en-US-BrianNeural');

  const timings = buildFallbackWordTimings(
    'Yaar jab queue crash hoti hai toh atomic lock bachata hai.',
    4000
  );
  assert.equal(timings.length, 11);
  assert.equal(timings[0].word, 'Yaar');
});

test('STORY_EXPLAINER renderEngine propagates editorial storytelling fields end-to-end and generates GSAP HTML', async () => {
  const { buildVideoScriptPrompt } = await import('../src/modules/ai/ai.prompts.js');
  const { buildStoryExplainerHtml } = await import(
    '../../remotion/src/story-explainer/buildStoryHtml.mjs'
  );

  const storyPrompt = buildVideoScriptPrompt({
    brand: { name: 'Jawad Iqbal', contentPillars: ['Distributed Systems'], topics: ['Redis Locks'] },
    topic: 'Why Single Locks Fail at Scale',
    targetDurationSec: 50,
    renderEngine: 'STORY_EXPLAINER',
  });
  assert.match(storyPrompt, /SYSTEM_SINGLE/);
  assert.match(storyPrompt, /SYSTEM_FANOUT/);
  assert.match(storyPrompt, /SPLIT_VS/);
  assert.match(storyPrompt, /PROOF_BROWSER/);
  assert.match(storyPrompt, /engagementQuestion/i);

  let updatedSlideData = null;
  const mockContent = {
    id: 'cnt-se-1',
    brandId: 'b-se-1',
    brand: {
      id: 'b-se-1',
      userId: 'u-1',
      name: 'Personal Brand',
      description: 'Systems Architect',
      brandType: 'PERSONAL',
    },
  };
  let mockAsset = {
    id: 'med-se-1',
    contentId: 'cnt-se-1',
    assetType: 'SHORT_VIDEO_MP4',
    title: 'Story Explainer Test',
    mimeType: 'video/mp4',
    sizeBytes: 0,
    slideData: {},
  };

  const mockPrisma = {
    brand: { findFirst: async () => mockContent.brand },
    socialAccount: { findFirst: async () => null },
    content: {
      create: async ({ data }) => ({ ...mockContent, ...data }),
      findFirst: async () => ({ ...mockContent, mediaAsset: mockAsset }),
      findMany: async () => [],
    },
    mediaAsset: {
      create: async ({ data }) => {
        mockAsset = { ...mockAsset, ...data };
        return mockAsset;
      },
      update: async ({ data }) => {
        if (data.slideData) updatedSlideData = data.slideData;
        mockAsset = { ...mockAsset, ...data };
        return mockAsset;
      },
      findFirst: async () => ({ ...mockAsset, content: mockContent }),
      findUnique: async () => mockAsset,
    },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn) => fn(mockPrisma),
  };

  const fakeAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Why Single Locks Crash',
          hook: 'One key locks ten engineers out of deploy in production.',
          body: 'Imagine ten people sharing one physical office key. Central locks crash under load while quorum leases stay resilient under split-brain.',
          hashtags: ['#SystemDesign', '#Backend'],
          contentPillar: 'Distributed Systems',
          eyebrow: 'SYSTEM STORY',
          videoTitle: 'The Single Lock Bottleneck',
          highlightPhrase: 'Single Lock',
          subtitle: 'Central coordinator vs quorum leases',
          hookVoiceover: 'Imagine ten people sharing one physical office key.',
          engagementQuestion: 'Redis Redlock OR Postgres Advisory Lock — which survives split-brain?',
          vsTopLabel: 'CENTRAL LOCK',
          vsTopPros: ['Simple API', 'Instant setup'],
          vsTopFailStamp: 'ALL STOPPED',
          vsBottomLabel: 'QUORUM LEASE',
          vsBottomConStamp: 'HARD TO BUILD',
          proofUrl: 'martin.kleppmann.com/redlock',
          proofExcerpt: 'A single master failure stalls every waiting worker until TTL expires.',
          proofHighlight: 'single master failure stalls every waiting worker',
          scenes: [
            {
              badge: 'THE BOTTLENECK',
              headline: 'Single Lock Crash',
              visualTheme: 'ARCHITECTURE_FLOW',
              storyMode: 'SYSTEM_FANOUT',
              requestLabel: 'ACQUIRE_LOCK()',
              responseLabel: '503 TIMEOUT',
              keyPoint: 'One broker holds every worker hostage',
              visualCodeOrStat: 'SET lock:job nx px 5000',
              voiceover: 'Under traffic spikes, ten workers queue behind one single point of failure.',
            },
            {
              badge: 'COMPARISON',
              headline: 'Lock Trade-Off Check',
              visualTheme: 'GROWTH_METRICS',
              storyMode: 'SPLIT_VS',
              keyPoint: 'Central Lock vs Quorum',
              visualCodeOrStat: 'quorum >= N/2 + 1',
              voiceover: 'Central locks are easy to ship, but one crash halts everything.',
            },
          ],
          outroCta: 'Comment your pick below!',
          outroVoiceover: 'Redis Redlock or Postgres advisory lock? Tell me in the comments.',
          reasoning: 'Story explainer dispatch verification.',
        }),
      }),
    },
  };

  const res = await generateShortVideoPost(
    'u-1',
    {
      brandId: 'b-se-1',
      topic: 'Why Single Locks Fail at Scale',
      targetDurationSec: 50,
      renderEngine: 'STORY_EXPLAINER',
      async: true,
    },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      githubToken: 'ghp_test_token',
      env: { GITHUB_REPO: 'test/repo' },
      fetchImpl: async () => new Response(null, { status: 204 }),
    }
  );

  assert.equal(res.rendering, true);
  assert.equal(res.renderEngine, 'STORY_EXPLAINER_GH_ACTIONS');
  assert.equal(updatedSlideData.preferredEngine, 'STORY_EXPLAINER');
  assert.equal(
    updatedSlideData.engagementQuestion,
    'Redis Redlock OR Postgres Advisory Lock — which survives split-brain?'
  );
  assert.equal(updatedSlideData.vsTopFailStamp, 'ALL STOPPED');
  assert.equal(updatedSlideData.proofUrl, 'martin.kleppmann.com/redlock');
  assert.equal(updatedSlideData.scenes[0].storyMode, 'SYSTEM_FANOUT');
  assert.equal(updatedSlideData.scenes[0].requestLabel, 'ACQUIRE_LOCK()');

  const payload = await getVideoJobPayload('cnt-se-1', mockPrisma);
  assert.equal(payload.renderEngine, 'STORY_EXPLAINER');
  assert.equal(payload.videoScript.vsBottomConStamp, 'HARD TO BUILD');

  const mp4Buf = Buffer.concat([Buffer.from('00000018ftypmp42'), Buffer.alloc(4096, 5)]);
  const done = await completeVideoRenderCallback(
    'cnt-se-1',
    mp4Buf,
    { durationSec: 48, renderEngine: 'STORY_EXPLAINER_GH_ACTIONS' },
    mockPrisma
  );
  assert.equal(done.slideData.renderStatus, 'READY');
  assert.equal(done.slideData.renderEngine, 'STORY_EXPLAINER_GH_ACTIONS');

  const html = buildStoryExplainerHtml({
    brandName: 'Jawad Iqbal',
    videoTitle: 'The Single Lock Bottleneck',
    highlightPhrase: 'Single Lock',
    engagementQuestion: updatedSlideData.engagementQuestion,
    vsTopLabel: 'CENTRAL LOCK',
    vsTopPros: ['Simple API', 'Instant setup'],
    vsTopFailStamp: 'ALL STOPPED',
    vsBottomLabel: 'QUORUM LEASE',
    vsBottomConStamp: 'HARD TO BUILD',
    proofUrl: 'martin.kleppmann.com/redlock',
    proofExcerpt: 'A single master failure stalls every waiting worker until TTL expires.',
    proofHighlight: 'single master failure stalls every waiting worker',
    segments: [
      { type: 'hook', storyMode: 'ANALOGY_LOCK', start: 0, end: 5, headline: 'One key locks everyone out' },
      { type: 'scene', storyMode: 'SYSTEM_FANOUT', requestLabel: 'ACQUIRE()', responseLabel: 'TIMEOUT', start: 5, end: 11, headline: 'Single Bottleneck' },
      { type: 'scene', storyMode: 'SPLIT_VS', start: 11, end: 17, headline: 'Trade-off' },
      { type: 'scene', storyMode: 'PROOF_BROWSER', start: 17, end: 22, headline: 'Real Proof' },
      { type: 'outro', storyMode: 'INTERACTIVE_CTA', start: 22, end: 27, headline: 'Pick your stack' },
    ],
    totalDurationSec: 27,
    aspectRatio: '9:16',
  });
  assert.ok(html.includes('window.STORY_EXPLAINER'));
  assert.ok(html.includes('ANALOGY_LOCK') || html.includes('data-story-mode="ANALOGY_LOCK"'));
  assert.ok(html.includes('ALL STOPPED'));
  assert.ok(html.includes('HARD TO BUILD'));
  assert.ok(html.includes('martin.kleppmann.com/redlock'));
  assert.ok(html.includes('jawadiqbal'));
});

test('generateBrandVideoScript sanitizes noisy Gemini outputs (overlong strings, lowercase storyMode, unknown theme/accent) cleanly without throwing ZodError', async () => {
  const { generateBrandVideoScript } = await import('../src/modules/ai/ai.service.js');

  const noisyAiClient = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Resilient Queues Architecture Walkthrough',
          hook: 'One blocking worker can freeze every single user request behind it.',
          body: 'Short body',
          hashtags: ['#Backend', '#Systems'],
          contentPillar: 'Engineering',
          eyebrow: 'SYSTEM STORY',
          videoTitle: 'How Distributed Queues Prevent Cascade Outages',
          highlightPhrase: 'Cascade Outages',
          subtitle: 'Central coordinator vs distributed quorum',
          hookVoiceover: 'Imagine every user waiting on one single locked door.',
          engagementQuestion: 'A'.repeat(180),
          vsTopLabel: 'CENTRALISED COORDINATOR SERVICE',
          vsTopPros: [
            'Super fast to deploy initially in staging',
            'Zero coordination complexity for teams',
            'Simple mental model',
            'Extra fourth bullet should be dropped',
          ],
          vsTopFailStamp: 'EVERY WORKER STOPPED COMPLETELY NOW',
          vsBottomLabel: 'PEER QUORUM MODEL',
          vsBottomConStamp: 'HARDER CONSENSUS PROTOCOL SETUP RIGHT NOW',
          proofUrl: 'https://engineering.example.com/' + 'a'.repeat(120),
          proofExcerpt: 'A single master pause freezes downstream consumers cleanly.',
          proofHighlight: 'freezes downstream consumers cleanly',
          scenes: [
            {
              badge: 'SCENE 1 LONG BADGE OVER LIMIT NOW',
              headline: 'Single Request Flow',
              highlightPhrase: 'Single',
              keyPoint: 'One client sends request and gets response',
              visualTheme: 'CUSTOM_UNKNOWN_THEME',
              storyMode: 'system_single',
              requestLabel: 'very_long_request_label_exceeding_32_characters',
              responseLabel: 'ok',
              visualAccent: 'GOLD',
              visualCodeOrStat: 'Latency 12ms',
              voiceover: 'First a single request passes through cleanly.',
            },
            {
              badge: 'SCENE 2',
              headline: 'Empty StoryMode Check',
              highlightPhrase: '',
              keyPoint: 'Should handle empty storyMode cleanly',
              visualTheme: 'PROBLEM_CHAOS',
              storyMode: '',
              visualAccent: 'emerald',
              visualCodeOrStat: '10x Load',
              voiceover: 'Then load increases tenfold across workers.',
            },
          ],
          outroCta: 'Comment A or B!',
          outroVoiceover: 'Which pattern do you prefer in production?',
          reasoning: 'Test sanitization against permissive Gemini JSON.',
        }),
      }),
    },
  };

  const { video } = await generateBrandVideoScript(
    {
      brand: { name: 'Jawad Iqbal', contentPillars: ['Backend'], topics: ['Queues'] },
      topic: 'A'.repeat(350),
      renderEngine: 'STORY_EXPLAINER',
    },
    { aiClient: noisyAiClient }
  );

  assert.equal(video.scenes[0].storyMode, 'SYSTEM_SINGLE');
  assert.equal(video.scenes[0].visualTheme, 'ARCHITECTURE_FLOW');
  assert.equal(video.scenes[0].visualAccent, 'CYAN');
  assert.equal(video.scenes[0].requestLabel.length, 32);
  assert.equal(video.scenes[1].storyMode, undefined);
  assert.equal(video.scenes[1].visualAccent, 'EMERALD');
  assert.equal(video.vsTopPros.length, 3);
  assert.ok(video.engagementQuestion.length <= 120);
  assert.ok(video.body.length >= 60);
});

test('KAAGAZ_3D manual video flow restricts destinations to FB/IG/YT, populates kaagazStory + thumbnailSpec, and exposes payload cleanly', async () => {
  const { generateShortVideoPost, getVideoJobPayload } = await import(
    '../src/modules/media/media.service.js'
  );
  const { updateSocialAccountDetails, deleteSocialAccount } = await import(
    '../src/modules/accounts/accounts.service.js'
  );
  const { createBrand } = await import('../src/modules/brands/brands.service.js');

  const accounts = [
    {
      id: 'acc-li-1',
      userId: 'u-1',
      platform: 'LINKEDIN',
      accountType: 'PERSONAL',
      accountName: 'Jawad LinkedIn',
      connectionStatus: 'CONNECTED',
      autoScheduleEnabled: true,
      scheduleConfig: {},
    },
    {
      id: 'acc-yt-new',
      userId: 'u-1',
      platform: 'YOUTUBE',
      accountType: 'PERSONAL',
      accountName: 'New Kaagaz YT',
      connectionStatus: 'CONNECTED',
      autoScheduleEnabled: false,
      scheduleConfig: { videoKitEnabled: true },
    },
  ];

  let storedContent = null;
  let storedAsset = null;
  const mockPrisma = {
    brand: {
      findFirst: async () => ({
        id: 'b-kaagaz',
        userId: 'u-1',
        name: 'Kya Karoge Stories',
        brandType: 'COMPANY',
        description: '3D story channel',
        toneOfVoice: 'Dramatic relatable family story',
        targetAudience: 'Reels & Shorts audience',
        contentPillars: ['Everyday Safety'],
        topics: ['Gas Leak'],
        hashtags: ['#3DStory'],
      }),
      create: async ({ data }) => ({ id: 'b-new-1', ...data }),
    },
    socialAccount: {
      findFirst: async ({ where }) => accounts.find((a) => a.id === where.id) || null,
      findMany: async ({ where }) =>
        accounts.filter((a) => (where?.id?.in ? where.id.in.includes(a.id) : true)),
      update: async ({ where, data }) => {
        const idx = accounts.findIndex((a) => a.id === where.id);
        accounts[idx] = { ...accounts[idx], ...data };
        return accounts[idx];
      },
      delete: async ({ where }) => ({ id: where.id }),
    },
    content: {
      create: async ({ data }) => {
        storedContent = { id: 'cnt-k3d-1', ...data };
        return storedContent;
      },
      findFirst: async () =>
        storedContent ? { ...storedContent, brand: { userId: 'u-1', name: 'Kya Karoge Stories', brandType: 'COMPANY', description: '3D Stories' }, mediaAsset: storedAsset } : null,
    },
    mediaAsset: {
      create: async ({ data }) => {
        storedAsset = { id: 'med-k3d-1', ...data };
        return storedAsset;
      },
    },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn) => fn(mockPrisma),
  };

  // Creating a manual-only channel brand works
  const createdBrand = await createBrand('u-1', { name: 'Kya Karoge 3D', postsPerWeek: 0 }, mockPrisma);
  assert.equal(createdBrand.postsPerWeek, 0);

  // Updating LinkedIn label + trying to turn on videoKit on LinkedIn leaves LinkedIn excluded from videoKitEnabled
  const updLi = await updateSocialAccountDetails(
    'u-1',
    'acc-li-1',
    { accountName: 'Jawad Primary LI', videoKitEnabled: true },
    mockPrisma
  );
  assert.equal(updLi.accountName, 'Jawad Primary LI');
  assert.equal(updLi.effectiveScheduleConfig.videoKitEnabled, undefined);

  const mockAi = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Gas Ki Smell',
          hook: 'Rasoi mein gas leak ho rahi thi!',
          body: 'Light on karni chahiye ya khidki kholni chahiye? Comment A ya B!',
          hashtags: ['#3DStory', '#SafetyFirst'],
          contentPillar: 'Everyday Safety',
          set: 'rasoi',
          music: 'tension',
          hookTop: 'RASOI MEIN GAS',
          hookQuestion: 'LIGHT ON KAROGE?',
          askText: 'SWITCH DABAO YA\nKHIDKI KHOLO?',
          ruleText: 'GAS SMELL PAR SWITCH MAT DABAO',
          meterLabel: 'GAS LEVEL',
          shareText: 'DOSTON KO BHEJO!',
          pauseAfterLine: 2,
          characters: [
            { name: 'Bilal', role: 'ladka', color: '#1f9e8a' },
            { name: 'Ammi', role: 'mummy', color: '#e8661b' },
          ],
          lines: [
            { speaker: 'Bilal', caption: 'Andhera hai main light jala raha hoon!', act: 'reach', mood: 'smirk' },
            { speaker: 'Ammi', caption: 'NAHI! Spark se dhamaka ho sakta hai!', act: 'stop1', mood: 'angry' },
            { speaker: 'Bilal', caption: 'Maafi Ammi, pehle khidki kholta hoon!', act: 'talk', mood: 'worry' },
          ],
          thumbnailSpec: {
            stylePreset: 'SUNBURST_ALERT',
            topLine: 'GAS LEAK!',
            accentLine: 'LIGHT ON KAROGE?',
            bottomBanner: 'KABHI YEH GHALTI MAT KARNA',
            leftStamp: 'BOOM!',
            rightStamp: 'SAFE!',
          },
          reasoning: 'Manual Kaagaz 3D crisis story.',
        }),
      }),
    },
  };

  // Rejects targeting LinkedIn with KAAGAZ_3D
  await assert.rejects(
    () =>
      generateShortVideoPost(
        'u-1',
        {
          brandId: 'b-kaagaz',
          renderEngine: 'KAAGAZ_3D',
          socialAccountIds: ['acc-li-1'],
          language: 'UR',
          async: true,
        },
        { prisma: mockPrisma, aiClient: mockAi, githubToken: '' }
      ),
    /restricted to your Facebook Page, Instagram, and YouTube accounts/
  );

  // Succeeds when targeting YouTube / FB / IG
  const gen = await generateShortVideoPost(
    'u-1',
    {
      brandId: 'b-kaagaz',
      renderEngine: 'KAAGAZ_3D',
      socialAccountIds: ['acc-yt-new'],
      language: 'UR',
      kaagazConfig: { country: 'Pakistan', kaagazLang: 'Roman Urdu', voiceMode: 'MULTI' },
      async: true,
    },
    { prisma: mockPrisma, aiClient: mockAi, githubToken: '' }
  );

  assert.equal(gen.renderEngine, 'KAAGAZ_3D_GH_ACTIONS');
  assert.equal(gen.item.targetPlatform, 'YOUTUBE');

  const payload = await getVideoJobPayload('cnt-k3d-1', mockPrisma);
  assert.equal(payload.renderEngine, 'KAAGAZ_3D');
  assert.equal(payload.videoScript.kaagazStory.set, 'rasoi');
  assert.ok(payload.videoScript.thumbnailSvg.includes('GAS LEAK!'));

  const deleted = await deleteSocialAccount('u-1', 'acc-li-1', mockPrisma);
  assert.equal(deleted.removed, true);
});

test('pruneExpiredPublishedMedia clears SHORT_VIDEO_MP4 binaryData only when published > 7 days ago', async () => {
  const { pruneExpiredPublishedMedia } = await import('../src/modules/media/media.service.js');

  const now = new Date('2027-01-15T12:00:00Z');
  const nineDaysAgo = new Date('2027-01-06T11:00:00Z');
  const threeDaysAgo = new Date('2027-01-12T11:00:00Z');

  const records = [
    {
      id: 'med-old-pub',
      contentId: 'cnt-old-pub',
      assetType: 'SHORT_VIDEO_MP4',
      sizeBytes: 9912384,
      binaryData: Buffer.alloc(128, 7),
      slideData: { renderStatus: 'READY', renderEngine: 'KAAGAZ_3D_GH_ACTIONS' },
      content: { status: 'PUBLISHED', publishedAt: nineDaysAgo, updatedAt: nineDaysAgo },
    },
    {
      id: 'med-recent-pub',
      contentId: 'cnt-recent-pub',
      assetType: 'SHORT_VIDEO_MP4',
      sizeBytes: 5000000,
      binaryData: Buffer.alloc(64, 5),
      slideData: { renderStatus: 'READY' },
      content: { status: 'PUBLISHED', publishedAt: threeDaysAgo, updatedAt: threeDaysAgo },
    },
    {
      id: 'med-old-draft',
      contentId: 'cnt-old-draft',
      assetType: 'SHORT_VIDEO_MP4',
      sizeBytes: 8000000,
      binaryData: Buffer.alloc(64, 3),
      slideData: { renderStatus: 'READY' },
      content: { status: 'DRAFT', publishedAt: null, updatedAt: nineDaysAgo },
    },
    {
      id: 'med-old-pdf',
      contentId: 'cnt-old-pdf',
      assetType: 'CAROUSEL_PDF',
      sizeBytes: 400000,
      binaryData: Buffer.alloc(32, 1),
      slideData: {},
      content: { status: 'PUBLISHED', publishedAt: nineDaysAgo, updatedAt: nineDaysAgo },
    },
  ];

  const mockPrisma = {
    mediaAsset: {
      findMany: async () =>
        records.filter(
          (r) =>
            r.assetType === 'SHORT_VIDEO_MP4' &&
            r.sizeBytes > 0 &&
            r.content.status === 'PUBLISHED' &&
            r.content.publishedAt &&
            r.content.publishedAt <= new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        ),
      update: async ({ where, data }) => {
        const target = records.find((r) => r.id === where.id);
        Object.assign(target, data);
        return { id: target.id };
      },
    },
  };

  const summary = await pruneExpiredPublishedMedia(mockPrisma, { maxAgeDays: 7, now });
  assert.equal(summary.cleanedCount, 1);
  assert.equal(summary.freedBytes, 9912384);
  assert.deepEqual(summary.cleanedContentIds, ['cnt-old-pub']);

  assert.equal(records[0].sizeBytes, 0);
  assert.equal(records[0].binaryData.length, 0);
  assert.equal(records[0].slideData.renderStatus, 'CLEANED');
  assert.equal(records[0].slideData.cleanedBytes, 9912384);

  // Recent published, old unpublished draft, and non-MP4 asset remain untouched
  assert.equal(records[1].sizeBytes, 5000000);
  assert.equal(records[2].sizeBytes, 8000000);
  assert.equal(records[3].sizeBytes, 400000);
});

test('runWeeklyContentGenerationJob schedules KAAGAZ_3D videos for Jurro FB page when autoScheduleEnabled is true', async () => {
  const { runWeeklyContentGenerationJob } = await import('../src/modules/jobs/jobs.service.js');

  const now = new Date('2027-01-10T03:00:00Z');
  const contents = [];
  let seq = 0;

  const mockAi = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Rasoi Ka Switch Khatra',
          set: 'rasoi',
          music: 'tension',
          hookTop: 'GAS LEAK ALERT',
          hookQuestion: 'SWITCH ON KAROGE?',
          askText: 'LIGHT JALAO YA\nKHIDKI KHOLO?',
          ruleText: 'GAS LEAK PAR BIJLI KA SWITCH MAT CHHEDO',
          meterLabel: 'GAS LEVEL',
          shareText: 'SAB KO BHEJO!',
          pauseAfterLine: 2,
          characters: [
            { name: 'Bilal', role: 'ladka', color: '#1f9e8a' },
            { name: 'Ammi', role: 'mummy', color: '#e8661b' },
          ],
          lines: [
            { speaker: 'Bilal', caption: 'Andhera hai main switch daba raha hoon!', act: 'reach', mood: 'smirk' },
            { speaker: 'Ammi', caption: 'NAHI! Spark se dhamaka ho sakta hai!', act: 'stop1', mood: 'angry' },
          ],
          thumbnailSpec: {
            stylePreset: 'SUNBURST_ALERT',
            topLine: 'GAS LEAK!',
            accentLine: 'SWITCH ON KAROGE?',
            bottomBanner: 'KABHI YEH GHALTI MAT KARNA',
            leftStamp: 'BOOM!',
            rightStamp: 'SAFE!',
          },
          reasoning: 'Weekly Jurro Kaagaz 3D story.',
        }),
      }),
    },
  };

  const mockPrisma = {
    brand: {
      findMany: async () => [
        {
          id: 'b-kaagaz',
          userId: 'u-1',
          name: 'Kaagaz 3D Video Studio',
          slug: 'kaagaz-3d',
          brandType: 'COMPANY',
          description: 'Kaagaz 3D stories',
          targetAudience: 'Families',
          tone: 'Dramatic',
          topics: ['Safety'],
          contentPillars: ['3D Story'],
          postsPerWeek: 0,
          postingDays: [1, 3, 5],
          postingTime: '11:00',
          timezone: 'Asia/Karachi',
          isActive: true,
        },
      ],
      findFirst: async ({ where }) =>
        where?.id === 'b-kaagaz'
          ? {
              id: 'b-kaagaz',
              userId: 'u-1',
              name: 'Kaagaz 3D Video Studio',
              slug: 'kaagaz-3d',
              brandType: 'COMPANY',
              description: 'Kaagaz 3D stories',
              targetAudience: 'Families',
              tone: 'Dramatic',
              topics: ['Safety'],
              contentPillars: ['3D Story'],
              postsPerWeek: 0,
              postingDays: [1, 3, 5],
              postingTime: '11:00',
              timezone: 'Asia/Karachi',
              isActive: true,
            }
          : null,
    },
    socialAccount: {
      findMany: async () => [
        {
          id: 'acc-jurro-fb',
          userId: 'u-1',
          platform: 'FACEBOOK',
          accountType: 'ORGANIZATION',
          accountName: 'Jurro',
          platformAccountId: 'pg-jurro',
          connectionStatus: 'CONNECTED',
          publishingEnabled: true,
          autoScheduleEnabled: true,
          scheduleConfig: { videoKitEnabled: true, postsPerWeek: 2, postingDays: [1, 4], postingTime: '11:00' },
        },
      ],
      findFirst: async ({ where }) =>
        where?.id === 'acc-jurro-fb'
          ? {
              id: 'acc-jurro-fb',
              userId: 'u-1',
              platform: 'FACEBOOK',
              accountType: 'ORGANIZATION',
              accountName: 'Jurro',
              platformAccountId: 'pg-jurro',
              connectionStatus: 'CONNECTED',
              publishingEnabled: true,
              autoScheduleEnabled: true,
            }
          : null,
    },
    content: {
      findMany: async () => contents.filter((c) => c.status === 'SCHEDULED'),
      findFirst: async ({ where }) => contents.find((c) => c.id === where.id) || null,
      create: async ({ data }) => {
        seq += 1;
        const row = {
          id: `cnt-jurro-${seq}`,
          ...data,
          brand: { id: 'b-kaagaz', userId: 'u-1', name: 'Kaagaz 3D Video Studio', timezone: 'Asia/Karachi' },
          socialAccount: { id: 'acc-jurro-fb', platform: 'FACEBOOK', accountName: 'Jurro' },
          mediaAsset: null,
        };
        contents.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = contents.find((c) => c.id === where.id);
        Object.assign(row, data);
        return row;
      },
    },
    mediaAsset: {
      create: async ({ data }) => {
        const row = contents.find((c) => c.id === data.contentId);
        const asset = { id: `med-${data.contentId}`, ...data };
        row.mediaAsset = asset;
        return asset;
      },
      update: async ({ where, data }) => {
        const row = contents.find((c) => c.mediaAsset?.id === where.id);
        if (row) Object.assign(row.mediaAsset, data);
        return row?.mediaAsset;
      },
    },
    publishingJob: {
      create: async ({ data }) => ({ id: `job-${contents.length}`, ...data }),
      updateMany: async () => ({ count: 0 }),
    },
    activityLog: { create: async () => ({}) },
    notification: { create: async () => ({}) },
    $transaction: async (fn) => fn(mockPrisma),
  };

  const res = await runWeeklyContentGenerationJob({
    prisma: mockPrisma,
    aiClient: mockAi,
    githubToken: 'ghp-test-token',
    fetchImpl: async () => ({ ok: true, status: 204, text: async () => '' }),
    now,
  });

  const jurroSummary = res.metaAccounts.find((m) => m.accountName === 'Jurro');
  assert.ok(jurroSummary);
  assert.equal(jurroSummary.created, 2);
  assert.equal(jurroSummary.scheduled, 2);
  assert.deepEqual(jurroSummary.formats, ['VIDEO', 'VIDEO']);
  assert.equal(contents.length, 2);
  assert.equal(contents[0].mediaAsset.slideData.preferredEngine, 'KAAGAZ_3D');
  assert.equal(contents[0].language, 'UR');
  assert.equal(contents[0].status, 'SCHEDULED');
});
