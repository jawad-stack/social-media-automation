import crypto from 'node:crypto';
import { getPrisma } from '../../config/prisma.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { computeContentHash, findDuplicateOrSimilarPost } from '../../utils/textSimilarity.js';
import { stripExternalUrls } from '../ai/ai.prompts.js';
import { generateBrandPost, rewriteBrandPost } from '../ai/ai.service.js';
import { getBrandById } from '../brands/brands.service.js';
import { publishContentToLinkedIn } from '../linkedin/linkedin.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { publishContentToMetaAccount } from '../meta/meta.service.js';
import { publishContentToTikTokAccount } from '../tiktok/tiktok.service.js';
import { publishContentToYouTubeAccount } from '../youtube/youtube.service.js';

/**
 * Strip private internal AI reasoning before returning Content objects to API clients.
 * @param {object} content
 * @returns {object}
 */
export function sanitizeContentForClient(content) {
  if (!content) return content;
  const { aiReasoning: _hiddenReasoning, ...publicFields } = content;
  return publicFields;
}

/**
 * Format post body + hashtags into copy-ready LinkedIn text.
 */
export function formatCopyReadyPost(content) {
  const tags = (content.hashtags || []).join(' ').trim();
  if (!tags) return content.body.trim();
  return `${content.body.trim()}\n\n${tags}`;
}

export async function listContents(
  userId,
  { brandId, status, limit = 50, sort = 'recent' } = {},
  prisma = getPrisma()
) {
  const orderBy =
    sort === 'scheduled'
      ? [{ scheduledAt: 'asc' }, { createdAt: 'desc' }]
      : [{ createdAt: 'desc' }];

  const rows = await prisma.content.findMany({
    where: {
      brand: { userId },
      ...(brandId ? { brandId } : {}),
      ...(status ? { status } : {}),
    },
    include: {
      brand: {
        select: { id: true, name: true, slug: true, brandType: true },
      },
      socialAccount: {
        select: { id: true, platform: true, accountName: true, accountType: true, publishingEnabled: true },
      },
      mediaAsset: {
        select: { id: true, assetType: true, title: true, fileName: true, mimeType: true, sizeBytes: true, slideData: true, externalUrn: true },
      },
    },
    orderBy,
    take: Math.min(Number(limit) || 50, 200),
  });

  return rows.map(sanitizeContentForClient);
}

export async function getContentById(userId, contentId, prisma = getPrisma()) {
  const row = await prisma.content.findFirst({
    where: { id: contentId, brand: { userId } },
    include: {
      brand: {
        select: { id: true, name: true, slug: true, brandType: true, timezone: true },
      },
      socialAccount: {
        select: { id: true, platform: true, accountName: true, accountType: true, publishingEnabled: true },
      },
      mediaAsset: {
        select: { id: true, assetType: true, title: true, fileName: true, mimeType: true, sizeBytes: true, slideData: true, externalUrn: true },
      },
    },
  });

  if (!row) {
    throw new NotFoundError('Content item not found', 'CONTENT_NOT_FOUND');
  }
  return sanitizeContentForClient(row);
}

/**
 * Generate a new AI draft for a brand, persist it cleanly, and strip internal reasoning.
 */
