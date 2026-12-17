import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { handleCallback, handleConnect, handlePublishContent } from './linkedin.controller.js';

const connectQuerySchema = z.object({
  accountType: z.enum(['PERSONAL', 'ORGANIZATION']).default('PERSONAL'),
});

export function createLinkedInRouter() {
  const router = Router();

  router.get('/connect', requireAuth, validate({ query: connectQuerySchema }), handleConnect);
  router.get('/callback', handleCallback);
  router.post('/publish/:contentId', requireAuth, handlePublishContent);

  return router;
}
