import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import {
  handleDisconnectAccount,
  handleGetAccount,
  handleListAccounts,
  handleValidateAccount,
} from './accounts.controller.js';

export function createAccountsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', handleListAccounts);
  router.get('/:id', handleGetAccount);
  router.post('/:id/validate', handleValidateAccount);
  router.post('/:id/disconnect', handleDisconnectAccount);

  return router;
}