export async function generateAndSaveDraft(
  userId,
  {
    brandId,
    pillar,
    topic,
    ideaId,
    language = 'EN',
    socialAccountId,
    targetPlatform,
    platformStyle = 'DEFAULT',
  },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);
  let targetAccountId = brand.defaultAccountId;
  let resolvedPlatform = targetPlatform || 'LINKEDIN';

  if (socialAccountId) {
    const acc = await prisma.socialAccount.findFirst({ where: { id: socialAccountId, userId } });
    if (acc) {
      targetAccountId = acc.id;
      resolvedPlatform = acc.platform;
    }
  }

  let idea = null;
  if (ideaId) {
    idea = await prisma.contentIdea.findFirst({
      where: { id: ideaId, brandId: brand.id },
    });
    if (!idea) {
      throw new NotFoundError('Content idea not found for this brand', 'IDEA_NOT_FOUND');
    }
  }

  const recentPosts = await prisma.content.findMany({
    where: { brandId: brand.id },
    select: { id: true, title: true, hook: true, body: true, contentHash: true },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });

  const { post, model } = await generateBrandPost(
    { brand, pillar, topic, idea, language, recentPosts, platformStyle },
    deps
  );

  const created = await prisma.content.create({
    data: {
      brandId: brand.id,
      socialAccountId: targetAccountId,
      targetPlatform: resolvedPlatform,
      ideaId: idea?.id ?? null,
      title: post.title,
      hook: post.hook,
      body: post.body,
      hashtags: post.hashtags,
      contentPillar: post.contentPillar,
      contentType: 'TEXT',
      language,
      status: 'DRAFT',
      aiGenerated: true,
      aiModel: model,
      aiReasoning: post.reasoning,
      contentHash: computeContentHash(post.body),
    },
  });

  if (idea) {
    await prisma.contentIdea.update({
      where: { id: idea.id },
      data: { status: 'USED' },
    });
  }

  await recordActivity(
    {
      userId,
      action: 'AI_CONTENT_GENERATED',
      entityType: 'Content',
      entityId: created.id,
      metadata: { brandId: brand.id, model, contentPillar: post.contentPillar },
    },
    prisma
  );

  return sanitizeContentForClient(created);
}

/**
 * Create a manual draft with duplicate detection.
 */
export async function createManualDraft(userId, payload, prisma = getPrisma()) {
  const brand = await getBrandById(userId, payload.brandId, prisma);
  let targetAccountId = brand.defaultAccountId;
  let resolvedPlatform = payload.targetPlatform || 'LINKEDIN';

  if (payload.socialAccountId) {
    const acc = await prisma.socialAccount.findFirst({
      where: { id: payload.socialAccountId, userId },
    });
    if (acc) {
      targetAccountId = acc.id;
      resolvedPlatform = acc.platform;
    }
  }

  const recentPosts = await prisma.content.findMany({
    where: { brandId: brand.id },
    select: { id: true, title: true, hook: true, body: true, contentHash: true },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });

  const dup = findDuplicateOrSimilarPost(
    { hook: payload.hook, body: payload.body },
    recentPosts
  );
  if (dup.isDuplicate) {
    throw new ConflictError(
      `Post is too similar to existing content (${dup.reason})`,
      'DUPLICATE_CONTENT'
    );
  }

  const created = await prisma.content.create({
    data: {
      brandId: brand.id,
      socialAccountId: targetAccountId,
      targetPlatform: resolvedPlatform,
      title: payload.title,
      hook: payload.hook ?? null,
      body: payload.body,
      hashtags: payload.hashtags ?? [],
      contentPillar: payload.contentPillar ?? null,
      contentType: payload.contentType ?? 'TEXT',
      language: payload.language ?? 'EN',
      status: 'DRAFT',
      aiGenerated: false,
      contentHash: computeContentHash(payload.body),
    },
  });

  await recordActivity(
    {
      userId,
      action: 'CONTENT_CREATED',
      entityType: 'Content',
      entityId: created.id,
      metadata: { brandId: brand.id },
    },
    prisma
  );

  return sanitizeContentForClient(created);
}

export async function updateContentDraft(userId, contentId, updates, prisma = getPrisma()) {
  const existing = await getContentById(userId, contentId, prisma);
  if (existing.status === 'PUBLISHED' || existing.status === 'PUBLISHING') {
    throw new ConflictError('Published or in-flight content cannot be edited', 'CONTENT_LOCKED');
  }

  const data = { ...updates };
  if (typeof updates.body === 'string') {
    data.contentHash = computeContentHash(updates.body);
  }
  if (updates.socialAccountId) {
    const acc = await prisma.socialAccount.findFirst({
      where: { id: updates.socialAccountId, userId },
    });
    if (acc) {
      data.targetPlatform = acc.platform;
    }
  }

  const updated = await prisma.content.update({
    where: { id: contentId },
    data,
  });

  await recordActivity(
    {
      userId,
      action: 'CONTENT_UPDATED',
      entityType: 'Content',
      entityId: contentId,
      metadata: { updatedFields: Object.keys(updates) },
    },
    prisma
  );

  return sanitizeContentForClient(updated);
}

