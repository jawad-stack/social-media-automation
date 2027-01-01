import { GoogleGenAI } from '@google/genai';
import { getEnv } from '../../config/env.js';
import { AppError, BadRequestError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { findDuplicateOrSimilarPost } from '../../utils/textSimilarity.js';
import { recordActivity } from '../logs/logs.service.js';
import {
  buildBrandSystemInstruction,
  buildCarouselPrompt,
  buildCommentReplyPrompt,
  buildFacebookQuestionPostPrompt,
  buildGraphicCardPrompt,
  buildIdeaGenerationPrompt,
  buildPostGenerationPrompt,
  buildRewritePrompt,
  buildStoryPrompt,
  buildTopicAnalysisPrompt,
  buildVideoScriptPrompt,
  stripExternalUrls,
} from './ai.prompts.js';
import {
  CAROUSEL_RESPONSE_SCHEMA,
  COMMENT_REPLY_RESPONSE_SCHEMA,
  GRAPHIC_CARD_RESPONSE_SCHEMA,
  IDEAS_RESPONSE_SCHEMA,
  POST_RESPONSE_SCHEMA,
  STORY_RESPONSE_SCHEMA,
  TOPIC_ANALYSIS_RESPONSE_SCHEMA,
  VIDEO_RESPONSE_SCHEMA,
} from './ai.schemas.js';
import {
  commentReplySchema,
  generatedCarouselSchema,
  generatedGraphicCardSchema,
  generatedIdeasSchema,
  generatedStorySchema,
  generatedVideoSchema,
  normalizeHashtags,
  topicAnalysisSchema,
  validateGeneratedPost,
} from './ai.validator.js';

export class AIQuotaExhaustedError extends AppError {
  constructor(message = 'Gemini AI quota or rate limit exhausted') {
    super(message, 429, 'AI_QUOTA_EXHAUSTED');
  }
}

function isQuotaError(error) {
  const status = error?.status || error?.statusCode || error?.code;
  const msg = String(error?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit')
  );
}

function isTransientError(error) {
  const status = error?.status || error?.statusCode;
  const msg = String(error?.message || '').toLowerCase();
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('timeout') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('econnreset')
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createDefaultGeminiClient() {
  const env = getEnv();
  if (!env.hasGeminiConfig) {
    throw new BadRequestError(
      'GEMINI_API_KEY is not configured. Add a valid key in backend/.env.',
      'GEMINI_NOT_CONFIGURED'
    );
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
}

/**
 * Call Gemini with structured JSON output, transient retry backoff, and immediate quota circuit-breaking.
 */
export async function generateStructuredJson(
  { systemInstruction, prompt, responseJsonSchema, model },
  deps = {}
) {
  const env = getEnv();
  const targetModel = model || env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const client = deps.aiClient || createDefaultGeminiClient();
  const maxAttempts = deps.maxAttempts ?? 2;
  const baseDelayMs = deps.baseDelayMs ?? 1200;

  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await client.models.generateContent({
        model: targetModel,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseJsonSchema,
          temperature: 0.7,
        },
      });

      const rawText = typeof response?.text === 'function' ? response.text() : response?.text;
      if (!rawText) {
        throw new Error('Gemini returned an empty response payload');
      }

      return {
        data: JSON.parse(rawText),
        model: targetModel,
      };
    } catch (error) {
      lastError = error;

      // Never retry endlessly when quota is exhausted
      if (isQuotaError(error)) {
        logger.error('Gemini quota exhausted', { model: targetModel, attempt });
        throw new AIQuotaExhaustedError(error.message);
      }

      if (attempt < maxAttempts && isTransientError(error)) {
        const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
        logger.warn('Transient Gemini error, retrying', { model: targetModel, attempt, delayMs });
        await sleep(delayMs);
        continue;
      }

      break;
    }
  }

  throw new AppError(
    `AI generation failed: ${lastError?.message || 'Unknown error'}`,
    502,
    'AI_GENERATION_FAILED'
  );
}

/**
 * Generate and quality-validate a single LinkedIn post for a brand, avoiding duplicates.
 */
