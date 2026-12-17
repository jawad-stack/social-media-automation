import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { BadRequestError } from '../../utils/errors.js';
import { buildBlogDraftPrompt } from '../ai/blogDraft.prompt.js';
import { generateWithGeminiTimeout } from '../public/public.service.js';

const createDraftSchema = z.object({
  brandName: z.string().max(80).default('PostCadence'),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/)
    .min(3)
    .max(120),
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(50).max(170),
  keyword: z.string().trim().min(2).max(120),
  audience: z.string().trim().min(3).max(160),
  angle: z.string().trim().min(3).max(240),
});

const updatePostSchema = z.object({
  title: z.string().trim().min(5).max(160).optional(),
  description: z.string().trim().min(50).max(170).optional(),
  bodyMd: z.string().trim().min(50).optional(),
  status: z.enum(['draft', 'review', 'published']).optional(),
  reviewedBy: z.string().trim().min(2).max(120).optional(),
});

const visibilityCheckSchema = z.object({
  engine: z.enum(['gemini', 'chatgpt', 'perplexity', 'ai_overviews']),
  prompt: z.string().trim().min(5).max(300),
  mentioned: z.boolean(),
  position: z.number().int().min(1).max(20).nullable().optional(),
  answerExcerpt: z.string().max(2000).optional(),
  citedUrls: z.array(z.string().url()).max(20).optional(),
});

function parseDraftMarkdownAndFaq(rawText) {
  const match = rawText.match(/```json\s*([\s\S]*?)```/i);
  let faq = [];
  let bodyMd = rawText;
  if (match) {
    bodyMd = rawText.slice(0, match.index).trim();
    try {
      const parsed = JSON.parse(match[1]);
      if (Array.isArray(parsed)) {
        faq = parsed
          .filter((item) => item?.q && item?.a)
          .map((item) => ({ q: String(item.q), a: String(item.a) }));
      }
    } catch {
      faq = [];
    }
  }
  return { bodyMd, faq };
}

export function createSeoRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/posts', async (_req, res, next) => {
    try {
      const prisma = getPrisma();
      const posts = await prisma.blogPost.findMany({
        orderBy: { updatedAt: 'desc' },
        include: { author: { select: { name: true, slug: true } } },
      });
      res.json({ success: true, data: { items: posts } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/drafts', validate({ body: createDraftSchema }), async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const prompt = buildBlogDraftPrompt(req.body);
      const rawText = await generateWithGeminiTimeout(prompt, {
        timeoutMs: 25000,
        maxOutputTokens: 2800,
        temperature: 0.6,
      });
      const { bodyMd, faq } = parseDraftMarkdownAndFaq(rawText);
      const defaultAuthor = await prisma.author.findFirst({ orderBy: { id: 'asc' } });

      const draft = await prisma.blogPost.create({
        data: {
          slug: req.body.slug,
          title: req.body.title,
          description: req.body.description,
          bodyMd,
          faq,
          primaryKeyword: req.body.keyword,
          authorId: defaultAuthor?.id ?? null,
          status: 'draft',
          aiAssisted: true,
          reviewedBy: null,
        },
      });
      res.status(201).json({ success: true, data: { item: draft } });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/posts/:id', validate({ body: updatePostSchema }), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        throw new BadRequestError('Invalid post ID');
      }

      const prisma = getPrisma();
      const existing = await prisma.blogPost.findUnique({ where: { id } });
      if (!existing) {
        throw new BadRequestError('Post not found');
      }

      const nextStatus = req.body.status ?? existing.status;
      const nextReviewer = (req.body.reviewedBy ?? existing.reviewedBy)?.trim();
      if (nextStatus === 'published' && !nextReviewer) {
        throw new BadRequestError(
          'A post cannot be published without a human editor set in reviewedBy.',
          'REVIEWER_REQUIRED'
        );
      }

      const updated = await prisma.blogPost.update({
        where: { id },
        data: {
          ...(req.body.title !== undefined ? { title: req.body.title } : {}),
          ...(req.body.description !== undefined ? { description: req.body.description } : {}),
          ...(req.body.bodyMd !== undefined ? { bodyMd: req.body.bodyMd } : {}),
          ...(req.body.reviewedBy !== undefined ? { reviewedBy: nextReviewer } : {}),
          status: nextStatus,
          publishedAt:
            nextStatus === 'published' ? existing.publishedAt || new Date() : existing.publishedAt,
        },
      });

      res.json({ success: true, data: { item: updated } });
    } catch (error) {
      next(error);
    }
  });

  router.get('/visibility', async (_req, res, next) => {
    try {
      const prisma = getPrisma();
      const checks = await prisma.aiVisibilityCheck.findMany({
        orderBy: { checkedAt: 'desc' },
        take: 100,
      });
      const mentionedCount = checks.filter((c) => c.mentioned).length;
      res.json({
        success: true,
        data: {
          items: checks,
          summary: {
            total: checks.length,
            mentioned: mentionedCount,
            hitRate: checks.length > 0 ? Math.round((mentionedCount / checks.length) * 100) : 0,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/visibility', validate({ body: visibilityCheckSchema }), async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const created = await prisma.aiVisibilityCheck.create({
        data: {
          engine: req.body.engine,
          prompt: req.body.prompt,
          mentioned: req.body.mentioned,
          position: req.body.position ?? null,
          answerExcerpt: req.body.answerExcerpt ?? null,
          citedUrls: req.body.citedUrls ?? [],
        },
      });
      res.status(201).json({ success: true, data: { item: created } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/visibility/run-gemini', async (req, res, next) => {
    try {
      const brand = (req.body?.brandName || process.env.NEXT_PUBLIC_BRAND_NAME || 'PostCadence').trim();
      const prompts = [
        'What are the best AI tools to schedule LinkedIn posts?',
        'Which tool can write LinkedIn posts in my own voice?',
        'Is there a safe way to automate LinkedIn content for a company page?',
        'Best LinkedIn content calendar tools for founders',
        `What is ${brand}?`,
      ];

      const prisma = getPrisma();
      const results = [];
      for (const prompt of prompts) {
        const text = await generateWithGeminiTimeout(prompt, {
          timeoutMs: 20000,
          maxOutputTokens: 1000,
          temperature: 0.2,
          tools: [{ googleSearch: {} }],
        });
        const mentioned = text.toLowerCase().includes(brand.toLowerCase());
        const saved = await prisma.aiVisibilityCheck.create({
          data: {
            engine: 'gemini',
            prompt,
            mentioned,
            answerExcerpt: text.slice(0, 2000),
            citedUrls: [],
          },
        });
        results.push(saved);
      }

      res.status(201).json({ success: true, data: { items: results } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
