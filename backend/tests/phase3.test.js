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

const { buildBrandSystemInstruction } = await import('../src/modules/ai/ai.prompts.js');
const { validateGeneratedPost, normalizeHashtags } = await import(
  '../src/modules/ai/ai.validator.js'
);
const {
  generateBrandPost,
  generateWeeklyBatchForBrand,
  AIQuotaExhaustedError,
} = await import('../src/modules/ai/ai.service.js');
const { findDuplicateOrSimilarPost } = await import('../src/utils/textSimilarity.js');
const { sanitizeContentForClient } = await import('../src/modules/content/content.service.js');
const { parseFeedXml } = await import('../src/modules/research/research.service.js');
const { createApp } = await import('../src/app.js');

const personalBrand = {
  id: 'brand-personal',
  slug: 'personal-linkedin',
  name: 'Personal LinkedIn',
  brandType: 'PERSONAL',
  description: 'Senior Software Engineer | Full-Stack Developer | AI Enthusiast',
  toneOfVoice: 'Authentic, conversational, practical',
  targetAudience: 'Software engineers and AI builders',
  contentPillars: ['Backend Architecture', 'Generative AI', 'Engineering Career'],
  topics: ['Node.js', 'Next.js', 'LangGraph'],
  languagePreferences: 'English primarily',
  hashtags: ['#SoftwareEngineering', '#NodeJS'],
  postingTime: '09:00',
  timezone: 'Asia/Karachi',
};

const companyBrand = {
  id: 'brand-hawkative',
  slug: 'hawkative-solutions',
  name: 'Hawkative Solutions',
  brandType: 'COMPANY',
  description: 'Technology solutions provider helping businesses improve digital presence.',
  toneOfVoice: 'Professional, customer-focused, clear',
  targetAudience: 'Small business owners and schools',
  contentPillars: ['Business Automation', 'School Management Systems'],
  topics: ['Custom software', 'Attendance automation'],
  languagePreferences: 'English',
  hashtags: ['#HawkativeSolutions', '#BusinessAutomation'],
  postingTime: '09:00',
  timezone: 'Asia/Karachi',
};

test('brand system instructions strictly separate personal vs company identities', () => {
  const personalPrompt = buildBrandSystemInstruction(personalBrand);
  const companyPrompt = buildBrandSystemInstruction(companyBrand);

  assert.match(personalPrompt, /Senior Software Engineer/);
  assert.match(companyPrompt, /NEVER write in first-person singular/);
  assert.match(companyPrompt, /NEVER invent customers, testimonials/);
});

test('validateGeneratedPost normalizes hashtags and blocks engagement bait / emoji spam', () => {
  const valid = validateGeneratedPost({
    title: 'Node.js Worker Locking',
    hook: 'Database-backed queues fail silently if two cron triggers lock the same job.',
    body: 'Database-backed queues fail silently if two cron triggers lock the same job.\n\nUse an atomic status transition with a lockedAt timestamp and idempotency keys so retries stay safe under concurrent GitHub Actions runs.',
    hashtags: ['nodejs', '#BackendEngineering', '#nodejs'],
    contentPillar: 'Backend Architecture',
    suggestedPostingTime: '09:00',
    reasoning: 'Targets backend reliability audience',
  });

  assert.deepEqual(valid.hashtags, ['#nodejs', '#BackendEngineering']);
  assert.deepEqual(normalizeHashtags([' AI ', '#ai', 'Next JS']), ['#AI', '#NextJS']);

  assert.throws(
    () =>
      validateGeneratedPost({
        title: 'Bad Bait Post',
        hook: 'Want my secret architecture template?',
        body: 'Want my secret architecture template? This long enough post describes something generic. Comment "YES" below for the link right now!',
        hashtags: ['#AI'],
        contentPillar: 'Generative AI',
        suggestedPostingTime: '09:00',
        reasoning: 'Test bait rejection',
      }),
    /engagement-bait/
  );

  assert.throws(
    () =>
      validateGeneratedPost({
        title: 'Emoji Spam Post',
        hook: 'Too many emojis hurt readability.',
        body: 'Too many emojis hurt readability across LinkedIn feeds when every single sentence has icons 🚀🔥💡🎯✨🎉😎.',
        hashtags: ['#AI'],
        contentPillar: 'Generative AI',
        suggestedPostingTime: '09:00',
        reasoning: 'Test emoji limit',
      }),
    /excessive emojis/
  );
});

