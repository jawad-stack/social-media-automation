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
process.env.GEMINI_API_KEY = 'test-gemini-key';

const { resetEnvCache } = await import('../src/config/env.js');
resetEnvCache();

const { sanitizeCustomSvg } = await import('../src/modules/agent-pipeline/svgSanitizer.js');
const { resolveVisualTheme } = await import('../src/modules/agent-pipeline/themes.js');
const { buildFallbackMetaphorSvg, computeVisualBudget } = await import(
  '../src/modules/agent-pipeline/directorManager.js'
);
const { renderGraphicCardPngBuffer } = await import('../src/modules/media/media.renderer.js');
const { buildStoryExplainerHtml } = await import(
  '../../remotion/src/story-explainer/buildStoryHtml.mjs'
);
const { startAgenticGeneration, rerunContentAgentStep } = await import(
  '../src/modules/agent-pipeline/agentPipeline.service.js'
);
const { createApp } = await import('../src/app.js');

test('sanitizeCustomSvg strips unsafe tags/attributes and validates vector primitives', () => {
  const dirty =
    '```svg\n<svg onclick="alert(1)" xmlns="http://www.w3.org/2000/svg"><script>evil()</script><foreignObject>bad</foreignObject><rect x="20" y="20" width="120" height="80" fill="#38BDF8"/><circle cx="240" cy="60" r="20" fill="#10B981"/><line x1="140" y1="60" x2="220" y2="60" stroke="#FFF"/></svg>\n```';
  const clean = sanitizeCustomSvg(dirty);
  assert.equal(clean.valid, true);
  assert.equal(clean.primitiveCount, 3);
  assert.ok(!clean.svg.includes('<script'));
  assert.ok(!clean.svg.includes('<foreignObject'));
  assert.ok(!clean.svg.includes('onclick'));
  assert.ok(clean.svg.includes('viewBox="0 0 640 420"'));

  const bad = sanitizeCustomSvg('<svg><rect x="0" y="0" width="10" height="10"/></svg>');
  assert.equal(bad.valid, false);
});

test('renderGraphicCardPngBuffer embeds bespoke theme + custom SVG and buildStoryExplainerHtml renders CUSTOM_SVG_STAGE', () => {
  const theme = resolveVisualTheme('WARM_PAPER_SKETCH');
  const svg = buildFallbackMetaphorSvg({
    visualSubject: 'Kitchen Order Tickets',
    props: ['Order Printer', 'Prep Station', 'Served Plate'],
    theme,
  });

  const png = renderGraphicCardPngBuffer({
    card: {
      eyebrow: 'QUEUE ARCHITECTURE',
      headline: 'Why Single Workers Stall Traffic',
      highlightPhrase: 'Stall Traffic',
      subtext: 'Decouple request ingestion from slow background processing.',
      bullets: ['Fast HTTP 202 acknowledgement', 'Bounded retry queue with backoff', 'Independent worker scaling'],
      ctaBadge: 'SYSTEM DESIGN',
      footerTag: '#Backend',
    },
    brandName: 'Jawad Iqbal',
    theme,
    customSvg: svg,
  });

  assert.ok(Buffer.isBuffer(png));
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.ok(png.length > 15000);

  const html = buildStoryExplainerHtml({
    brandName: 'Jawad Iqbal',
    videoTitle: 'Kitchen Ticket Queues',
    themeTokens: theme,
    segments: [
      {
        type: 'hook',
        headline: 'Kitchen Ticket Queues',
        customSvg: svg,
        start: 0,
        end: 5,
        duration: 5,
      },
    ],
    totalDurationSec: 5,
  });
  assert.ok(html.includes('CUSTOM_SVG_STAGE'));
  assert.ok(html.includes('Order Printer'));
  assert.ok(html.includes('#FBF7EE'));
});

