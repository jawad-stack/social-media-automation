import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { discoverPortfolioBlogTrends } from '../research/research.service.js';
import {
  generatePortfolioBlogPost,
  getOrCreatePersonalSiteConfig,
  publishPortfolioPostNow,
  runDuePortfolioBlogPublishingJob,
  sanitizeSiteConfig,
  updatePersonalSiteConfig,
  verifyPersonalSiteGithubConnection,
} from './blogAutopilot.service.js';

const updateConfigSchema = z.object({
  siteName: z.string().trim().min(2).max(120).optional(),
  siteUrl: z.string().trim().url().optional(),
  githubOwner: z.string().trim().min(1).max(80).optional(),
  githubRepo: z.string().trim().min(1).max(100).optional(),
  githubBranch: z.string().trim().min(1).max(80).optional(),
  postsFilePath: z.string().trim().min(3).max(200).optional(),
  githubToken: z.string().max(400).nullable().optional(),
  toneOfVoice: z.string().trim().min(10).max(600).optional(),
  topics: z.array(z.string().trim().min(2).max(80)).min(1).max(20).optional(),
  postsPerWeek: z.coerce.number().int().min(1).max(7).optional(),
  postingDays: z.array(z.coerce.number().int().min(0).max(6)).min(1).max(7).optional(),
  postingTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM 24h format').optional(),
  timezone: z.string().trim().min(2).max(80).optional(),
  autoPublish: z.boolean().optional(),
  isEnabled: z.boolean().optional(),
});

const generateBlogSchema = z.object({
  topic: z.preprocess(
    (value) => {
      if (typeof value !== 'string') return value;
      const trimmed = value.trim();
      return trimmed.length === 0 ? undefined : trimmed;
    },
    z.string().min(3).max(200).optional()
  ),
  scheduledAt: z.string().datetime().nullable().optional(),
  publishNow: z.boolean().optional().default(false),
  dryRun: z.boolean().optional().default(false),
});

const discoverTrendsSchema = z
  .object({
    topics: z.array(z.string().trim().min(2).max(80)).max(20).optional(),
    limitPerSource: z.coerce.number().int().min(1).max(15).optional().default(5),
  })
  .optional()
  .default({});

const updatePortfolioPostSchema = z.object({
  title: z.string().trim().min(5).max(160).optional(),
  description: z.string().trim().min(30).max(200).optional(),
  bodyMd: z.string().trim().min(100).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
  status: z.enum(['draft', 'scheduled', 'published', 'failed']).optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
});

export function createBlogAutopilotRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/config', async (req, res, next) => {
    try {
      const config = await getOrCreatePersonalSiteConfig(req.user.id);
      res.json({ success: true, data: { config: sanitizeSiteConfig(config) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/config', validate({ body: updateConfigSchema }), async (req, res, next) => {
    try {
      const config = await updatePersonalSiteConfig(req.user.id, req.body);
      res.json({ success: true, data: { config } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/config/verify', async (req, res, next) => {
    try {
      const info = await verifyPersonalSiteGithubConnection(req.user.id);
      res.json({ success: true, data: { repo: info } });
    } catch (error) {
      next(error);
    }
  });

  router.get('/posts', async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const items = await prisma.blogPost.findMany({
        where: { destination: 'PORTFOLIO' },
        orderBy: [{ createdAt: 'desc' }],
        take: 100,
      });
      res.json({ success: true, data: { items } });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/discover-trends',
    validate({ body: discoverTrendsSchema }),
    async (req, res, next) => {
      try {
        const { trends, sourceErrors, discoveredAt } = await discoverPortfolioBlogTrends(
          req.user.id,
          req.body
        );
        res.status(200).json({
          success: true,
          data: { trends, sourceErrors, discoveredAt },
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post('/generate', validate({ body: generateBlogSchema }), async (req, res, next) => {
    try {
      const result = await generatePortfolioBlogPost(req.user.id, req.body);
      if (req.body.dryRun) {
        return res.status(200).json({ success: true, data: result });
      }
      return res.status(201).json({ success: true, data: { item: result } });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/posts/:id', validate({ body: updatePortfolioPostSchema }), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new BadRequestError('Invalid blog post id');
      }
      const prisma = getPrisma();
      const existing = await prisma.blogPost.findFirst({
        where: { id, destination: 'PORTFOLIO' },
      });
      if (!existing) {
        throw new NotFoundError('Portfolio blog post not found');
      }

      const nextStatus = req.body.status ?? existing.status;
      const updated = await prisma.blogPost.update({
        where: { id },
        data: {
          ...(req.body.title !== undefined ? { title: req.body.title } : {}),
          ...(req.body.description !== undefined ? { description: req.body.description } : {}),
          ...(req.body.bodyMd !== undefined ? { bodyMd: req.body.bodyMd } : {}),
          ...(req.body.category !== undefined ? { category: req.body.category } : {}),
          ...(req.body.tags !== undefined ? { tags: req.body.tags } : {}),
          ...(req.body.scheduledAt !== undefined
            ? { scheduledAt: req.body.scheduledAt ? new Date(req.body.scheduledAt) : null }
            : {}),
          status: nextStatus,
        },
      });
      res.json({ success: true, data: { item: updated } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/posts/:id/publish', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new BadRequestError('Invalid blog post id');
      }
      const item = await publishPortfolioPostNow(req.user.id, id);
      res.json({ success: true, data: { item } });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/posts/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new BadRequestError('Invalid blog post id');
      }
      const prisma = getPrisma();
      const existing = await prisma.blogPost.findFirst({
        where: { id, destination: 'PORTFOLIO' },
      });
      if (!existing) {
        throw new NotFoundError('Portfolio blog post not found');
      }
      await prisma.blogPost.delete({ where: { id } });
      res.json({ success: true, data: { deletedId: id } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/run-due', async (_req, res, next) => {
    try {
      const summary = await runDuePortfolioBlogPublishingJob();
      res.json({ success: true, data: summary });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