export async function regenerateContentDraft(
  userId,
  contentId,
  { instruction, language } = {},
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const existing = await getContentById(userId, contentId, prisma);
  if (existing.status === 'PUBLISHED' || existing.status === 'PUBLISHING') {
    throw new ConflictError('Published or in-flight content cannot be regenerated', 'CONTENT_LOCKED');
  }

  const brand = await getBrandById(userId, existing.brandId, prisma);
  const { post, model } = await rewriteBrandPost(
    {
      brand,
      draftBody: existing.body,
      instruction,
      language: language || existing.language,
    },
    deps
  );

  const updated = await prisma.content.update({
    where: { id: contentId },
    data: {
      title: post.title,
      hook: post.hook,
      body: post.body,
      hashtags: post.hashtags,
      contentPillar: post.contentPillar,
      aiGenerated: true,
      aiModel: model,
      aiReasoning: post.reasoning,
      contentHash: computeContentHash(post.body),
    },
  });

  await recordActivity(
    {
      userId,
      action: 'AI_CONTENT_REGENERATED',
      entityType: 'Content',
      entityId: contentId,
      metadata: { model },
    },
    prisma
  );

  return sanitizeContentForClient(updated);
}

/**
 * List posts awaiting manual copy-and-publish (typically Hawkative Solutions when org API is unapproved).
 */
export async function listManualPublishingQueue(userId, prisma = getPrisma()) {
  const rows = await prisma.content.findMany({
    where: {
      brand: { userId },
      status: 'PENDING_MANUAL',
    },
    include: {
      brand: {
        select: { id: true, name: true, slug: true, brandType: true, timezone: true },
      },
      socialAccount: {
        select: { id: true, accountName: true, accountType: true, capabilityReason: true },
      },
      mediaAsset: {
        select: { id: true, assetType: true, title: true, fileName: true, mimeType: true, sizeBytes: true, slideData: true, externalUrn: true },
      },
    },
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'asc' }],
  });

  return rows.map((row) => ({
    ...sanitizeContentForClient(row),
    copyReadyText: formatCopyReadyPost(row),
  }));
}

/**
 * Mark a PENDING_MANUAL (or DRAFT/FAILED/SCHEDULED) post as published manually by the operator.
 */
export async function markContentManuallyPublished(
  userId,
  contentId,
  { externalPostUrl, externalPostId, publishedAt } = {},
  prisma = getPrisma()
) {
  const existing = await getContentById(userId, contentId, prisma);
  if (existing.status === 'PUBLISHED') {
    throw new ConflictError('Content is already marked as published', 'ALREADY_PUBLISHED');
  }

  const publishedDate = publishedAt ? new Date(publishedAt) : new Date();
  const resolvedExternalId =
    externalPostId?.trim() || (externalPostUrl ? `manual:${Date.now()}` : null);

  const updated = await prisma.$transaction(async (tx) => {
    const post = await tx.content.update({
      where: { id: contentId },
      data: {
        status: 'PUBLISHED',
        publishedAt: publishedDate,
        externalPostId: resolvedExternalId,
        externalPostUrl: externalPostUrl?.trim() || null,
        lastError: null,
      },
    });

    await tx.publishingJob.updateMany({
      where: {
        contentId,
        status: { in: ['PENDING', 'MANUAL_REQUIRED', 'FAILED'] },
      },
      data: {
        status: 'COMPLETED',
        completedAt: publishedDate,
        lockedAt: null,
        lockedBy: null,
        lastError: null,
      },
    });

    return post;
  });

  await recordActivity(
    {
      userId,
      action: 'MANUAL_POST_PUBLISHED',
      entityType: 'Content',
      entityId: contentId,
      metadata: {
        brandId: existing.brandId,
        externalPostUrl: externalPostUrl || null,
      },
    },
    prisma
  );

  return sanitizeContentForClient(updated);
}

/**
 * Clone a Content draft (and its MediaAsset if attached, including in-flight async MP4 renders)
 * for a secondary destination account.
 */