test('Agentic VIDEO funnel executes Manager anti-repeat, Critic cycle revision, custom SVGs, and step rerun cleanly', async () => {
  let storedContent = null;
  let storedAsset = null;
  let dispatchedId = null;

  const brand = {
    id: 'b-ag-1',
    userId: 'u-1',
    name: 'Personal Brand',
    description: 'Full-Stack & AI Systems Engineer',
    brandType: 'PERSONAL',
    toneOfVoice: 'Direct and practical',
    targetAudience: 'Engineers & Founders',
    contentPillars: ['Distributed Systems'],
    topics: ['Queue Patterns'],
  };

  const mockPrisma = {
    brand: { findFirst: async () => brand },
    socialAccount: { findFirst: async () => null },
    content: {
      findMany: async () => [
        {
          title: 'Previous Lock Post',
          hook: 'One lock froze everything.',
          agentTrace: {
            steps: [
              { id: 'story_concept', output: { everydayMetaphor: 'One shared house key' } },
              { id: 'art_director', output: { themeId: 'DARK_BLUEPRINT' } },
            ],
          },
        },
      ],
      findFirst: async () => ({ ...storedContent, brand, mediaAsset: storedAsset }),
      create: async ({ data }) => {
        storedContent = { id: 'cnt-ag-1', ...data };
        return storedContent;
      },
      update: async ({ data }) => {
        storedContent = { ...storedContent, ...data };
        return storedContent;
      },
    },
    mediaAsset: {
      create: async ({ data }) => {
        storedAsset = { id: 'med-ag-1', ...data };
        return storedAsset;
      },
      update: async ({ data }) => {
        storedAsset = { ...storedAsset, ...data };
        return storedAsset;
      },
    },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn) => fn(mockPrisma),
  };

  let criticCalls = 0;
  let artCalls = 0;
  const fakeAiClient = {
    models: {
      generateContent: async ({ contents }) => {
        if (contents.includes('Novelty & Angle Scout')) {
          return {
            text: JSON.stringify({
              chosenAngle: 'Why kitchen order tickets save API endpoints',
              viewerPainPoint: 'Users wait 30 seconds for slow HTTP responses',
              keyInsight: 'Acknowledge quickly then process asynchronously',
              avoidedTropes: ['locked house'],
            }),
          };
        }
        if (contents.includes('Analogy & Story Concept Agent')) {
          return {
            text: JSON.stringify({
              everydayMetaphor: 'Restaurant espresso counter order rail',
              metaphorProps: ['Cashier receipt', 'Ticket rail', 'Espresso machine'],
              openingTension: 'Customer waits at register until beans finish grinding',
              binaryDebateQuestion: 'BullMQ or SQS for Node workers?',
            }),
          };
        }
        if (contents.includes('editorial creator storytelling')) {
          return {
            text: JSON.stringify({
              title: 'Why Order Tickets Save Slow APIs',
              hook: 'Imagine waiting at the counter while every coffee bean is roasted.',
              body: 'A concrete cafe kitchen analogy showing why async queues beat blocking HTTP handlers in production.',
              hashtags: ['#Backend', '#Nodejs'],
              contentPillar: 'Distributed Systems',
              eyebrow: 'SYSTEM STORY',
              videoTitle: 'The Espresso Queue Rule',
              highlightPhrase: 'Espresso Queue',
              subtitle: 'Fast ticket vs blocked counter',
              hookVoiceover: 'Imagine standing at a cafe while the barista stops taking every order.',
              engagementQuestion: 'BullMQ Redis or AWS SQS for async workers?',
              vsTopLabel: 'SYNC HANDLER',
              vsTopPros: ['Zero setup', 'Simple debug'],
              vsTopFailStamp: 'ALL BLOCKED',
              vsBottomLabel: 'QUEUE WORKER',
              vsBottomConStamp: 'NEEDS DLQ',
              proofUrl: 'queue-notes.dev • 2026',
              proofExcerpt: 'Separating request intake from execution prevents cascading worker timeouts.',
              proofHighlight: 'prevents cascading worker timeouts',
              scenes: [
                {
                  badge: 'THE COUNTER',
                  headline: 'Blocking Request Line',
                  highlightPhrase: 'Blocking',
                  keyPoint: 'One slow task stalls everyone',
                  visualTheme: 'ARCHITECTURE_FLOW',
                  storyMode: 'ANALOGY_LOCK',
                  visualCodeOrStat: 'HTTP 202 Ticket',
                  voiceover: 'Without a queue every request waits inside the API worker pool.',
                },
                {
                  badge: 'COMPARISON',
                  headline: 'Sync vs Queue Trade-Off',
                  highlightPhrase: 'Queue',
                  keyPoint: 'Speed vs operational complexity',
                  visualTheme: 'GROWTH_METRICS',
                  storyMode: 'SPLIT_VS',
                  visualCodeOrStat: 'Fast 202 vs Wait',
                  voiceover: 'Queues add a broker, yet protect uptime during traffic spikes.',
                },
              ],
              outroCta: 'BullMQ or SQS?',
              outroVoiceover: 'Which queue do you ship in production? Comment below.',
              reasoning: 'Agentic video storyboard.',
            }),
          };
        }
        if (contents.includes('Visual Theme & Art Director')) {
          artCalls += 1;
          return {
            text: JSON.stringify({
              themeId: 'DARK_BLUEPRINT', // banned! Director/ArtDirector enforces rotation
              chosenEngine: artCalls >= 3 ? 'CARTOON_3D' : 'HYBRID_STORY',
              recommendedVisualCount: 2,
              visualRationale: 'High contrast cafe diagram',
              typographyVibe: 'Bold Editorial',
              sceneDirections: [
                { sceneIndex: 0, layoutStyle: 'CUSTOM_SCENE', visualSubject: 'Espresso ticket counter', animationStyle: 'pop' },
                { sceneIndex: 1, layoutStyle: 'CUSTOM_SCENE', visualSubject: 'Queue conveyor belt', animationStyle: 'flow' },
                { sceneIndex: 2, layoutStyle: 'SPLIT_VS', visualSubject: 'Sync vs Queue', animationStyle: 'split' },
                { sceneIndex: 3, layoutStyle: 'INTERACTIVE_CTA', visualSubject: 'Debate ending', animationStyle: 'burst' },
              ],
            }),
          };
        }
        if (contents.includes('Custom Vector Prop & Diagram Illustrator')) {
          return {
            text: JSON.stringify({
              illustrations: [
                {
                  slotKey: 'hook',
                  conceptTitle: 'Cafe Counter Ticket',
                  svgMarkup:
                    '<svg viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg"><g class="anim-in"><rect x="60" y="90" width="200" height="200" rx="16" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/><circle cx="160" cy="180" r="40" fill="#E11D48"/><rect x="340" y="130" width="200" height="120" rx="12" fill="#FEF3C7" stroke="#1E293B" stroke-width="4"/></g></svg>',
                },
                {
                  slotKey: 'scene-0',
                  conceptTitle: 'Queue Belt Diagram',
                  svgMarkup:
                    '<svg viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg"><g class="anim-flow"><rect x="80" y="160" width="480" height="80" rx="18" fill="#FFFFFF" stroke="#E11D48" stroke-width="4"/><circle cx="160" cy="200" r="24" fill="#1E1B18"/><circle cx="320" cy="200" r="24" fill="#E11D48"/><circle cx="480" cy="200" r="24" fill="#C89457"/></g></svg>',
                },
              ],
            }),
          };
        }
        if (contents.includes('Clickbait Thumbnail & Cover Designer')) {
          return {
            text: JSON.stringify({
              stylePreset: 'PLUM_DEBATE_HOOK',
              topLine: 'I TAPPED',
              accentLine: 'PAY 3 TIMES.',
              bottomBanner: 'How much money is gone?',
              leftStamp: 'PAY',
              rightStamp: '5000',
              phoneTitle: 'APP A',
              phoneHeadline: 'Rs 5,000',
              phoneAlert: 'No answer...',
            }),
          };
        }
        if (contents.includes('Anti-Hallucination & Diversity QA Critic')) {
          criticCalls += 1;
          if (criticCalls === 1) {
            return {
              text: JSON.stringify({
                passed: false,
                diversityScore: 6,
                hallucinationRisk: 'LOW',
                routeBackTo: 'art_director',
                critique: 'Make palette warmer.',
              }),
            };
          }
          return {
            text: JSON.stringify({
              passed: true,
              diversityScore: 9,
              hallucinationRisk: 'LOW',
              routeBackTo: 'NONE',
              critique: 'Unique metaphor, valid custom SVGs, strong hook.',
            }),
          };
        }
        throw new Error(`Unexpected prompt in test mock: ${contents.slice(0, 80)}`);
      },
    },
  };

  const started = await startAgenticGeneration(
    'u-1',
    {
      format: 'VIDEO',
      brandId: 'b-ag-1',
      topic: 'Why queues save APIs',
      targetDurationSec: 45,
      async: true,
    },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      returnPipelinePromise: true,
      dispatchRemotion: async ({ contentId }) => {
        dispatchedId = contentId;
        return { dispatched: true };
      },
    }
  );

  assert.equal(started.generating, true);
  await started.pipelinePromise;

  assert.equal(dispatchedId, 'cnt-ag-1');
  assert.equal(artCalls, 2); // initial + 1 QA Critic revision cycle!
  assert.equal(storedContent.agentTrace.status, 'DONE');
  assert.equal(storedContent.agentTrace.revisionCount, 1);
  // DARK_BLUEPRINT was banned -> Art Director rotated away automatically
  assert.notEqual(storedAsset.slideData.themeTokens.id, 'DARK_BLUEPRINT');
  assert.equal(storedAsset.slideData.agentIllustrations.length, 2);
  assert.ok(storedAsset.slideData.agentIllustrations[0].svgMarkup.includes('Cafe') || storedAsset.slideData.agentIllustrations[0].conceptTitle === 'Cafe Counter Ticket');

  // Test rerunContentAgentStep starting from art_director (mid-pipeline!) with language='UR' preserves title/scenes/body & switches engine + voice language!
  const rerunArt = await rerunContentAgentStep(
    'u-1',
    'cnt-ag-1',
    { stepId: 'art_director', instruction: 'Switch to Cartoon 3D', language: 'UR', async: true },
    {
      prisma: mockPrisma,
      aiClient: fakeAiClient,
      returnPipelinePromise: true,
      dispatchRemotion: async ({ contentId }) => {
        dispatchedId = contentId;
        return { dispatched: true };
      },
    }
  );

  assert.equal(rerunArt.generating, true);
  await rerunArt.pipelinePromise;
  const noveltyStep = storedContent.agentTrace.steps.find((s) => s.id === 'novelty_scout');
  assert.equal(noveltyStep.status, 'DONE');
  assert.equal(storedContent.agentTrace.status, 'DONE');
  assert.equal(storedContent.language, 'UR');
  assert.equal(storedAsset.slideData.language, 'UR');
  assert.equal(storedAsset.slideData.preferredEngine, 'CARTOON_3D');
  assert.equal(storedContent.title, 'Why Order Tickets Save Slow APIs');
  assert.equal(storedAsset.slideData.scenes.length, 2);

  // Verify rerun route auth
  const app = createApp({ checkDb: async () => true });
  const unauthRerun = await request(app)
    .post('/api/content/cnt-ag-1/rerun-agent-step')
    .send({ stepId: 'story_concept' });
  assert.equal(unauthRerun.statusCode, 401);
});