test('generateBrandPost uses structured JSON output and retries once on duplicate detection', async () => {
  const duplicateBody =
    'Most background workers break because developers forget idempotency keys when scheduling jobs across retries and concurrent executions.';

  let callCount = 0;
  const mockAiClient = {
    models: {
      generateContent: async () => {
        callCount += 1;
        if (callCount === 1) {
          return {
            text: JSON.stringify({
              title: 'Duplicate Worker Idea',
              hook: 'Most background workers break because developers forget idempotency keys.',
              body: duplicateBody,
              hashtags: ['#NodeJS', '#Backend'],
              contentPillar: 'Backend Architecture',
              suggestedPostingTime: '09:00',
              reasoning: 'First attempt mirrors prior post',
            }),
          };
        }
        return {
          text: JSON.stringify({
            title: 'Structured JSON with Gemini',
            hook: 'Parsing markdown fences out of LLM responses is a brittle production anti-pattern.',
            body: 'Parsing markdown fences out of LLM responses is a brittle production anti-pattern.\n\nEnforcing responseMimeType and responseJsonSchema alongside Zod validation turns probabilistic text into deterministic API contracts.',
            hashtags: ['#GenerativeAI', '#TypeSafety', '#NodeJS'],
            contentPillar: 'Generative AI',
            suggestedPostingTime: '09:00',
            reasoning: 'Fresh angle after duplicate avoidance',
          }),
        };
      },
    },
  };

  const result = await generateBrandPost(
    {
      brand: personalBrand,
      recentPosts: [
        {
          id: 'old-1',
          title: 'Worker Idempotency',
          hook: 'Most background workers break because developers forget idempotency keys.',
          body: duplicateBody,
        },
      ],
    },
    { aiClient: mockAiClient }
  );

  assert.equal(callCount, 2);
  assert.equal(result.post.title, 'Structured JSON with Gemini');

  const exactCheck = findDuplicateOrSimilarPost({ body: duplicateBody }, [{ id: '1', body: duplicateBody }]);
  assert.equal(exactCheck.isDuplicate, true);
  assert.equal(exactCheck.reason, 'EXACT_DUPLICATE');
});

test('generateWeeklyBatchForBrand stops immediately when Gemini quota is exhausted', async () => {
  let calls = 0;
  const quotaClient = {
    models: {
      generateContent: async () => {
        calls += 1;
        if (calls === 1) {
          return {
            text: JSON.stringify({
              title: 'Attendance Automation Value',
              hook: 'Manual attendance registers quietly cost schools hours every week.',
              body: 'Manual attendance registers quietly cost schools hours every week.\n\nDigitizing daily attendance reduces administrative errors and gives school administrators real-time visibility without spreadsheet chaos.',
              hashtags: ['#HawkativeSolutions', '#SchoolManagement'],
              contentPillar: 'School Management Systems',
              suggestedPostingTime: '09:00',
              reasoning: 'Practical SMB value proposition',
            }),
          };
        }
        const err = new Error('RESOURCE_EXHAUSTED: Quota exceeded');
        err.status = 429;
        throw err;
      },
    },
  };

  const loggedEvents = [];
  const batch = await generateWeeklyBatchForBrand(
    { brand: companyBrand, userId: null, count: 3 },
    {
      aiClient: quotaClient,
      logActivity: async (entry) => {
        loggedEvents.push(entry);
      },
    }
  );

  assert.equal(calls, 2);
  assert.equal(batch.abortedDueToQuota, true);
  assert.equal(batch.generated.length, 1);
  assert.equal(loggedEvents[0].action, 'AI_QUOTA_EXHAUSTED');
  assert.throws(() => {
    throw new AIQuotaExhaustedError();
  });
});

test('sanitizeContentForClient removes private aiReasoning before returning to client', () => {
  const sanitized = sanitizeContentForClient({
    id: 'cnt-1',
    title: 'Test Post',
    body: 'Body text',
    aiReasoning: 'INTERNAL_SECRET_RATIONALE',
  });

  assert.equal('aiReasoning' in sanitized, false);
  assert.equal(sanitized.title, 'Test Post');
});

test('parseFeedXml parses RSS 2.0 and Atom feeds cleanly without inventing URLs', () => {
  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0">
      <channel>
        <title>Node.js Blog</title>
        <item>
          <title>Node.js 26 LTS Release</title>
          <link>https://nodejs.org/en/blog/release/v26</link>
          <pubDate>Tue, 15 Dec 2026 10:00:00 GMT</pubDate>
          <description>&lt;p&gt;Performance improvements and security fixes.&lt;/p&gt;</description>
        </item>
        <item>
          <title>Broken Item Without URL</title>
          <link>not-a-valid-url</link>
        </item>
      </channel>
    </rss>`;

  const rssItems = parseFeedXml(rssXml, { name: 'Node.js Blog', category: 'Backend' });
  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].sourceUrl, 'https://nodejs.org/en/blog/release/v26');
  assert.equal(rssItems[0].description, 'Performance improvements and security fixes.');

  const atomXml = `<?xml version="1.0" encoding="utf-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <title>Next.js App Router Caching Updates</title>
        <link rel="alternate" href="https://vercel.com/blog/nextjs-caching" />
        <updated>2026-12-10T08:00:00Z</updated>
        <summary>Faster builds and improved caching semantics.</summary>
      </entry>
    </feed>`;

  const atomItems = parseFeedXml(atomXml, { name: 'Vercel Blog', category: 'Next.js' });
  assert.equal(atomItems.length, 1);
  assert.equal(atomItems[0].sourceUrl, 'https://vercel.com/blog/nextjs-caching');
});

test('Phase 3 routes require authentication', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });

  const brandsRes = await request(app).get('/api/brands');
  const contentRes = await request(app).get('/api/content');
  const researchRes = await request(app).get('/api/research/ideas');

  assert.equal(brandsRes.statusCode, 401);
  assert.equal(contentRes.statusCode, 401);
  assert.equal(researchRes.statusCode, 401);
});
