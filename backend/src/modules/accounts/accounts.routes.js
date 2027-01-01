import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleDeleteAccount,
  handleDisconnectAccount,
  handleGetAccount,
  handleListAccounts,
  handleUpdateAccountAutoSchedule,
  handleUpdateAccountDetails,
  handleUpdateAccountScheduleConfig,
  handleValidateAccount,
} from './accounts.controller.js';

const autoScheduleSchema = z.object({
  autoScheduleEnabled: z.boolean(),
});

const updateAccountSchema = z
  .object({
    accountName: z.string().min(1).max(120).optional(),
    autoScheduleEnabled: z.boolean().optional(),
    videoKitEnabled: z.boolean().optional(),
  })
  .strict();

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const scheduleConfigSchema = z
  .object({
    minGapHours: z.number().int().min(6).max(24).optional(),
    shortsEnabled: z.boolean().optional(),
    shortsPostsPerWeek: z.number().int().min(5).max(7).optional(),
    shortsPostingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    shortsPostingTime: z.string().regex(timePattern).optional(),
    longFormEnabled: z.boolean().optional(),
    longFormPostsPerWeek: z.number().int().min(1).max(3).optional(),
    longFormDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    longFormTime: z.string().regex(timePattern).optional(),
    longFormDurationSec: z.number().int().min(90).max(300).optional(),
    longFormRenderEngine: z.enum(['AUTO_AGENTIC', 'STORY_EXPLAINER', 'BANG_MOTION', 'CARTOON_3D', 'REMOTION']).optional(),
    shareLongFormToIgStory: z.boolean().optional(),
    shareLongFormToSocial: z.boolean().optional(),
    feedPostsPerWeek: z.number().int().min(4).max(7).optional(),
    storiesPerWeek: z.number().int().min(5).max(7).optional(),
    postsPerWeek: z.number().int().min(1).max(7).optional(),
    postingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    postingTime: z.string().regex(timePattern).optional(),
    storyPostingTime: z.string().regex(timePattern).optional(),
    videoKitEnabled: z.boolean().optional(),
  })
  .strict();

export function createAccountsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', handleListAccounts);
  router.get('/:id', handleGetAccount);
  router.patch('/:id', validate({ body: updateAccountSchema }), handleUpdateAccountDetails);
  router.delete('/:id', handleDeleteAccount);
  router.post('/:id/validate', handleValidateAccount);
  router.post('/:id/disconnect', handleDisconnectAccount);
  router.patch(
    '/:id/auto-schedule',
    validate({ body: autoScheduleSchema }),
    handleUpdateAccountAutoSchedule
  );
  router.patch(
    '/:id/schedule-config',
    validate({ body: scheduleConfigSchema }),
    handleUpdateAccountScheduleConfig
  );

  return router;
}