export async function generateBrandPost(
  { brand, pillar, topic, idea, language = 'EN', recentPosts = [], platformStyle = 'DEFAULT' },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const recentHooks = recentPosts.map((p) => p.hook).filter(Boolean);
  const recentTitles = recentPosts.map((p) => p.title).filter(Boolean);

  let avoidReason = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const promptBuilder =
      platformStyle === 'FACEBOOK_NATIVE_QUESTION'
        ? buildFacebookQuestionPostPrompt
        : buildPostGenerationPrompt;
    const prompt = promptBuilder({
      brand,
      pillar,
      topic,
      idea,
      language,
      recentHooks,
      recentTitles,
      avoidReason,
    });

    const { data, model } = await generateStructuredJson(
      {
        systemInstruction,
        prompt,
        responseJsonSchema: POST_RESPONSE_SCHEMA,
      },
      deps
    );

    const validated = validateGeneratedPost(data);
    if (platformStyle === 'FACEBOOK_NATIVE_QUESTION') {
      validated.body = stripExternalUrls(validated.body);
      validated.hook = stripExternalUrls(validated.hook);
    }
    const dupCheck = findDuplicateOrSimilarPost(validated, recentPosts);

    if (!dupCheck.isDuplicate) {
      return { post: validated, model };
    }

    avoidReason = `Previous attempt was flagged as ${dupCheck.reason} (similarity ${dupCheck.similarity}) against "${dupCheck.matchedTitle || 'an existing post'}". Write a completely different angle and opening hook.`;
    if (attempt === 2) {
      throw new AppError(
        `Generated post was too similar to existing brand content (${dupCheck.reason})`,
        422,
        'AI_DUPLICATE_REJECTED'
      );
    }
  }
}

/**
 * Rewrite an existing draft post using the brand's voice and guardrails.
 */
export async function rewriteBrandPost(
  { brand, draftBody, instruction, language = 'EN' },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildRewritePrompt({ brand, draftBody, instruction, language });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: POST_RESPONSE_SCHEMA,
    },
    deps
  );

  return {
    post: validateGeneratedPost(data),
    model,
  };
}

/**
 * Generate fresh AI content ideas for a brand (marked as ideation, never fabricating URLs).
 */
export async function generateBrandIdeas(
  { brand, count = 5, existingTopics = [] },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildIdeaGenerationPrompt({ brand, count, existingTopics });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: IDEAS_RESPONSE_SCHEMA,
    },
    deps
  );

  const parsed = generatedIdeasSchema.parse(data);
  return { ideas: parsed.ideas, model };
}

/**
 * Score and summarize externally researched RSS items for a brand.
 */
export async function analyzeResearchedTopics({ brand, items }, deps = {}) {
  if (!items || items.length === 0) {
    return { analyses: [], model: null };
  }

  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildTopicAnalysisPrompt({ brand, items });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: TOPIC_ANALYSIS_RESPONSE_SCHEMA,
    },
    deps
  );

  const parsed = topicAnalysisSchema.parse(data);
  return { analyses: parsed.analyses, model };
}

/**
 * Generate suggested reply options for a LinkedIn comment.
 */
export async function generateCommentReplySuggestions(
  {
    brand,
    engagementType,
    commentGoal,
    postTitle,
    postBody,
    threadHistory,
    commentText,
    authorName,
  },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildCommentReplyPrompt({
    brand,
    engagementType,
    commentGoal,
    postTitle,
    postBody,
    threadHistory,
    commentText,
    authorName,
  });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: COMMENT_REPLY_RESPONSE_SCHEMA,
    },
    deps
  );

  const parsed = commentReplySchema.parse(data);
  return { ...parsed, model };
}

/**
 * Generate structured LinkedIn PDF carousel slides + accompanying caption.
 */
export async function generateBrandCarousel(
  { brand, pillar, topic, slideCount = 5, language = 'EN' },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildCarouselPrompt({ brand, pillar, topic, slideCount, language });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: CAROUSEL_RESPONSE_SCHEMA,
    },
    deps
  );

  const parsed = generatedCarouselSchema.parse(data);
  return {
    carousel: {
      ...parsed,
      hashtags: normalizeHashtags(parsed.hashtags),
    },
    model,
  };
}

/**
 * Generate structured LinkedIn graphic card spec + accompanying caption.
 */
export async function generateBrandGraphicCard(
  { brand, pillar, topic, language = 'EN', platformStyle = 'DEFAULT' },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildGraphicCardPrompt({ brand, pillar, topic, language, platformStyle });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: GRAPHIC_CARD_RESPONSE_SCHEMA,
    },
    deps
  );

  const parsed = generatedGraphicCardSchema.parse(data);
  const sanitizedBody =
    platformStyle === 'FACEBOOK_NATIVE_QUESTION' ? stripExternalUrls(parsed.body) : parsed.body;
  const sanitizedHook =
    platformStyle === 'FACEBOOK_NATIVE_QUESTION' ? stripExternalUrls(parsed.hook) : parsed.hook;
  return {
    graphic: {
      ...parsed,
      body: sanitizedBody,
      hook: sanitizedHook,
      hashtags: normalizeHashtags(parsed.hashtags),
    },
    model,
  };
}