export async function cloneContentForDestination(
  prisma,
  sourceContent,
  targetAccount,
  { stripUrls = false, copyBinaryInDb = false } = {}
) {
  let fullMedia = sourceContent.mediaAsset || null;
  const canCopyInDb = copyBinaryInDb && typeof prisma.$executeRaw === 'function';
  if (fullMedia && !fullMedia.binaryData && !canCopyInDb && prisma.mediaAsset?.findUnique) {
    fullMedia = await prisma.mediaAsset.findUnique({ where: { id: fullMedia.id } });
  }

  const cleanBody = stripUrls ? stripExternalUrls(sourceContent.body) : sourceContent.body;
  const cleanHook = stripUrls && sourceContent.hook ? stripExternalUrls(sourceContent.hook) : sourceContent.hook;
  const isPendingVideo =
    fullMedia?.assetType === 'SHORT_VIDEO_MP4' &&
    fullMedia?.slideData?.renderStatus === 'RENDERING';
  const hasBinary = Boolean(fullMedia?.binaryData && fullMedia.binaryData.length > 0);
  const clonedSlideData =
    fullMedia?.slideData && typeof fullMedia.slideData === 'object'
      ? isPendingVideo
        ? { ...fullMedia.slideData, sharedFromContentId: sourceContent.id }
        : fullMedia.slideData
      : undefined;

  return prisma.$transaction(async (tx) => {
    const cloned = await tx.content.create({
      data: {
        brandId: sourceContent.brandId,
        socialAccountId: targetAccount.id,
        ideaId: sourceContent.ideaId || null,
        title: sourceContent.title,
        hook: cleanHook,
        body: cleanBody,
        hashtags: sourceContent.hashtags || [],
        contentPillar: sourceContent.contentPillar || null,
        targetPlatform: targetAccount.platform,
        contentType: sourceContent.contentType,
        language: sourceContent.language,
        status: 'DRAFT',
        aiGenerated: Boolean(sourceContent.aiGenerated),
        aiModel: sourceContent.aiModel || null,
        aiReasoning: sourceContent.aiReasoning || null,
        contentHash: computeContentHash(cleanBody),
      },
    });

    if (fullMedia && canCopyInDb && typeof tx.$executeRaw === 'function' && fullMedia.id) {
      const clonedAssetId = `cmed_${crypto.randomBytes(10).toString('hex')}`;
      const slideJson = clonedSlideData !== undefined ? JSON.stringify(clonedSlideData) : null;
      await tx.$executeRaw`
        INSERT INTO "MediaAsset" ("id", "contentId", "assetType", "title", "fileName", "mimeType", "sizeBytes", "slideData", "binaryData", "externalUrn", "createdAt", "updatedAt")
        SELECT ${clonedAssetId}, ${cloned.id}, "assetType", "title", "fileName", "mimeType", "sizeBytes", COALESCE(CAST(${slideJson} AS jsonb), "slideData"), "binaryData", NULL, NOW(), NOW()
        FROM "MediaAsset"
        WHERE "id" = ${fullMedia.id}
      `;
    } else if (fullMedia && (hasBinary || isPendingVideo)) {
      await tx.mediaAsset.create({
        data: {
          contentId: cloned.id,
          assetType: fullMedia.assetType,
          title: fullMedia.title,
          fileName: fullMedia.fileName,
          mimeType: fullMedia.mimeType,
          sizeBytes: fullMedia.sizeBytes || 0,
          slideData: clonedSlideData,
          binaryData: hasBinary ? Buffer.from(fullMedia.binaryData) : Buffer.alloc(0),
          externalUrn: null,
        },
      });
    }

    return tx.content.findFirst({
      where: { id: cloned.id },
      include: {
        brand: true,
        socialAccount: true,
        mediaAsset: canCopyInDb
          ? {
              select: {
                id: true,
                assetType: true,
                title: true,
                fileName: true,
                mimeType: true,
                sizeBytes: true,
                slideData: true,
                externalUrn: true,
              },
            }
          : true,
      },
    });
  });
}

