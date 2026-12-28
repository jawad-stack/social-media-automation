import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listEngagements,
  suggestCommentReply,
  updateEngagementStatus,
} from './engagement.service.js';

const suggestSchema = z
  .object({
    brandId: z.string().optional(),
    contentId: z.string().optional(),
    parentEngagementId: z.string().optional(),
    previousSentReply: z.string().max(2500).optional(),
    engagementType: z.enum(['INBOUND_REPLY', 'OUTBOUND_COMMENT']).default('INBOUND_REPLY'),
    commentGoal: z
      .enum(['INSIGHT', 'EXPERIENCE', 'QUESTION', 'COUNTERPOINT', 'SUPPORT'])
      .optional(),
    externalPostUrl: z.string().url().optional().or(z.literal('')),
    customPostContext: z.string().max(4000).optional(),
    authorName: z.string().max(120).optional(),
    commentText: z.string().max(2000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    const isFollowUp = Boolean(data.parentEngagementId);
    if (!isFollowUp && data.engagementType === 'OUTBOUND_COMMENT') {
      if (!data.customPostContext || data.customPostContext.trim().length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['customPostContext'],
          message: 'Paste the other person’s LinkedIn post (at least 10 characters).',
        });
      }
    } else if (!data.commentText || data.commentText.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['commentText'],
        message: 'Paste the comment or follow-up reply (at least 2 characters).',
      });
    }
  });

const statusSchema = z.object({
  status: z.enum(['PENDING_REVIEW', 'COPIED', 'REPLIED_MANUALLY', 'DISMISSED']),
  chosenReply: z.string().max(2500).optional(),
});

export function createEngagementRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const items = await listEngagements(req.user.id, req.query);
      res.status(200).json({
        success: true,
        data: {
          items,
          mode: 'MANUAL_ASSISTED',
          note: 'Automated comment posting is disabled to comply with LinkedIn API restrictions.',
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/suggest', validate({ body: suggestSchema }), async (req, res, next) => {
    try {
      const result = await suggestCommentReply(req.user.id, req.body);
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id/status', validate({ body: statusSchema }), async (req, res, next) => {
    try {
      const item = await updateEngagementStatus(req.user.id, req.params.id, {
        status: req.body.status,
        chosenReply: req.body.chosenReply,
      });
      res.status(200).json({ success: true, data: { item } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
