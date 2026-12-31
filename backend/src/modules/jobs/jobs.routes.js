import { Router } from 'express';
import { requireWorkerSecret } from '../../middleware/auth.js';
import { runPublishingQueueWorker } from '../publishing/publishing.service.js';
import {
  runDuePortfolioBlogPublishingJob,
  runWeeklyPortfolioBlogGenerationJob,
} from '../blog-autopilot/blogAutopilot.service.js';
import { checkExpiringTokensJob, runWeeklyContentGenerationJob } from './jobs.service.js';

export function createJobsRouter() {
  const router = Router();
  router.use(requireWorkerSecret);

  router.post('/run-publishing', async (_req, res, next) => {
    try {
      const [socialSummary, blogSummary] = await Promise.all([
        runPublishingQueueWorker(),
        runDuePortfolioBlogPublishingJob(),
      ]);
      res.status(200).json({ success: true, data: { ...socialSummary, blogSummary } });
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

  router.post('/weekly-generation', async (_req, res, next) => {
    try {
      const summary = await runWeeklyContentGenerationJob();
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

  return router;
}
