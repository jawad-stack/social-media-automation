import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleDisconnectAccount,
  handleGetAccount,
  handleListAccounts,
  handleUpdateAccountAutoSchedule,
  handleValidateAccount,
} from './accounts.controller.js';

const autoScheduleSchema = z.object({
  autoScheduleEnabled: z.boolean(),
});

export function createAccountsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', handleListAccounts);
  router.get('/:id', handleGetAccount);
  router.post('/:id/validate', handleValidateAccount);
  router.post('/:id/disconnect', handleDisconnectAccount);
  router.patch(
    '/:id/auto-schedule',
    validate({ body: autoScheduleSchema }),
    handleUpdateAccountAutoSchedule
  );

  return router;
}
