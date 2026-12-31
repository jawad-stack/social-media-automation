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

const { renderCarouselPdfBuffer, renderGraphicCardPngBuffer } = await import(
  '../src/modules/media/media.renderer.js'
);
const {
  attachUploadedImageToContent,
  generateCarouselPost,
  generateGraphicCardPost,
  getAuthenticatedMediaSlidePng,
} = await import('../src/modules/media/media.service.js');
const { createLinkedInClient } = await import('../src/modules/linkedin/linkedin.client.js');
const { resolveAndUploadContentMedia } = await import(
  '../src/modules/linkedin/linkedin.service.js'
);
const { createApp } = await import('../src/app.js');

test('renderCarouselPdfBuffer produces a valid multi-page PDF buffer', async () => {
  const pdf = await renderCarouselPdfBuffer({
    carouselTitle: '5 Node.js Queue Lessons',
    subtitle: 'Practical patterns for reliable workers',
    brandName: 'Personal LinkedIn',
    brandType: 'PERSONAL',
    slides: [
      {
        badge: 'Lesson 01',
        headline: 'Lock jobs atomically',
        body: 'Always update status with a conditional lock timestamp inside one query.',
        takeaway: 'Prevent concurrent cron overlap.',
      },
      {
        badge: 'Lesson 02',
        headline: 'Distinguish permanent errors',
        body: 'Never retry 401 or 403 permission failures in a loop.',
        takeaway: 'Save quota and alert early.',
      },
    ],
  });

  assert.ok(Buffer.isBuffer(pdf));
  assert.ok(pdf.length > 1000);
  assert.equal(pdf.subarray(0, 5).toString('utf8'), '%PDF-');
});

test('renderGraphicCardPngBuffer produces a valid PNG buffer', () => {
  const png = renderGraphicCardPngBuffer({
    card: {
      eyebrow: 'ENGINEERING NOTE',
      headline: 'Idempotency Keys Save Production Queues',
      subtext: 'Never double-post when external crons retry.',
      bullets: [
        'Atomic conditional status update',
        'Exponential backoff for 429 and 5xx',
        'Immediate halt on 401 auth expiry',
      ],
      footerTag: '#NodeJS',
    },
    brandName: 'Personal LinkedIn',
    brandType: 'PERSONAL',
  });

  assert.ok(Buffer.isBuffer(png));
  assert.ok(png.length > 5000);
  // PNG magic header: 89 50 4E 47
  assert.equal(png[0], 0x89);
  assert.equal(png[1], 0x50);
  assert.equal(png[2], 0x4e);
  assert.equal(png[3], 0x47);
});

