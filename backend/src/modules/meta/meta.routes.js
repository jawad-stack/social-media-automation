import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { handleMetaCallbackRoute, handleMetaConnect, handleMetaStatus } from './meta.controller.js';

export function createMetaRouter() {
  const router = Router();
  router.get('/status', requireAuth, handleMetaStatus);
  router.get('/connect', requireAuth, handleMetaConnect);
  router.get('/callback', handleMetaCallbackRoute);
  return router;
}