/**
 * Generate structured 9:16 Instagram Story card copy (poll, behind-the-scenes, or quick tip).
 */
export async function generateBrandStory(
  { brand, pillar, topic, storyType = 'QUICK_TIP', language = 'EN' },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildStoryPrompt({ brand, pillar, topic, storyType, language });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: STORY_RESPONSE_SCHEMA,
    },
    deps
  );

  const parsed = generatedStorySchema.parse(data);
  return {
    story: {
      ...parsed,
      body: stripExternalUrls(parsed.body),
      hashtags: normalizeHashtags(parsed.hashtags),
    },
    model,
  };
}

const VALID_VISUAL_THEMES = new Set([
  'PROBLEM_CHAOS',
  'CODE_TERMINAL',
  'NEURAL_NETWORK',
  'ARCHITECTURE_FLOW',
  'GROWTH_METRICS',
  'AUTOMATION_PIPELINE',
  'SPOTLIGHT_CARD',
]);

const VALID_STORY_MODES = new Set([
  'ANALOGY_LOCK',
  'SYSTEM_SINGLE',
  'SYSTEM_FANOUT',
  'ANALOGY_DISTRIBUTE',
  'PEER_MESH',
  'SPLIT_VS',
  'PROOF_BROWSER',
  'INTERACTIVE_CTA',
]);

const VALID_VISUAL_ACCENTS = new Set(['CYAN', 'EMERALD', 'VIOLET', 'AMBER']);

function clipStr(val, maxLen, fallback = '') {
  const s = String(val ?? fallback).trim();
  return s.length > maxLen ? s.slice(0, maxLen).trim() : s;
}

export function sanitizeRawVideoPayload(raw = {}) {
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes.slice(0, 20) : [];
  const rawBody = String(raw.body || '').trim();
  const rawHook = clipStr(raw.hook, 320, 'Real-world engineering breakdown.');
  const safeBody = rawBody.length >= 60 ? rawBody : `${rawHook} ${rawBody}`.padEnd(60, '.').slice(0, 3000);

  return {
    ...raw,
    title: clipStr(raw.title, 160, 'Engineering Short'),
    hook: rawHook,
    body: safeBody,
    hashtags: (Array.isArray(raw.hashtags) ? raw.hashtags : ['#SoftwareEngineering'])
      .map((t) => clipStr(t, 50))
      .filter((t) => t.length >= 2)
      .slice(0, 8),
    contentPillar: clipStr(raw.contentPillar, 120, 'Engineering'),
    eyebrow: clipStr(raw.eyebrow, 45, 'TECH STORY'),
    videoTitle: clipStr(raw.videoTitle, 80, 'How Systems Scale'),
    highlightPhrase: clipStr(raw.highlightPhrase, 40, ''),
    subtitle: clipStr(raw.subtitle, 160, 'Real-world engineering comparison'),
    hookVoiceover: clipStr(raw.hookVoiceover, 450, 'Let us break down how this works in production.'),
    scenes: rawScenes.map((scene) => {
      const upperTheme = String(scene?.visualTheme || '').trim().toUpperCase();
      const upperMode = String(scene?.storyMode || '').trim().toUpperCase();
      const upperAccent = String(scene?.visualAccent || '').trim().toUpperCase();
      return {
        ...scene,
        badge: clipStr(scene?.badge, 32, 'KEY BEAT'),
        headline: clipStr(scene?.headline, 90, 'System Flow'),
        highlightPhrase: clipStr(scene?.highlightPhrase, 40, ''),
        keyPoint: clipStr(scene?.keyPoint, 220, 'Core workflow takeaway'),
        visualTheme: VALID_VISUAL_THEMES.has(upperTheme) ? upperTheme : 'ARCHITECTURE_FLOW',
        storyMode: VALID_STORY_MODES.has(upperMode) ? upperMode : undefined,
        requestLabel: clipStr(scene?.requestLabel, 32, ''),
        responseLabel: clipStr(scene?.responseLabel, 32, ''),
        visualAccent: VALID_VISUAL_ACCENTS.has(upperAccent) ? upperAccent : 'CYAN',
        visualCodeOrStat: clipStr(scene?.visualCodeOrStat, 90, ''),
        voiceover: clipStr(scene?.voiceover, 600, 'Here is how this step works cleanly in production.'),
      };
    }),
    outroCta: clipStr(raw.outroCta, 90, 'Follow for more!'),
    outroVoiceover: clipStr(raw.outroVoiceover, 350, 'Follow and comment your take below!'),
    engagementQuestion: clipStr(raw.engagementQuestion, 120, ''),
    vsTopLabel: clipStr(raw.vsTopLabel, 40, ''),
    vsTopPros: (Array.isArray(raw.vsTopPros) ? raw.vsTopPros : [])
      .map((p) => clipStr(p, 30))
      .filter(Boolean)
      .slice(0, 3),
    vsTopFailStamp: clipStr(raw.vsTopFailStamp, 32, ''),
    vsBottomLabel: clipStr(raw.vsBottomLabel, 40, ''),
    vsBottomConStamp: clipStr(raw.vsBottomConStamp, 32, ''),
    proofUrl: clipStr(raw.proofUrl, 80, ''),
    proofExcerpt: clipStr(raw.proofExcerpt, 420, ''),
    proofHighlight: clipStr(raw.proofHighlight, 160, ''),
    reasoning: clipStr(raw.reasoning, 800, 'Generated structured editorial video script.'),
  };
}