async function publishSingleAccountContent(userId, content, account, deps = {}) {
  const prisma = deps.prisma || getPrisma();

  if (account.platform === 'LINKEDIN') {
    const updated = await publishContentToLinkedIn(userId, content.id, deps);
    return sanitizeContentForClient(updated);
  }

  if (account.platform === 'INSTAGRAM' && !content.mediaAsset) {
    throw new BadRequestError(
      'Instagram posts require an image, Graphic Card PNG, Short Video, or PDF Carousel. Generate visual media or attach an image first.',
      'INSTAGRAM_MEDIA_REQUIRED'
    );
  }

  if (account.platform === 'TIKTOK' && content.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4') {
    throw new BadRequestError(
      'TikTok publishing requires a rendered Short Video Reel (MP4). Generate a Short Video first.',
      'TIKTOK_VIDEO_REQUIRED'
    );
  }

  if (account.platform === 'YOUTUBE' && content.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4') {
    throw new BadRequestError(
      'YouTube Shorts publishing requires a rendered Short Video Reel (MP4). Generate a Short Video first.',
      'YOUTUBE_VIDEO_REQUIRED'
    );
  }

  const isTikTok = account.platform === 'TIKTOK';
  const isYouTube = account.platform === 'YOUTUBE';
  try {
    const published = isTikTok
      ? await publishContentToTikTokAccount({
          content,
          account,
          prisma,
          tiktokClient: deps.tiktokClient,
        })
      : isYouTube
        ? await publishContentToYouTubeAccount({
            content,
            account,
            prisma,
            youtubeClient: deps.youtubeClient,
          })
        : await publishContentToMetaAccount({
            content,
            account,
            brand: content.brand,
            prisma,
            metaClient: deps.metaClient,
          });

    const publishedAt = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const post = await tx.content.update({
        where: { id: content.id },
        data: {
          socialAccountId: account.id,
          targetPlatform: account.platform,
          status: 'PUBLISHED',
          publishedAt,
          externalPostId: published.externalPostId,
          externalPostUrl: published.externalPostUrl,
          lastError: null,
        },
      });

      await tx.publishingJob.updateMany({
        where: {
          contentId: content.id,
          status: { in: ['PENDING', 'FAILED', 'MANUAL_REQUIRED'] },
        },
        data: {
          socialAccountId: account.id,
          status: 'COMPLETED',
          completedAt: publishedAt,
          lockedAt: null,
          lockedBy: null,
          lastError: null,
        },
      });

      return post;
    });

    await recordActivity(
      {
        userId,
        action: isTikTok
          ? 'TIKTOK_POST_PUBLISHED'
          : isYouTube
            ? 'YOUTUBE_SHORT_PUBLISHED'
            : 'META_POST_PUBLISHED',
        entityType: 'Content',
        entityId: content.id,
        metadata: {
          platform: account.platform,
          accountId: account.id,
          externalPostId: published.externalPostId,
        },
      },
      prisma
    );

    return sanitizeContentForClient(updated);
  } catch (error) {
    await prisma.content.update({
      where: { id: content.id },
      data: {
        status: 'FAILED',
        lastError: error.message,
      },
    });

    await recordActivity(
      {
        userId,
        level: 'ERROR',
        action: isTikTok
          ? 'TIKTOK_PUBLISH_FAILED'
          : isYouTube
            ? 'YOUTUBE_PUBLISH_FAILED'
            : 'META_PUBLISH_FAILED',
        entityType: 'Content',
        entityId: content.id,
        metadata: {
          platform: account.platform,
          category: error.category || 'UNKNOWN',
          message: error.message,
        },
      },
      prisma
    );

    throw error;
  }
}

/**
 * Unified immediate publish endpoint supporting single or simultaneous multi-destination
 * publishing across LinkedIn, Facebook Pages, and Instagram Business.
 */
