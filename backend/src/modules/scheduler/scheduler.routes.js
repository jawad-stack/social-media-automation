import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCancelJob,
  handleListQueue,
  handleRetryJob,
  handleRunQueueNow,
  handleScheduleContent,
} from './scheduler.controller.js';

const scheduleSchema = z.object({
  contentId: z.string().min(1),
  scheduledAt: z.string().datetime().optional(),
  socialAccountId: z.string().optional(),
  socialAccountIds: z.array(z.string().min(1)).max(10).optional(),
  confirmSameDay: z.boolean().optional().default(false),
});

const listQueueSchema = z.object({
  brandId: z.string().optional(),
  status: z
    .enum(['PENDING', 'LOCKED', 'PROCESSING', 'COMPLETED', 'FAILED', 'MANUAL_REQUIRED', 'CANCELLED'])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export function createSchedulerRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/queue', validate({ query: listQueueSchema }), handleListQueue);
  router.post('/schedule', validate({ body: scheduleSchema }), handleScheduleContent);
  router.post('/jobs/:jobId/cancel', handleCancelJob);
  router.post('/jobs/:jobId/retry', handleRetryJob);
  router.post('/run-now', handleRunQueueNow);

  return router;
}
