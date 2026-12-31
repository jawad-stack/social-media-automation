import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import {
  handleYouTubeCallbackRoute,
  handleYouTubeConnect,
  handleYouTubeStatus,
} from './youtube.controller.js';

export function createYouTubeRouter() {
  const router = Router();
  router.get('/status', requireAuth, handleYouTubeStatus);
  router.get('/connect', requireAuth, handleYouTubeConnect);
  router.get('/callback', handleYouTubeCallbackRoute);
  return router;
}
