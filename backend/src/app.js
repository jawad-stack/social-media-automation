import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { getEnv } from './config/env.js';
import { requestLogger } from './middleware/requestLogger.js';
import { notFoundHandler } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createBrandsRouter } from './modules/brands/brands.routes.js';
import { createContentRouter } from './modules/content/content.routes.js';
import { createResearchRouter } from './modules/research/research.routes.js';
import { createLinkedInRouter } from './modules/linkedin/linkedin.routes.js';
import { createAccountsRouter } from './modules/accounts/accounts.routes.js';
import { createSchedulerRouter } from './modules/scheduler/scheduler.routes.js';
import { createJobsRouter } from './modules/jobs/jobs.routes.js';
import { createEngagementRouter } from './modules/engagement/engagement.routes.js';
import { createAnalyticsRouter } from './modules/analytics/analytics.routes.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import { createLogsRouter } from './modules/logs/logs.routes.js';
import { createOverviewRouter } from './modules/overview/overview.routes.js';
import { createMediaRouter } from './modules/media/media.routes.js';
import { createMetaRouter } from './modules/meta/meta.routes.js';
import { createTikTokRouter } from './modules/tiktok/tiktok.routes.js';
import { createYouTubeRouter } from './modules/youtube/youtube.routes.js';
import { createPublicRouter } from './modules/public/public.routes.js';
import { createSeoRouter } from './modules/seo/seo.routes.js';
import { createBlogAutopilotRouter } from './modules/blog-autopilot/blogAutopilot.routes.js';
import { ForbiddenError } from './utils/errors.js';

/**
 * Create and configure the Express application without binding to a network port.
 * @param {{ checkDb?: Function }} [deps]
 * @returns {import('express').Express}
 */
export function createApp(deps = {}) {
  const env = getEnv();
  const app = express();

  // Render/Vercel run behind a reverse proxy
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(compression());

  // Serve TikTok verification & robots.txt before CORS/API middleware so external Origin checks (e.g. developers.tiktok.com) never hit CORS_FORBIDDEN
  const tikTokVerificationRoute = /(?:^|\/)(tiktok([A-Za-z0-9_-]+)\.txt)\/?$/;
  app.options(tikTokVerificationRoute, (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });
  app.get(tikTokVerificationRoute, (req, res) => {
    const requestedToken = req.params[1];
    const configured = String(env.TIKTOK_SITE_VERIFICATION || '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
    const matchingEntry = configured.find((entry) => entry.endsWith(`=${requestedToken}`));
    const body = matchingEntry || configured[0] || '';
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.type('text/plain').status(200).send(body);
  });

  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('text/plain').status(200).send('User-agent: *\nAllow: /\n');
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new ForbiddenError('Origin not allowed by CORS', 'CORS_FORBIDDEN'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());
  app.use(requestLogger);

  app.use('/api', (_req, res, next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  const healthRouter = createHealthRouter({ checkDb: deps.checkDb });
  app.use('/health', healthRouter);
  app.use('/api/health', healthRouter);

  app.use('/api/auth', createAuthRouter());
  app.use('/api/brands', createBrandsRouter());
  app.use('/api/content', createContentRouter());
  app.use('/api/research', createResearchRouter());
  app.use('/api/linkedin', createLinkedInRouter());
  app.use('/api/accounts', createAccountsRouter());
  app.use('/api/scheduler', createSchedulerRouter());
  app.use('/api/jobs', createJobsRouter());
  app.use('/api/engagement', createEngagementRouter());
  app.use('/api/analytics', createAnalyticsRouter());
  app.use('/api/notifications', createNotificationsRouter());
  app.use('/api/logs', createLogsRouter());
  app.use('/api/overview', createOverviewRouter());
  app.use('/api/media', createMediaRouter());
  app.use('/api/meta', createMetaRouter());
  app.use('/api/tiktok', createTikTokRouter());
  app.use('/api/youtube', createYouTubeRouter());
  app.use('/api/public', createPublicRouter());
  app.use('/api/seo', createSeoRouter());
  app.use('/api/blog-autopilot', createBlogAutopilotRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