test('computeVisualBudget enforces <=30s (1-2), 31-60s (2), and >60s Manager range, and buildStoryExplainerHtml supports BANG_CARD & CHARACTER_STAGE', () => {
  const shortUnder30 = computeVisualBudget(25);
  assert.ok(shortUnder30.target >= 1 && shortUnder30.target <= 2);

  const mid45 = computeVisualBudget(45);
  assert.equal(mid45.target, 2);

  const long150 = computeVisualBudget(150);
  assert.ok(long150.target >= 3 && long150.target <= 5);

  const hybridHtml = buildStoryExplainerHtml({
    brandName: 'Jawad Iqbal',
    videoTitle: 'Hybrid Mix Test',
    segments: [
      { type: 'scene', storyMode: 'BANG_CARD', start: 0, end: 4, duration: 4, headline: 'Fast Bang Card', visualCodeOrStat: '202 OK' },
      { type: 'scene', storyMode: 'CHARACTER_STAGE', start: 4, end: 8, duration: 4, headline: 'Cartoon Reaction', subtext: 'Why did it stall?' },
    ],
    totalDurationSec: 8,
  });
  assert.ok(hybridHtml.includes('BANG_CARD'));
  assert.ok(hybridHtml.includes('CHARACTER_STAGE'));
});

test('Agentic TEXT & GRAPHIC formats populate agentTrace, enforce zero-URL rule on Facebook, and render themed custom SVG PNG', async () => {
  let savedText = null;
  let savedGraphic = null;
  let savedAsset = null;

  const brand = {
    id: 'b-ag-2',
    userId: 'u-1',
    name: 'Personal Brand',
    description: 'Systems Architect',
    brandType: 'PERSONAL',
    contentPillars: ['Backend'],
    topics: ['Caching'],
  };

  const mockPrisma = {
    brand: { findFirst: async () => brand },
    socialAccount: {
      findFirst: async () => ({ id: 'acc-fb', platform: 'FACEBOOK', userId: 'u-1' }),
    },
    content: {
      findMany: async () => [],
      findFirst: async () => ({ ...savedGraphic, brand, mediaAsset: savedAsset }),
      create: async ({ data }) => {
        const row = { id: 'cnt-m-1', ...data };
        savedText = row;
        savedGraphic = row;
        return row;
      },
      update: async ({ data }) => {
        savedText = { ...savedText, ...data };
        savedGraphic = { ...savedGraphic, ...data };
        return savedText;
      },
    },
    mediaAsset: {
      create: async ({ data }) => {
        savedAsset = { id: 'med-m-1', ...data };
        return savedAsset;
      },
      update: async ({ data }) => {
        savedAsset = { ...savedAsset, ...data };
        return savedAsset;
      },
    },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn) => fn(mockPrisma),
  };

  const aiClient = {
    models: {
      generateContent: async ({ contents }) => {
        if (contents.includes('Novelty & Angle Scout')) {
          return {
            text: JSON.stringify({
              chosenAngle: 'Local sticky notes vs archive trips',
              viewerPainPoint: 'Database melts on hot reads',
              keyInsight: 'Cache hot reads near compute',
              avoidedTropes: [],
            }),
          };
        }
        if (contents.includes('Analogy & Story Concept Agent')) {
          return {
            text: JSON.stringify({
              everydayMetaphor: 'Sticky note on desk vs walking down three flights of stairs',
              metaphorProps: ['Sticky note', 'Filing cabinet'],
              openingTension: 'Walking stairs for the exact same phone number',
              binaryDebateQuestion: 'Redis or in-memory LRU cache?',
            }),
          };
        }
        if (contents.includes('Visual Theme & Art Director')) {
          return {
            text: JSON.stringify({
              themeId: 'SWISS_EDITORIAL',
              chosenEngine: 'STORY_EXPLAINER',
              recommendedVisualCount: 1,
              visualRationale: 'Clean light editorial contrast',
              typographyVibe: 'Bold Swiss',
              sceneDirections: [
                { sceneIndex: 0, layoutStyle: 'CUSTOM_SCENE', visualSubject: 'Desk sticky note vs filing room', animationStyle: 'fade' },
              ],
            }),
          };
        }
        if (contents.includes('Custom Vector Prop & Diagram Illustrator')) {
          return {
            text: JSON.stringify({
              illustrations: [
                {
                  slotKey: 'card-hero',
                  conceptTitle: 'Sticky Note Cache',
                  svgMarkup:
                    '<svg viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg"><rect x="60" y="80" width="220" height="220" rx="16" fill="#CCFBF1" stroke="#0F766E" stroke-width="4"/><circle cx="480" cy="190" r="80" fill="#E11D48"/><line x1="290" y1="190" x2="390" y2="190" stroke="#0F172A" stroke-width="5"/></svg>',
                },
              ],
            }),
          };
        }
        if (contents.includes('Clickbait Thumbnail & Cover Designer')) {
          return {
            text: JSON.stringify({
              stylePreset: 'PLUM_DEBATE_HOOK',
              topLine: 'I TAPPED',
              accentLine: 'PAY 3 TIMES.',
              bottomBanner: 'How much money is gone?',
              leftStamp: 'PAY',
              rightStamp: '5000',
              phoneTitle: 'APP A',
              phoneHeadline: 'Rs 5,000',
              phoneAlert: 'No answer...',
            }),
          };
        }
        if (contents.includes('Anti-Hallucination & Diversity QA Critic')) {
          return {
            text: JSON.stringify({
              passed: true,
              diversityScore: 9,
              hallucinationRisk: 'LOW',
              routeBackTo: 'NONE',
              critique: 'Clean and distinct.',
            }),
          };
        }
        if (/graphic card/i.test(contents)) {
          return {
            text: JSON.stringify({
              title: 'The Sticky Note Cache Rule',
              hook: 'Stop running to the filing cabinet on every lookup.',
              body: 'Practical caching trade-offs for backend engineers building APIs cleanly under heavy read load.',
              hashtags: ['#Backend', '#Caching'],
              contentPillar: 'Backend',
              card: {
                eyebrow: 'CACHING',
                headline: 'Sticky Notes Beat Staircases',
                highlightPhrase: 'Sticky Notes',
                subtext: 'Keep hot keys right beside your application worker.',
                bullets: ['Bounded TTL prevents stale reads', 'Cache-aside simplifies writes', 'Watch thundering herd spikes'],
                ctaBadge: 'ARCHITECTURE',
                footerTag: '#Backend',
              },
              reasoning: 'Graphic post ready.',
            }),
          };
        }
        return {
          text: JSON.stringify({
            title: 'Facebook Cache Question',
            hook: 'Do you cache in Redis or in-process memory?',
            body: 'Check https://example.com for details! Most backend bottlenecks come from repeating the exact same read query on every single user page load cleanly.',
            hashtags: ['#Backend', '#Engineering'],
            contentPillar: 'Backend',
            suggestedPostingTime: '14:00',
            reasoning: 'Native Facebook debate post.',
          }),
        };
      },
    },
  };

  await startAgenticGeneration(
    'u-1',
    {
      format: 'TEXT',
      brandId: 'b-ag-2',
      socialAccountId: 'acc-fb',
      topic: 'Caching',
      async: false,
    },
    { prisma: mockPrisma, aiClient }
  );

  assert.equal(savedText.agentTrace.status, 'DONE');
  assert.ok(!/https?:\/\//i.test(savedText.body), 'Expected zero URLs in Facebook text post');

  const graphicRes = await startAgenticGeneration(
    'u-1',
    {
      format: 'GRAPHIC',
      brandId: 'b-ag-2',
      topic: 'Caching',
      async: false,
    },
    { prisma: mockPrisma, aiClient }
  );

  assert.equal(savedGraphic.agentTrace.status, 'DONE');
  assert.equal(savedAsset.assetType, 'GRAPHIC_CARD_PNG');
  assert.ok(savedAsset.sizeBytes > 15000);
  assert.equal(savedAsset.binaryData.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(graphicRes.item.mediaAsset.slideData.theme.id, 'SWISS_EDITORIAL');

  // Also test rerunContentAgentStep from custom_illustrator on GRAPHIC (verifies card hydration works cleanly)
  const rerunGraphic = await rerunContentAgentStep(
    'u-1',
    'cnt-m-1',
    { stepId: 'custom_illustrator', instruction: 'Keep sticky note sharp', async: false },
    { prisma: mockPrisma, aiClient }
  );
  assert.equal(rerunGraphic.item.mediaAsset.assetType, 'GRAPHIC_CARD_PNG');
  assert.equal(savedGraphic.title, 'The Sticky Note Cache Rule');
});

test('Clickbait Thumbnail renderer generates crisp PNGs across all 4 presets (9:16 & 16:9), serves via media service, and uploads on YouTube', async () => {
  const { renderClickbaitThumbnailPngBuffer, THUMBNAIL_STYLE_PRESETS } = await import(
    '../src/modules/media/thumbnail.renderer.js'
  );
  const { getMediaThumbnailPng, getVideoJobPayload } = await import(
    '../src/modules/media/media.service.js'
  );
  const { createYouTubeClient } = await import('../src/modules/youtube/youtube.client.js');

  for (const preset of THUMBNAIL_STYLE_PRESETS) {
    const pngPortrait = renderClickbaitThumbnailPngBuffer({
      thumbnailSpec: {
        stylePreset: preset,
        topLine: 'BANK APPS',
        accentLine: 'ALERT!',
        bottomBanner: 'PAISA KHATRE MEIN?',
        leftStamp: 'BOOKED!',
        rightStamp: 'BOOKED!',
        phoneTitle: 'MY BANK',
        phoneHeadline: 'Rs 85,000',
        phoneAlert: 'App not available',
      },
      brandName: 'Jawad Iqbal',
      aspectRatio: '9:16',
    });
    assert.equal(pngPortrait.subarray(1, 4).toString('ascii'), 'PNG');
    assert.ok(pngPortrait.length > 20000, `${preset} portrait PNG should be substantial`);
  }

  const pngLandscape = renderClickbaitThumbnailPngBuffer({
    thumbnailSpec: {
      stylePreset: 'YELLOW_GRID_SHOCK',
      topLine: 'API DOWN?',
      accentLine: 'THIEVES BUSY',
      bottomBanner: 'Check your idempotency keys!',
    },
    aspectRatio: '16:9',
  });
  assert.equal(pngLandscape.subarray(1, 4).toString('ascii'), 'PNG');
  assert.ok(pngLandscape.length > 15000);

  const mockAsset = {
    id: 'med-th-1',
    contentId: 'cnt-th-1',
    assetType: 'SHORT_VIDEO_MP4',
    title: 'Idempotency Keys',
    slideData: {
      aspectRatio: '9:16',
      thumbnailSpec: {
        stylePreset: 'SUNBURST_ALERT',
        topLine: 'PAID 3 TIMES?',
        accentLine: 'ONE BUG!',
        bottomBanner: 'How much money is gone?',
      },
    },
    content: {
      id: 'cnt-th-1',
      title: 'Paid 3 Times',
      language: 'UR',
      brand: { name: 'Jawad Iqbal', brandType: 'PERSONAL', description: 'AI Engineer' },
    },
  };
  const mockPrisma = {
    mediaAsset: { findFirst: async () => mockAsset },
    content: { findFirst: async () => ({ ...mockAsset.content, mediaAsset: mockAsset }) },
  };

  const thumbFile = await getMediaThumbnailPng('u-1', 'cnt-th-1', mockPrisma);
  assert.equal(thumbFile.mimeType, 'image/png');
  assert.equal(thumbFile.buffer.subarray(1, 4).toString('ascii'), 'PNG');

  const payload = await getVideoJobPayload('cnt-th-1', mockPrisma);
  assert.ok(payload.videoScript.thumbnailSvg.includes('<svg'));
  assert.ok(payload.videoScript.thumbnailSvg.includes('PAID 3 TIMES?'));

  let calledUrl = '';
  const yt = createYouTubeClient({
    fetchImpl: async (url) => {
      calledUrl = String(url);
      return new Response(JSON.stringify({ items: [{ default: { url: 'https://yt.img/thumb.png' } }] }), {
        status: 200,
      });
    },
  });
  await yt.setVideoThumbnail({
    accessToken: 'tok',
    videoId: 'vid-123',
    pngBuffer: thumbFile.buffer,
  });
  assert.ok(calledUrl.includes('thumbnails/set?videoId=vid-123'));
});