test('generateCarouselPost and generateGraphicCardPost persist Content + MediaAsset', async () => {
  const mockBrand = {
    id: 'b-1',
    userId: 'u-1',
    name: 'Personal LinkedIn',
    brandType: 'PERSONAL',
    description: 'Senior Software Engineer',
    targetAudience: 'Developers',
    toneOfVoice: 'Practical',
    languagePreferences: 'English',
    contentPillars: ['Backend Architecture'],
    topics: ['Node.js'],
    defaultAccountId: 'acc-1',
  };

  const makePrisma = () => {
    const state = { content: null, asset: null };
    return {
      state,
      $transaction: async (fn) => fn({
        content: {
          create: async ({ data }) => {
            state.content = { id: 'cnt-media-1', ...data };
            return state.content;
          },
        },
        mediaAsset: {
          create: async ({ data }) => {
            state.asset = { id: 'asset-1', ...data };
            return state.asset;
          },
        },
      }),
      brand: { findFirst: async () => mockBrand },
      activityLog: { create: async () => ({}) },
    };
  };

  const carouselPrisma = makePrisma();
  const carouselAi = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: '5 Backend Queue Rules',
          hook: 'Most background workers fail at concurrency, not throughput.',
          body: 'Most background workers fail at concurrency, not throughput.\n\nSwipe through these 3 rules for reliable Node.js queues.',
          hashtags: ['NodeJS', '#Backend'],
          contentPillar: 'Backend Architecture',
          eyebrow: 'FULL-STACK ENGINEERING',
          carouselTitle: '3 Rules for Node.js Job Queues',
          highlightPhrase: 'Node.js Job Queues',
          subtitle: 'Avoid duplicate runs and silent failures',
          slides: [
            {
              badge: '01',
              headline: 'Atomic row locking',
              highlightPhrase: 'locking',
              body: 'Claim jobs with a single conditional update instead of read-then-write.',
              takeaway: 'Zero duplicate posts.',
            },
            {
              badge: '02',
              headline: 'Idempotency keys',
              highlightPhrase: 'Idempotency',
              body: 'Check external IDs before calling third-party APIs.',
              takeaway: 'Safe retries after crashes.',
            },
            {
              badge: '03',
              headline: 'Stale lock recovery',
              highlightPhrase: 'recovery',
              body: 'Release abandoned locks after 10 minutes automatically.',
              takeaway: 'Self-healing workers.',
            },
          ],
          reasoning: 'Targets backend engineers',
        }),
      }),
    },
  };

  const carouselRes = await generateCarouselPost(
    'u-1',
    { brandId: 'b-1', slideCount: 3 },
    { prisma: carouselPrisma, aiClient: carouselAi }
  );
  assert.equal(carouselRes.item.contentType, 'CAROUSEL');
  assert.equal(carouselRes.item.mediaAsset.assetType, 'CAROUSEL_PDF');
  assert.equal('binaryData' in carouselRes.item.mediaAsset, false);
  assert.equal('aiReasoning' in carouselRes.item, false);

  const graphicPrisma = makePrisma();
  const graphicAi = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          title: 'Structured Gemini Outputs',
          hook: 'Stop regex-parsing JSON from LLM responses.',
          body: 'Stop regex-parsing JSON from LLM responses.\n\nSchema-enforced generation keeps production pipelines predictable.',
          hashtags: ['#GenerativeAI'],
          contentPillar: 'Backend Architecture',
          card: {
            eyebrow: 'AI ENGINEERING',
            headline: 'Schema-First LLM Responses',
            highlightPhrase: 'LLM Responses',
            subtext: 'Turn probabilistic text into typed contracts.',
            bullets: [
              'Enforce responseJsonSchema at generation time',
              'Validate output with Zod before saving',
            ],
            ctaBadge: 'PRODUCTION RULE',
            footerTag: '#GenerativeAI',
          },
          reasoning: 'Practical AI tip',
        }),
      }),
    },
  };

  const graphicRes = await generateGraphicCardPost(
    'u-1',
    { brandId: 'b-1' },
    { prisma: graphicPrisma, aiClient: graphicAi }
  );
  assert.equal(graphicRes.item.contentType, 'IMAGE');
  assert.equal(graphicRes.item.mediaAsset.assetType, 'GRAPHIC_CARD_PNG');
  assert.ok(graphicRes.item.mediaAsset.sizeBytes > 5000);
});

test('attachUploadedImageToContent validates base64 image data URLs and persists safely', async () => {
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  const mockPrisma = {
    $transaction: async (fn) => fn(mockPrisma),
    content: {
      findFirst: async () => ({ id: 'cnt-1' }),
      update: async () => ({ id: 'cnt-1' }),
    },
    mediaAsset: {
      upsert: async ({ create }) => ({ id: 'asset-up-1', ...create }),
    },
    activityLog: { create: async () => ({}) },
  };

  const asset = await attachUploadedImageToContent(
    'u-1',
    {
      contentId: 'cnt-1',
      dataUrl: `data:image/png;base64,${tinyPngBase64}`,
      fileName: 'diagram.png',
    },
    mockPrisma
  );

  assert.equal(asset.assetType, 'UPLOADED_IMAGE');
  assert.equal(asset.mimeType, 'image/png');
  assert.equal('binaryData' in asset, false);

  await assert.rejects(
    () => attachUploadedImageToContent('u-1', { contentId: 'cnt-1', dataUrl: 'bad-data' }, mockPrisma),
    /valid base64 data URL/
  );
});

