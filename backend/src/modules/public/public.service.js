import { GoogleGenAI, Type } from '@google/genai';
import { getPrisma } from '../../config/prisma.js';
import { getEnv } from '../../config/env.js';
import { BadRequestError, NotFoundError, ServiceUnavailableError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { buildPublicHooksPrompt } from '../ai/blogDraft.prompt.js';

const HOOKS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    hooks: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['hooks'],
};

/**
 * Run Gemini with a hard timeout and token usage logging.
 */
export async function generateWithGeminiTimeout(
  prompt,
  { timeoutMs = 15000, maxOutputTokens = 1000, temperature = 0.7, responseSchema, tools } = {}
) {
  const env = getEnv();
  if (!env.hasGeminiConfig) {
    throw new ServiceUnavailableError(
      'AI generation is currently unavailable on this environment.',
      'AI_UNAVAILABLE'
    );
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  const config = {
    maxOutputTokens,
    temperature,
    ...(responseSchema ? { responseMimeType: 'application/json', responseSchema } : {}),
    ...(tools ? { tools } : {}),
  };

  const call = ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: prompt,
    config,
  });

  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('gemini_timeout')), timeoutMs)
  );

  try {
    const response = await Promise.race([call, timeout]);
    logger.info('Public Gemini generation completed', {
      model: env.GEMINI_MODEL,
      promptTokens: response.usageMetadata?.promptTokenCount ?? null,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
    });
    return response.text ?? '';
  } catch (error) {
    if (error.message === 'gemini_timeout') {
      logger.warn('Gemini public request timed out', { timeoutMs });
      throw new ServiceUnavailableError(
        'AI took too long to respond. Please try again in a moment.',
        'GEMINI_TIMEOUT'
      );
    }
    const status = error?.status || error?.statusCode;
    if (status === 429) {
      throw new ServiceUnavailableError(
        'Free tool AI capacity is temporarily busy. Please try again shortly.',
        'AI_QUOTA_EXHAUSTED'
      );
    }
    throw error;
  }
}

export async function listPublishedPosts({ fields } = {}) {
  const prisma = getPrisma();
  const fieldSet = new Set(
    String(fields || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const posts = await prisma.blogPost.findMany({
    where: {
      destination: 'PLATFORM',
      status: 'published',
      reviewedBy: { not: null },
    },
    orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
    take: 200,
    include: {
      author: {
        select: { name: true, slug: true, bio: true, linkedinUrl: true },
      },
    },
  });

  if (fieldSet.has('slug')) {
    return posts.map((post) => ({
      slug: post.slug,
      updatedAt: post.updatedAt,
      updated_at: post.updatedAt,
    }));
  }

  return posts.map((post) => ({
    slug: post.slug,
    title: post.title,
    description: post.description,
    primaryKeyword: post.primaryKeyword,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    published_at: post.publishedAt,
    updated_at: post.updatedAt,
    author: post.author?.name || 'Muhammad Jawad Iqbal',
    reviewedBy: post.reviewedBy,
  }));
}

export async function getPublishedPostBySlug(slug) {
  const prisma = getPrisma();
  const post = await prisma.blogPost.findFirst({
    where: {
      slug,
      destination: 'PLATFORM',
      status: 'published',
      reviewedBy: { not: null },
    },
    include: {
      author: true,
    },
  });

  if (!post) {
    throw new NotFoundError('Article not found');
  }

  return {
    slug: post.slug,
    title: post.title,
    description: post.description,
    bodyMd: post.bodyMd,
    body_md: post.bodyMd,
    faq: Array.isArray(post.faq) ? post.faq : [],
    primaryKeyword: post.primaryKeyword,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    published_at: post.publishedAt,
    updated_at: post.updatedAt,
    reviewedBy: post.reviewedBy,
    authorName: post.author?.name || 'Muhammad Jawad Iqbal',
    author_name: post.author?.name || 'Muhammad Jawad Iqbal',
    authorSlug: post.author?.slug || 'jawad-iqbal',
    authorBio: post.author?.bio || '',
    author_bio: post.author?.bio || '',
    avatarUrl: post.author?.avatarUrl || null,
    linkedinUrl: post.author?.linkedinUrl || null,
    linkedin_url: post.author?.linkedinUrl || null,
  };
}

export async function listPublishedComparisons({ fields } = {}) {
  const prisma = getPrisma();
  const fieldSet = new Set(
    String(fields || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const items = await prisma.comparisonPage.findMany({
    where: { status: 'published' },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });

  if (fieldSet.has('slug')) {
    return items.map((item) => ({
      slug: item.slug,
      updatedAt: item.updatedAt,
      updated_at: item.updatedAt,
    }));
  }

  return items.map((item) => ({
    slug: item.slug,
    competitor: item.competitor,
    title: item.title,
    description: item.description,
    updatedAt: item.updatedAt,
    updated_at: item.updatedAt,
  }));
}

export async function getPublishedComparisonBySlug(slug) {
  const prisma = getPrisma();
  const item = await prisma.comparisonPage.findFirst({
    where: { slug, status: 'published' },
  });
  if (!item) {
    throw new NotFoundError('Comparison page not found');
  }
  return {
    slug: item.slug,
    competitor: item.competitor,
    title: item.title,
    description: item.description,
    bodyMd: item.bodyMd,
    body_md: item.bodyMd,
    updatedAt: item.updatedAt,
    updated_at: item.updatedAt,
  };
}

export async function createContactSubmission({ name, email, message }) {
  const prisma = getPrisma();
  const saved = await prisma.contactMessage.create({
    data: {
      name: name?.trim() || null,
      email: email.trim().toLowerCase(),
      message: message.trim(),
    },
  });
  return { id: saved.id, createdAt: saved.createdAt };
}

export async function generatePublicHooks({ topic, audience, tone }) {
  if (!topic || topic.trim().length < 3) {
    throw new BadRequestError('Please enter a topic of at least 3 characters.');
  }

  const prompt = buildPublicHooksPrompt({
    topic: topic.trim(),
    audience: audience?.trim(),
    tone: tone?.trim(),
  });

  const raw = await generateWithGeminiTimeout(prompt, {
    timeoutMs: 15000,
    maxOutputTokens: 900,
    temperature: 0.75,
    responseSchema: HOOKS_RESPONSE_SCHEMA,
  });

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ServiceUnavailableError('Could not parse generated hooks. Please retry.');
  }

  const hooks = Array.isArray(parsed?.hooks)
    ? parsed.hooks.map((h) => String(h).trim()).filter(Boolean).slice(0, 10)
    : [];

  if (hooks.length === 0) {
    throw new ServiceUnavailableError('No hooks were returned. Please try a clearer topic.');
  }

  return { hooks };
}