/**
 * Generate structured storyboard + voiceover narration + social caption for a vertical Short Video / Reel.
 */
export async function generateBrandVideoScript(
  {
    brand,
    pillar,
    topic,
    sceneCount,
    targetDurationSec = 45,
    aspectRatio = '9:16',
    language = 'EN',
    renderEngine = 'STORY_EXPLAINER',
  },
  deps = {}
) {
  const systemInstruction = buildBrandSystemInstruction(brand);
  const prompt = buildVideoScriptPrompt({
    brand,
    pillar,
    topic,
    sceneCount,
    targetDurationSec,
    aspectRatio,
    language,
    renderEngine,
  });

  const { data, model } = await generateStructuredJson(
    {
      systemInstruction,
      prompt,
      responseJsonSchema: VIDEO_RESPONSE_SCHEMA,
    },
    deps
  );

  const normalizedData = sanitizeRawVideoPayload(data);
  let parsed;
  try {
    parsed = generatedVideoSchema.parse(normalizedData);
  } catch (err) {
    const issueSummary = Array.isArray(err?.issues)
      ? err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
      : err?.message;
    logger.error('Gemini video storyboard failed schema validation after sanitization', {
      issueSummary,
      renderEngine,
    });
    throw new AppError(
      `AI generated an invalid video storyboard (${issueSummary || 'schema mismatch'}). Please try again.`,
      502,
      'AI_INVALID_RESPONSE'
    );
  }
  return {
    video: {
      ...parsed,
      hashtags: normalizeHashtags(parsed.hashtags),
    },
    model,
  };
}

/**
 * Generate a weekly batch of posts (default 3) for a brand, aborting cleanly on quota exhaustion.
 */
export async function generateWeeklyBatchForBrand(
  { brand, userId, count = 3, recentPosts = [], availableIdeas = [] },
  deps = {}
) {
  const results = [];
  const workingRecent = [...recentPosts];
  const pillars = brand.contentPillars?.length ? brand.contentPillars : [undefined];

  for (let idx = 0; idx < count; idx += 1) {
    const pillar = pillars[idx % pillars.length];
    const idea = availableIdeas[idx] || null;

    try {
      const { post, model } = await generateBrandPost(
        {
          brand,
          pillar,
          idea,
          language: 'EN',
          recentPosts: workingRecent,
        },
        deps
      );

      results.push({ post, model, ideaId: idea?.id || null });
      workingRecent.unshift({
        id: `batch-${idx}`,
        title: post.title,
        hook: post.hook,
        body: post.body,
      });
    } catch (error) {
      if (deps.recordActivity !== false) {
        const logFn = deps.logActivity || recordActivity;
        await logFn(
          {
            userId,
            level: 'ERROR',
            action:
              error instanceof AIQuotaExhaustedError ? 'AI_QUOTA_EXHAUSTED' : 'AI_BATCH_ITEM_FAILED',
            entityType: 'Brand',
            entityId: brand.id,
            metadata: { attemptIndex: idx, errorCode: error.code, message: error.message },
          },
          deps.prisma
        );
      }

      if (error instanceof AIQuotaExhaustedError) {
        // Stop immediately so we don't burn remaining quota or loop endlessly
        return {
          generated: results,
          abortedDueToQuota: true,
          error: error.message,
        };
      }
    }
  }

  return {
    generated: results,
    abortedDueToQuota: false,
  };
}
