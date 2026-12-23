import { getPrisma } from '../../config/prisma.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { generateCommentReplySuggestions } from '../ai/ai.service.js';
import { getBrandById } from '../brands/brands.service.js';
import { recordActivity } from '../logs/logs.service.js';

function pickFirstReplyOption(suggestedReply = '') {
  return String(suggestedReply)
    .split(/\n\n---\n\n/)
    .map((s) => s.trim())
    .filter(Boolean)[0] || '';
}

/**
 * List saved comment engagement records and reply suggestions.
 */
export async function listEngagements(
  userId,
  { status, contentId, threadId, limit = 80 } = {},
  prisma = getPrisma()
) {
  return prisma.commentEngagement.findMany({
    where: {
      OR: [
        { content: { brand: { userId } } },
        { socialAccount: { userId } },
      ],
      ...(status ? { status } : {}),
      ...(contentId ? { contentId } : {}),
      ...(threadId ? { threadId } : {}),
    },
    include: {
      content: {
        select: {
          id: true,
          title: true,
          hook: true,
          body: true,
          brand: { select: { id: true, name: true, slug: true } },
        },
      },
      socialAccount: {
        select: { id: true, accountName: true, accountType: true },
      },
    },
    orderBy: { capturedAt: 'desc' },
    take: Math.min(Number(limit) || 80, 100),
  });
}

/**
 * Generate a personalized, brand-aligned reply suggestion for a LinkedIn comment.
 * Retains full post context and prior turns across multi-turn comment threads.
 */
