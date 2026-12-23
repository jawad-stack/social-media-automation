import { getPrisma } from '../../config/prisma.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { generateCommentReplySuggestions } from '../ai/ai.service.js';
import { getBrandById } from '../brands/brands.service.js';
import { recordActivity } from '../logs/logs.service.js';

/**
 * List saved comment engagement records and reply suggestions.
 */
export async function listEngagements(
  userId,
  { status, contentId, limit = 50 } = {},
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
    },
    include: {
      content: {
        select: {
          id: true,
          title: true,
          brand: { select: { id: true, name: true, slug: true } },
        },
      },
      socialAccount: {
        select: { id: true, accountName: true, accountType: true },
      },
    },
    orderBy: { capturedAt: 'desc' },
    take: Math.min(Number(limit) || 50, 100),
  });
}

/**
 * Generate a personalized, brand-aligned reply suggestion for a LinkedIn comment.
 * Works cleanly in manual workflow mode without scraping or auto-posting comments.
 */
export async function suggestCommentReply(
  userId,
  { brandId, contentId, customPostContext, authorName, commentText },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();

  let content = null;
  if (contentId) {
    content = await prisma.content.findFirst({
      where: { id: contentId, brand: { userId } },
      include: { brand: true },
    });
    if (!content) {
      throw new NotFoundError('Referenced content not found', 'CONTENT_NOT_FOUND');
    }
  }

  const resolvedBrandId = content?.brandId || brandId;
  if (!resolvedBrandId) {
    throw new BadRequestError('Either brandId or contentId must be provided');
  }

  const brand = content?.brand || (await getBrandById(userId, resolvedBrandId, prisma));
  const resolvedPostBody = content
    ? [content.hook, content.body].filter(Boolean).join('\n\n')
    : customPostContext?.trim() || '';

  const aiResult = await generateCommentReplySuggestions(
    {
      brand,
      postTitle: content?.title || '',
      postBody: resolvedPostBody,
      commentText,
      authorName,
    },
    deps
  );

  const primaryReply = aiResult.replies.join('\n\n---\n\n');
  const created = await prisma.commentEngagement.create({
    data: {
      contentId: content?.id ?? null,
      socialAccountId: content?.socialAccountId ?? brand.defaultAccountId,
      authorName: authorName || null,
      commentText,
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

  await recordActivity(
    {
      userId,
      action: 'ENGAGEMENT_REPLY_SUGGESTED',
      entityType: 'CommentEngagement',
      entityId: created.id,
      metadata: { brandId: brand.id, contentId: content?.id ?? null },
    },
    prisma
  );

  return {
    engagement: created,
    replyOptions: aiResult.replies,
  };
}

export async function updateEngagementStatus(userId, engagementId, status, prisma = getPrisma()) {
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
    data: { status },
  });

  await recordActivity(
    {
      userId,
      action: 'ENGAGEMENT_STATUS_UPDATED',
      entityType: 'CommentEngagement',
      entityId: engagementId,
      metadata: { status },
    },
    prisma
  );

  return updated;
}