export async function publishContentToDestination(userId, contentId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const content = await prisma.content.findFirst({
    where: { id: contentId, brand: { userId } },
    include: {
      brand: true,
      socialAccount: true,
      mediaAsset: true,
    },
  });

  if (!content) {
    throw new NotFoundError('Content not found', 'CONTENT_NOT_FOUND');
  }
  if (content.status === 'PUBLISHED' || content.externalPostId) {
    throw new ConflictError('Content has already been published', 'ALREADY_PUBLISHED');
  }

  const requestedIds = Array.isArray(deps.socialAccountIds)
    ? [...new Set(deps.socialAccountIds.filter(Boolean))]
    : [];

  if (requestedIds.length > 0 && prisma.socialAccount?.findMany) {
    const accounts = await prisma.socialAccount.findMany({
      where: { id: { in: requestedIds }, userId },
    });
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const orderedAccounts = requestedIds.map((id) => byId.get(id)).filter(Boolean);

    if (orderedAccounts.length === 0) {
      throw new BadRequestError('No valid destination social accounts selected', 'ACCOUNT_NOT_CONNECTED');
    }

    if (orderedAccounts.some((a) => a.platform === 'INSTAGRAM') && !content.mediaAsset) {
      throw new BadRequestError(
        'Instagram requires an image, Graphic Card PNG, Short Video, or PDF Carousel. Generate media or uncheck Instagram.',
        'INSTAGRAM_MEDIA_REQUIRED'
      );
    }

    if (
      orderedAccounts.some((a) => a.platform === 'TIKTOK') &&
      content.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4'
    ) {
      throw new BadRequestError(
        'TikTok requires a Short Video Reel (MP4). Generate a Short Video or uncheck TikTok.',
        'TIKTOK_VIDEO_REQUIRED'
      );
    }

    if (
      orderedAccounts.some((a) => a.platform === 'YOUTUBE') &&
      content.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4'
    ) {
      throw new BadRequestError(
        'YouTube Shorts requires a Short Video Reel (MP4). Generate a Short Video or uncheck YouTube.',
        'YOUTUBE_VIDEO_REQUIRED'
      );
    }

    if (
      content.mediaAsset?.assetType === 'SHORT_VIDEO_MP4' &&
      (content.mediaAsset.slideData?.renderStatus === 'RENDERING' || !content.mediaAsset.sizeBytes)
    ) {
      throw new ConflictError(
        'Video is still rendering. Please wait for it to finish before publishing.',
        'VIDEO_STILL_RENDERING'
      );
    }

    const primaryAccount = orderedAccounts[0];
    const primaryContent =
      content.socialAccountId === primaryAccount.id
        ? content
        : await prisma.content.update({
            where: { id: content.id },
            data: {
              socialAccountId: primaryAccount.id,
              targetPlatform: primaryAccount.platform,
            },
            include: { brand: true, socialAccount: true, mediaAsset: true },
          });

    const targetPairs = [{ content: primaryContent, account: primaryAccount }];
    for (const secondaryAccount of orderedAccounts.slice(1)) {
      const cloned = await cloneContentForDestination(prisma, primaryContent, secondaryAccount);
      targetPairs.push({ content: cloned, account: secondaryAccount });
    }

    const settled = await Promise.allSettled(
      targetPairs.map(({ content: targetContent, account }) =>
        publishSingleAccountContent(userId, targetContent, account, deps)
      )
    );

    const results = settled.map((outcome, idx) => {
      const { content: targetContent, account } = targetPairs[idx];
      if (outcome.status === 'fulfilled') {
        return {
          accountId: account.id,
          accountName: account.accountName,
          platform: account.platform,
          contentId: targetContent.id,
          ok: true,
          externalPostUrl: outcome.value?.externalPostUrl || null,
          externalPostId: outcome.value?.externalPostId || null,
        };
      }
      return {
        accountId: account.id,
        accountName: account.accountName,
        platform: account.platform,
        contentId: targetContent.id,
        ok: false,
        error: outcome.reason?.message || 'Publishing failed',
      };
    });

    if (orderedAccounts.length === 1 && results[0] && !results[0].ok) {
      throw settled[0].reason;
    }

    if (results.every((r) => !r.ok)) {
      throw new BadRequestError(
        results.map((r) => `${r.accountName} (${r.platform}): ${r.error}`).join('; '),
        'MULTI_PUBLISH_FAILED'
      );
    }

    const refreshedPrimary =
      settled[0]?.status === 'fulfilled'
        ? settled[0].value
        : sanitizeContentForClient(
            (await prisma.content.findFirst({ where: { id: primaryContent.id } })) || primaryContent
          );

    return {
      ...refreshedPrimary,
      item: refreshedPrimary,
      results,
    };
  }

  const account =
    content.socialAccount ||
    (content.brand.defaultAccountId
      ? await prisma.socialAccount.findUnique({ where: { id: content.brand.defaultAccountId } })
      : null);

  if (!account) {
    throw new BadRequestError('No destination social account selected', 'ACCOUNT_NOT_CONNECTED');
  }

  return publishSingleAccountContent(userId, content, account, deps);
}