export async function suggestCommentReply(
  userId,
  {
    brandId,
    contentId,
    parentEngagementId,
    previousSentReply,
    customPostContext,
    authorName,
    commentText,
  },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();

  let parentEngagement = null;
  let threadId = null;
  let threadHistory = [];

  if (parentEngagementId) {
    parentEngagement = await prisma.commentEngagement.findFirst({
      where: {
        id: parentEngagementId,
        OR: [{ content: { brand: { userId } } }, { socialAccount: { userId } }],
      },
      include: {
        content: { include: { brand: true } },
        socialAccount: true,
      },
    });

    if (!parentEngagement) {
      throw new NotFoundError('Parent comment thread not found', 'ENGAGEMENT_NOT_FOUND');
    }

    threadId = parentEngagement.threadId || parentEngagement.id;

    // Persist if the user edited/confirmed what they actually replied on the previous turn
    const trimmedPrev = previousSentReply?.trim();
    if (trimmedPrev || !parentEngagement.threadId) {
      await prisma.commentEngagement.update?.({
        where: { id: parentEngagement.id },
        data: {
          threadId,
          ...(trimmedPrev
            ? {
                chosenReply: trimmedPrev,
                status:
                  parentEngagement.status === 'PENDING_REVIEW'
                    ? 'REPLIED_MANUALLY'
                    : parentEngagement.status,
              }
            : {}),
        },
      });
      if (trimmedPrev) {
        parentEngagement.chosenReply = trimmedPrev;
      }
    }

    const priorTurns =
      (await prisma.commentEngagement.findMany?.({
        where: {
          OR: [{ id: threadId }, { threadId }],
        },
        orderBy: { capturedAt: 'asc' },
      })) || [parentEngagement];

    threadHistory = priorTurns.map((turn) => ({
      authorName: turn.authorName,
      commentText: turn.commentText,
      replyText:
        turn.chosenReply || pickFirstReplyOption(turn.suggestedReply),
    }));
  }

  let content = parentEngagement?.content || null;
  const resolvedContentId = contentId || parentEngagement?.contentId;
  if (resolvedContentId && (!content || content.id !== resolvedContentId)) {
    content = await prisma.content.findFirst({
      where: { id: resolvedContentId, brand: { userId } },
      include: { brand: true },
    });
    if (!content) {
      throw new NotFoundError('Referenced content not found', 'CONTENT_NOT_FOUND');
    }
  }

  let brand = content?.brand || null;
  if (!brand) {
    const resolvedBrandId = brandId;
    if (resolvedBrandId) {
      brand = await getBrandById(userId, resolvedBrandId, prisma);
    } else if (parentEngagement?.socialAccountId) {
      brand = await prisma.brand?.findFirst?.({
        where: { userId, defaultAccountId: parentEngagement.socialAccountId },
      });
    }
  }

  if (!brand) {
    throw new BadRequestError('Either brandId, contentId, or parentEngagementId must resolve a brand');
  }

  const effectiveCustomContext =
    customPostContext?.trim() || parentEngagement?.customPostContext?.trim() || '';
  const effectiveAuthorName = authorName?.trim() || parentEngagement?.authorName || null;

  const resolvedPostBody = content
    ? [content.hook, content.body].filter(Boolean).join('\n\n')
    : effectiveCustomContext;

  const aiResult = await generateCommentReplySuggestions(
    {
      brand,
      postTitle: content?.title || '',
      postBody: resolvedPostBody,
      threadHistory,
      commentText,
      authorName: effectiveAuthorName,
    },
    deps
  );

  const primaryReply = aiResult.replies.join('\n\n---\n\n');
  let created = await prisma.commentEngagement.create({
    data: {
      contentId: content?.id ?? null,
      socialAccountId:
        content?.socialAccountId ?? parentEngagement?.socialAccountId ?? brand.defaultAccountId,
      parentId: parentEngagement?.id ?? null,
      threadId: threadId ?? null,
      authorName: effectiveAuthorName,
      commentText,
      customPostContext: content ? null : effectiveCustomContext || null,
      contextSummary: aiResult.contextSummary,
      suggestedReply: primaryReply,
      status: 'PENDING_REVIEW',
    },
    include: {
      content: {
        select: {
          id: true,
          title: true,
          brand: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  });

  // Anchor root comments with threadId = id so follow-up grouping works seamlessly
  if (!created.threadId && prisma.commentEngagement.update) {
    created = await prisma.commentEngagement.update({
      where: { id: created.id },
      data: { threadId: created.id },
      include: {
        content: {
          select: {
            id: true,
            title: true,
            brand: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    });
  }

  await recordActivity(
    {
      userId,
      action: parentEngagement ? 'ENGAGEMENT_FOLLOWUP_SUGGESTED' : 'ENGAGEMENT_REPLY_SUGGESTED',
      entityType: 'CommentEngagement',
      entityId: created.id,
      metadata: {
        brandId: brand.id,
        contentId: content?.id ?? null,
        threadId: created.threadId || threadId || created.id,
        parentId: parentEngagement?.id ?? null,
      },
    },
    prisma
  );

  return {
    engagement: created,
    replyOptions: aiResult.replies,
    threadHistoryLength: threadHistory.length,
  };
}

export async function updateEngagementStatus(
  userId,
  engagementId,
  statusOrPayload,
  prisma = getPrisma()
) {
  const status =
    typeof statusOrPayload === 'string' ? statusOrPayload : statusOrPayload?.status;
  const chosenReply =
    typeof statusOrPayload === 'object' ? statusOrPayload?.chosenReply?.trim() : undefined;

  const existing = await prisma.commentEngagement.findFirst({
    where: {
      id: engagementId,
      OR: [{ content: { brand: { userId } } }, { socialAccount: { userId } }],
    },
  });

  if (!existing) {
    throw new NotFoundError('Comment engagement record not found', 'ENGAGEMENT_NOT_FOUND');
  }

  const updated = await prisma.commentEngagement.update({
    where: { id: engagementId },
    data: {
      status,
      ...(chosenReply ? { chosenReply } : {}),
    },
  });

  await recordActivity(
    {
      userId,
      action: 'ENGAGEMENT_STATUS_UPDATED',
      entityType: 'CommentEngagement',
      entityId: engagementId,
      metadata: { status, hasChosenReply: Boolean(chosenReply) },
    },
    prisma
  );

  return updated;
}
