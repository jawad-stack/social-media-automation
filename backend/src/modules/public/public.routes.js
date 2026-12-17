import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import {
  createContactSubmission,
  generatePublicHooks,
  getPublishedComparisonBySlug,
  getPublishedPostBySlug,
  listPublishedComparisons,
  listPublishedPosts,
} from './public.service.js';

const contactSchema = z.object({
  name: z.string().max(120).optional(),
  email: z.string().email('Please provide a valid email address').max(180),
  message: z.string().min(10, 'Message must be at least 10 characters').max(2000),
});

const hookGeneratorSchema = z.object({
  topic: z.string().trim().min(3, 'Enter a topic (at least 3 characters)').max(200),
  audience: z.string().trim().max(120).optional(),
  tone: z.string().trim().max(80).optional(),
});

export function createPublicRouter() {
  const router = Router();
  router.use(express.json({ limit: '100kb' }));

  const contactLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many contact submissions from this IP. Please try again later.',
      },
    },
  });

  const toolLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Daily free tool limit reached for this IP. Try again tomorrow.',
      },
    },
  });

  router.get('/posts', async (req, res, next) => {
    try {
      const items = await listPublishedPosts({ fields: req.query.fields });
      res.set('Cache-Control', 'public, max-age=300, s-maxage=300').json({
        success: true,
        data: { items },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/posts/:slug', async (req, res, next) => {
    try {
      const item = await getPublishedPostBySlug(req.params.slug);
      res.set('Cache-Control', 'public, max-age=300, s-maxage=300').json({
        success: true,
        data: { item },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/comparisons', async (req, res, next) => {
    try {
      const items = await listPublishedComparisons({ fields: req.query.fields });
      res.set('Cache-Control', 'public, max-age=300, s-maxage=300').json({
        success: true,
        data: { items },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/comparisons/:slug', async (req, res, next) => {
    try {
      const item = await getPublishedComparisonBySlug(req.params.slug);
      res.set('Cache-Control', 'public, max-age=300, s-maxage=300').json({
        success: true,
        data: { item },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/contact', contactLimiter, validate({ body: contactSchema }), async (req, res, next) => {
    try {
      const saved = await createContactSubmission(req.body);
      res.status(201).json({
        success: true,
        data: { submission: saved, message: 'Message received. We will reply by email.' },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/tools/hooks',
    toolLimiter,
    validate({ body: hookGeneratorSchema }),
    async (req, res, next) => {
      try {
        const result = await generatePublicHooks(req.body);
        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