test('LinkedIn client uploads documents/images and attaches media URN to /rest/posts', async () => {
  const calls = [];
  const mockFetch = async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', body: options.body });
    if (url.includes('/rest/documents?action=initializeUpload')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () =>
          JSON.stringify({
            value: {
              uploadUrl: 'https://dms-uploads.linkedin.com/upload/doc1',
              document: 'urn:li:document:doc123',
            },
          }),
      };
    }
    if (url.startsWith('https://dms-uploads.linkedin.com/upload/')) {
      return { ok: true, status: 201, headers: new Headers(), text: async () => '' };
    }
    if (url.includes('/rest/documents/urn%3Ali%3Adocument%3Adoc123')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () => JSON.stringify({ status: 'AVAILABLE' }),
      };
    }
    if (url.includes('/rest/posts')) {
      return {
        ok: true,
        status: 201,
        headers: new Headers({ 'x-restli-id': 'urn:li:share:999888' }),
        text: async () => '',
      };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  const client = createLinkedInClient({ fetchImpl: mockFetch, apiVersion: '202601' });
  let savedUrn = null;
  const media = await resolveAndUploadContentMedia({
    content: {
      mediaAsset: {
        id: 'asset-doc-1',
        assetType: 'CAROUSEL_PDF',
        title: 'My Carousel',
        mimeType: 'application/pdf',
        binaryData: Buffer.from('%PDF-1.4 test'),
        externalUrn: null,
      },
    },
    accessToken: 'tok',
    ownerUrn: 'urn:li:person:abc',
    client,
    prisma: {
      mediaAsset: {
        update: async ({ data }) => {
          savedUrn = data.externalUrn;
          return data;
        },
      },
    },
  });

  assert.equal(media.id, 'urn:li:document:doc123');
  assert.equal(savedUrn, 'urn:li:document:doc123');

  const post = await client.createPost({
    accessToken: 'tok',
    authorUrn: 'urn:li:person:abc',
    commentary: 'Carousel post caption',
    media,
  });

  assert.equal(post.externalPostId, 'urn:li:share:999888');
  const postCall = calls.find((c) => c.url.includes('/rest/posts'));
  const postPayload = JSON.parse(postCall.body);
  assert.equal(postPayload.content.media.id, 'urn:li:document:doc123');
  assert.equal(postPayload.content.media.title, 'My Carousel');
});

test('Media routes require authentication', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const res = await request(app).post('/api/media/carousel/generate').send({});
  assert.equal(res.statusCode, 401);

  const slideRes = await request(app).get('/api/media/cnt-1/slide/0');
  assert.equal(slideRes.statusCode, 401);
});

test('getAuthenticatedMediaSlidePng renders requested carousel slide PNG cleanly', async () => {
  const mockPrisma = {
    mediaAsset: {
      findFirst: async () => ({
        id: 'asset-car-1',
        assetType: 'CAROUSEL_PDF',
        slideData: {
          eyebrow: 'ARCHITECTURE',
          carouselTitle: '7 Production Habits',
          highlightPhrase: 'Production',
          subtitle: 'Clean engineering basics.',
          slides: [
            {
              badge: 'HABIT 01',
              headline: 'Keep functions focused',
              highlightPhrase: 'focused',
              body: 'Split side effects from pure transforms.',
              takeaway: 'Tests become fast and deterministic.',
            },
          ],
        },
        content: {
          id: 'cnt-1',
          brand: { name: 'Personal LinkedIn', brandType: 'PERSONAL', description: 'Senior Engineer' },
        },
      }),
    },
  };

  const slide0 = await getAuthenticatedMediaSlidePng('u-1', 'cnt-1', 0, mockPrisma);
  const slide1 = await getAuthenticatedMediaSlidePng('u-1', 'cnt-1', 1, mockPrisma);
  assert.equal(slide0.mimeType, 'image/png');
  assert.equal(slide0.buffer[0], 0x89);
  assert.equal(slide1.buffer[0], 0x89);
});
