import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import {
  handleTikTokCallbackRoute,
  handleTikTokConnect,
  handleTikTokStatus,
} from './tiktok.controller.js';

export function createTikTokRouter() {
  const router = Router();
  router.get('/status', requireAuth, handleTikTokStatus);
  router.get('/connect', requireAuth, handleTikTokConnect);
  router.get('/callback', handleTikTokCallbackRoute);
  return router;
}
