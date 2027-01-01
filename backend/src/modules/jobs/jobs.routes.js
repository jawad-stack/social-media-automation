import express, { Router } from 'express';
import { getEnv } from '../../config/env.js';
import { requireWorkerSecret } from '../../middleware/auth.js';
import { runPublishingQueueWorker } from '../publishing/publishing.service.js';
import {
  runDuePortfolioBlogPublishingJob,
  runWeeklyPortfolioBlogGenerationJob,
} from '../blog-autopilot/blogAutopilot.service.js';
import {
  completeVideoRenderCallback,
  failVideoRenderCallback,
  getVideoJobPayload,
  pruneExpiredPublishedMedia,
} from '../media/media.service.js';
import { checkExpiringTokensJob, runWeeklyContentGenerationJob } from './jobs.service.js';

export function createJobsRouter() {
  const router = Router();
  router.use(requireWorkerSecret);

  router.post('/run-publishing', async (_req, res, next) => {
    try {
      const [socialSummary, blogSummary, mediaCleanup] = await Promise.all([
        runPublishingQueueWorker(),
        runDuePortfolioBlogPublishingJob(),
        pruneExpiredPublishedMedia(),
      ]);
      res.status(200).json({ success: true, data: { ...socialSummary, blogSummary, mediaCleanup } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/prune-media', async (req, res, next) => {
    try {
      const maxAgeDays = req.body?.maxAgeDays ? Number(req.body.maxAgeDays) : 7;
      const summary = await pruneExpiredPublishedMedia(undefined, { maxAgeDays });
      res.status(200).json({ success: true, data: summary });
    } catch (error) {
      next(error);
    }
  });

  router.post('/weekly-blog-generation', async (_req, res, next) => {
    try {
      const summary = await runWeeklyPortfolioBlogGenerationJob();
      res.status(200).json({ success: true, data: summary });
    } catch (error) {
      next(error);
    }
  });

  router.post('/weekly-generation', async (req, res, next) => {
    try {
      const overrideNow = req.body?.now ? new Date(req.body.now) : undefined;
      if (overrideNow && Number.isNaN(overrideNow.getTime())) {
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_DATE', message: 'Invalid optional now timestamp' },
        });
      }
      const summary = await runWeeklyContentGenerationJob({
        ...(overrideNow ? { now: overrideNow } : {}),
        ...(Array.isArray(req.body?.platforms) ? { platforms: req.body.platforms } : {}),
        ...(req.body?.ignorePause ? { ignorePause: true } : {}),
      });
      res.status(200).json({ success: true, data: summary });
    } catch (error) {
      next(error);
    }
  });

  router.post('/check-tokens', async (_req, res, next) => {
    try {
      const summary = await checkExpiringTokensJob();
      res.status(200).json({ success: true, data: summary });
    } catch (error) {
      next(error);
    }
  });

  router.get('/video-payload/:contentId', async (req, res, next) => {
    try {
      const payload = await getVideoJobPayload(req.params.contentId);
      const env = getEnv();
      const ttsApiKey =
        env.GEMINI_API_KEY && !String(env.GEMINI_API_KEY).startsWith('replace-')
          ? env.GEMINI_API_KEY
          : undefined;
      res.status(200).json({
        success: true,
        data: ttsApiKey ? { ...payload, ttsApiKey } : payload,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/video-callback/:contentId',
    express.raw({ type: ['video/mp4', 'application/octet-stream'], limit: '120mb' }),
    async (req, res, next) => {
      try {
        const requestedEngine =
          req.query.renderEngine === 'KAAGAZ_3D_GH_ACTIONS'
            ? 'KAAGAZ_3D_GH_ACTIONS'
            : req.query.renderEngine === 'STORY_EXPLAINER_GH_ACTIONS'
              ? 'STORY_EXPLAINER_GH_ACTIONS'
              : req.query.renderEngine === 'CARTOON_3D_GH_ACTIONS'
                ? 'CARTOON_3D_GH_ACTIONS'
                : req.query.renderEngine === 'BANG_MOTION_GH_ACTIONS'
                  ? 'BANG_MOTION_GH_ACTIONS'
                  : 'REMOTION_GH_ACTIONS';
        const result = await completeVideoRenderCallback(req.params.contentId, req.body, {
          durationSec: req.query.durationSec ? Number(req.query.durationSec) : undefined,
          renderEngine: requestedEngine,
        });
        res.status(200).json({ success: true, data: result });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post('/video-failure/:contentId', async (req, res, next) => {
    try {
      const result = await failVideoRenderCallback(
        req.params.contentId,
        req.body?.error || 'Remotion GitHub Actions render failed'
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
