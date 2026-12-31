import crypto from 'node:crypto';
import { getPrisma } from '../../config/prisma.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { cloneContentForDestination, sanitizeContentForClient } from '../content/content.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { MIN_PLATFORM_GAP_HOURS, MIN_PLATFORM_GAP_MS } from './scheduler.config.js';
import { computeNextScheduleSlots, getDateKeyInTimeZone } from './scheduler.timezone.js';

function getVideoAspectRatio(item) {
  const ratio = item?.mediaAsset?.slideData?.aspectRatio;
  if (ratio === '16:9' || ratio === '9:16') return ratio;
  if (Number(item?.mediaAsset?.slideData?.estimatedDurationSec || 0) >= 90) return '16:9';
  if (item?.mediaAsset?.assetType === 'SHORT_VIDEO_MP4') return '9:16';
  return null;
}

function findMinGapViolation(occupiedItems, targetDate, minGapMs = MIN_PLATFORM_GAP_MS) {
  const targetMs = targetDate.getTime();
  return occupiedItems.find((item) => {
    const existingMs = item?.scheduledAt ? new Date(item.scheduledAt).getTime() : NaN;
    return Number.isFinite(existingMs) && Math.abs(targetMs - existingMs) < minGapMs;
  });
}

/**
 * Schedule an existing Content item (or clone and schedule simultaneously across multiple
 * destination accounts when `socialAccountIds` has > 1 account).
 * If scheduledAt is omitted, automatically picks the next open slot for the brand's timezone.
 * Enforces a 1-post-per-day warning (`SAME_DAY_CONFLICT`) unless `confirmSameDay` is true.
 */
export async function scheduleContentItem(
  userId,
  { contentId, scheduledAt, socialAccountId, socialAccountIds, confirmSameDay = false },
  prisma = getPrisma()
) {
  const uniqueMultiIds = Array.isArray(socialAccountIds)
    ? [...new Set(socialAccountIds.filter(Boolean))]
    : [];

  if (uniqueMultiIds.length > 1) {
    const sourceContent = await prisma.content.findFirst({
      where: { id: contentId, brand: { userId } },
      include: {
        brand: true,
        socialAccount: true,
        mediaAsset: {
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
        },
      },
    });
    if (!sourceContent) {
      throw new NotFoundError('Content item not found', 'CONTENT_NOT_FOUND');
    }

    const accounts = await prisma.socialAccount.findMany({
      where: { id: { in: uniqueMultiIds }, userId },
    });
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const ordered = uniqueMultiIds.map((id) => byId.get(id)).filter(Boolean);

    if (ordered.length === 0) {
      throw new BadRequestError('No valid destination social accounts selected', 'ACCOUNT_NOT_CONNECTED');
    }
    if (ordered.some((a) => a.platform === 'INSTAGRAM') && !sourceContent.mediaAsset) {
      throw new BadRequestError(
        'Instagram posts require an image, Graphic Card PNG, Short Video, or Carousel before scheduling.',
        'INSTAGRAM_MEDIA_REQUIRED'
      );
    }
    if (
      ordered.some((a) => a.platform === 'TIKTOK') &&
      sourceContent.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4'
    ) {
      throw new BadRequestError(
        'TikTok posts require a Short Video Reel (MP4) before scheduling.',
        'TIKTOK_VIDEO_REQUIRED'
      );
    }
    if (
      ordered.some((a) => a.platform === 'YOUTUBE') &&
      sourceContent.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4'
    ) {
      throw new BadRequestError(
        'YouTube Shorts require a Short Video Reel (MP4) before scheduling.',
        'YOUTUBE_VIDEO_REQUIRED'
      );
    }

    // Pre-check minimum 6-hour same-platform gap & same-day conflicts before creating clones
    if (scheduledAt) {
      const targetDate = new Date(scheduledAt);
      if (Number.isNaN(targetDate.getTime())) {
        throw new BadRequestError('Invalid scheduledAt timestamp', 'INVALID_SCHEDULE_TIME');
      }
      const targetDayKey = getDateKeyInTimeZone(targetDate, sourceContent.brand.timezone);
      const conflictItems = await prisma.content.findMany({
        where: {
          brandId: sourceContent.brandId,
          id: { not: sourceContent.id },
          socialAccountId: { in: ordered.map((a) => a.id) },
          contentType: sourceContent.contentType === 'STORY' ? 'STORY' : { not: 'STORY' },
          status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
          scheduledAt: { not: null },
        },
        select: {
          title: true,
          scheduledAt: true,
          socialAccountId: true,
          mediaAsset: { select: { slideData: true } },
        },
      });

      const minGapMatch = findMinGapViolation(conflictItems, targetDate);
      if (minGapMatch) {
        const conflictAcc = byId.get(minGapMatch.socialAccountId);
        const nextAllowed = new Date(
          new Date(minGapMatch.scheduledAt).getTime() + MIN_PLATFORM_GAP_MS
        ).toISOString();
        throw new ConflictError(
          `Minimum ${MIN_PLATFORM_GAP_HOURS}-hour gap required between uploads on ${conflictAcc?.platform || 'the same platform'} ("${minGapMatch.title}" at ${new Date(minGapMatch.scheduledAt).toISOString()}; earliest valid time after it: ${nextAllowed}).`,
          'PLATFORM_MIN_GAP_CONFLICT'
        );
      }

      if (!confirmSameDay) {
        const sameDayMatch = conflictItems.find(
          (item) => getDateKeyInTimeZone(item.scheduledAt, sourceContent.brand.timezone) === targetDayKey
        );
        if (sameDayMatch) {
          const conflictAcc = byId.get(sameDayMatch.socialAccountId);
          throw new ConflictError(
            `${conflictAcc?.accountName || sourceContent.brand.name} already has a post ("${sameDayMatch.title}") scheduled on ${targetDayKey}. Confirm to schedule anyway.`,
            'SAME_DAY_CONFLICT'
          );
        }
      }
    }

    const primaryRes = await scheduleContentItem(
      userId,
      { contentId, scheduledAt, socialAccountId: ordered[0].id, confirmSameDay },
      prisma
    );

    const results = [
      {
        accountId: ordered[0].id,
        accountName: ordered[0].accountName,
        platform: ordered[0].platform,
        ...primaryRes,
      },
    ];

    for (const secondaryAccount of ordered.slice(1)) {
      const cloned = await cloneContentForDestination(prisma, sourceContent, secondaryAccount, {
        copyBinaryInDb: true,
      });
      const secRes = await scheduleContentItem(
        userId,
        {
          contentId: cloned.id,
          scheduledAt,
          socialAccountId: secondaryAccount.id,
          confirmSameDay,
        },
        prisma
      );
      results.push({
        accountId: secondaryAccount.id,
        accountName: secondaryAccount.accountName,
        platform: secondaryAccount.platform,
        ...secRes,
      });
    }

    return {
      ...primaryRes,
      results,
    };
  }

  const effectiveSingleAccountId =
    uniqueMultiIds.length === 1 ? uniqueMultiIds[0] : socialAccountId;
  const content = await prisma.content.findFirst({
    where: { id: contentId, brand: { userId } },
    include: {
      brand: true,
      socialAccount: true,
      mediaAsset: {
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
      },
    },
  });

  if (!content) {
    throw new NotFoundError('Content item not found', 'CONTENT_NOT_FOUND');
  }
  if (content.status === 'PUBLISHED' || content.externalPostId) {
    throw new ConflictError('Content has already been published', 'ALREADY_PUBLISHED');
  }
  if (content.status === 'PUBLISHING') {
    throw new ConflictError('Content is currently being published', 'CONTENT_IN_FLIGHT');
  }

  const targetAccountId =
    effectiveSingleAccountId ?? content.socialAccountId ?? content.brand.defaultAccountId;
  let targetPlatform = content.socialAccount?.platform || content.targetPlatform || 'LINKEDIN';
  if (
    targetAccountId &&
    (!effectiveSingleAccountId || effectiveSingleAccountId !== content.socialAccountId) &&
    prisma.socialAccount?.findFirst
  ) {
    const acc = await prisma.socialAccount.findFirst({
      where: { id: targetAccountId, userId },
      select: { platform: true },
    });
    if (acc?.platform) {
      targetPlatform = acc.platform;
    }
  }

  if (targetPlatform === 'INSTAGRAM' && !content.mediaAsset) {
    throw new BadRequestError(
      'Instagram posts require an image, Graphic Card PNG, or Carousel. Attach or generate media before scheduling.',
      'INSTAGRAM_MEDIA_REQUIRED'
    );
  }

  if (targetPlatform === 'TIKTOK' && content.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4') {
    throw new BadRequestError(
      'TikTok posts require a Short Video Reel (MP4). Generate a Short Video before scheduling.',
      'TIKTOK_VIDEO_REQUIRED'
    );
  }

  if (targetPlatform === 'YOUTUBE' && content.mediaAsset?.assetType !== 'SHORT_VIDEO_MP4') {
    throw new BadRequestError(
      'YouTube Shorts require a Short Video Reel (MP4). Generate a Short Video before scheduling.',
      'YOUTUBE_VIDEO_REQUIRED'
    );
  }

  const isStoryLane = content.contentType === 'STORY';
  const occupied = await prisma.content.findMany({
    where: {
      brandId: content.brandId,
      id: { not: content.id },
      ...(targetAccountId ? { socialAccountId: targetAccountId } : { targetPlatform }),
      contentType: isStoryLane ? 'STORY' : { not: 'STORY' },
      status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
      scheduledAt: { not: null },
    },
    select: {
      id: true,
      title: true,
      scheduledAt: true,
      mediaAsset: { select: { slideData: true } },
    },
  });

  let targetDate;
  if (scheduledAt) {
    targetDate = new Date(scheduledAt);
    if (Number.isNaN(targetDate.getTime())) {
      throw new BadRequestError('Invalid scheduledAt timestamp', 'INVALID_SCHEDULE_TIME');
    }

    const nearConflict = !isStoryLane ? findMinGapViolation(occupied, targetDate) : null;
    if (nearConflict) {
      const nextAllowed = new Date(
        new Date(nearConflict.scheduledAt).getTime() + MIN_PLATFORM_GAP_MS
      ).toISOString();
      throw new ConflictError(
        `Minimum ${MIN_PLATFORM_GAP_HOURS}-hour gap required between uploads on ${targetPlatform} to prevent spam flags or view cannibalization. "${nearConflict.title}" is scheduled at ${new Date(nearConflict.scheduledAt).toISOString()}; earliest valid time after it is ${nextAllowed}.`,
        'PLATFORM_MIN_GAP_CONFLICT'
      );
    }

    const targetDayKey = getDateKeyInTimeZone(targetDate, content.brand.timezone);
    const newRatio = getVideoAspectRatio(content);
    const sameDayPost = occupied.find((item) => {
      if (getDateKeyInTimeZone(item.scheduledAt, content.brand.timezone) !== targetDayKey) {
        return false;
      }
      // Allow YouTube 9:16 Short + 16:9 Long-Form on the same calendar day once >= 6h gap passed above
      if (targetPlatform === 'YOUTUBE' && newRatio) {
        const existingRatio = getVideoAspectRatio(item);
        if (existingRatio && existingRatio !== newRatio) {
          return false;
        }
      }
      return true;
    });

    if (sameDayPost && !confirmSameDay) {
      throw new ConflictError(
        `${content.brand.name} already has a post ("${sameDayPost.title}") scheduled on ${targetDayKey} (${content.brand.timezone}). This would be a second post for that day—confirm to schedule anyway.`,
        'SAME_DAY_CONFLICT'
      );
    }
  } else {
    const [nextSlot] = computeNextScheduleSlots({
      postingDays: content.brand.postingDays,
      postingTime: content.brand.postingTime,
      timezone: content.brand.timezone,
      occupiedTimestamps: occupied.map((r) => r.scheduledAt),
      minGapHours: isStoryLane ? 0 : MIN_PLATFORM_GAP_HOURS,
      count: 1,
    });

    if (!nextSlot) {
      throw new BadRequestError('No available schedule slot found within lookahead window');
    }
    targetDate = nextSlot;
  }

  const result = await prisma.$transaction(async (tx) => {
    // Cancel any older pending/failed jobs for this content before creating the new scheduled job
    await tx.publishingJob.updateMany({
      where: {
        contentId: content.id,
        status: { in: ['PENDING', 'FAILED', 'MANUAL_REQUIRED'] },
      },
      data: {
        status: 'CANCELLED',
        lockedAt: null,
        lockedBy: null,
      },
    });

    const updatedContent = await tx.content.update({
      where: { id: content.id },
      data: {
        socialAccountId: targetAccountId,
        targetPlatform,
        status: 'SCHEDULED',
        scheduledAt: targetDate,
        lastError: null,
      },
    });

    const idempotencyKey = `pub:${content.id}:${targetDate.getTime()}:${crypto.randomBytes(4).toString('hex')}`;
    const job = await tx.publishingJob.create({
      data: {
        contentId: content.id,
        socialAccountId: targetAccountId,
        scheduledAt: targetDate,
        status: 'PENDING',
        idempotencyKey,
      },
    });

    return { content: updatedContent, job };
  });

  await recordActivity(
    {
      userId,
      action: 'CONTENT_SCHEDULED',
      entityType: 'PublishingJob',
      entityId: result.job.id,
      metadata: {
        contentId: content.id,
        brandId: content.brandId,
        scheduledAt: targetDate.toISOString(),
      },
    },
    prisma
  );

  return {
    content: sanitizeContentForClient(result.content),
    job: result.job,
  };
}

export async function listPublishingQueue(
  userId,
  { status, brandId, limit = 50 } = {},
  prisma = getPrisma()
) {
  const jobs = await prisma.publishingJob.findMany({
    where: {
      content: {
        brand: { userId },
        ...(brandId ? { brandId } : {}),
      },
      ...(status ? { status } : {}),
    },
    include: {
      content: {
        select: {
          id: true,
          title: true,
          hook: true,
          body: true,
          hashtags: true,
          status: true,
          targetPlatform: true,
          contentType: true,
          externalPostId: true,
          externalPostUrl: true,
          brand: {
            select: { id: true, name: true, slug: true, brandType: true, timezone: true },
          },
        },
      },
      socialAccount: {
        select: {
          id: true,
          platform: true,
          accountName: true,
          accountType: true,
          connectionStatus: true,
          publishingEnabled: true,
        },
      },
    },
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
    take: Math.min(Number(limit) || 50, 100),
  });

  return jobs;
}

export async function cancelPublishingJob(userId, jobId, prisma = getPrisma()) {
  const job = await prisma.publishingJob.findFirst({
    where: { id: jobId, content: { brand: { userId } } },
  });
  if (!job) {
    throw new NotFoundError('Publishing job not found', 'JOB_NOT_FOUND');
  }
  if (job.status === 'COMPLETED' || job.status === 'PROCESSING' || job.status === 'LOCKED') {
    throw new ConflictError(`Cannot cancel job in ${job.status} state`, 'JOB_CANNOT_CANCEL');
  }

  const [updatedJob] = await prisma.$transaction([
    prisma.publishingJob.update({
      where: { id: jobId },
      data: { status: 'CANCELLED', lockedAt: null, lockedBy: null },
    }),
    prisma.content.update({
      where: { id: job.contentId },
      data: { status: 'DRAFT', scheduledAt: null },
    }),
  ]);

  await recordActivity(
    {
      userId,
      action: 'PUBLISHING_JOB_CANCELLED',
      entityType: 'PublishingJob',
      entityId: jobId,
    },
    prisma
  );

  return updatedJob;
}

export async function retryPublishingJob(userId, jobId, prisma = getPrisma()) {
  const job = await prisma.publishingJob.findFirst({
    where: { id: jobId, content: { brand: { userId } } },
    include: { content: true },
  });
  if (!job) {
    throw new NotFoundError('Publishing job not found', 'JOB_NOT_FOUND');
  }
  if (job.content.externalPostId || job.content.status === 'PUBLISHED') {
    throw new ConflictError('Content is already published', 'ALREADY_PUBLISHED');
  }
  if (job.status !== 'FAILED' && job.status !== 'MANUAL_REQUIRED') {
    throw new ConflictError('Only FAILED or MANUAL_REQUIRED jobs can be re-queued', 'JOB_NOT_RETRYABLE');
  }

  const now = new Date();
  const [updatedJob] = await prisma.$transaction([
    prisma.publishingJob.update({
      where: { id: jobId },
      data: {
        status: 'PENDING',
        attempts: 0,
        nextRetryAt: now,
        scheduledAt: now,
        lastError: null,
        errorCategory: null,
        lockedAt: null,
        lockedBy: null,
      },
    }),
    prisma.content.update({
      where: { id: job.contentId },
      data: { status: 'SCHEDULED', lastError: null },
    }),
  ]);

  await recordActivity(
    {
      userId,
      action: 'PUBLISHING_JOB_REQUEUED',
      entityType: 'PublishingJob',
      entityId: jobId,
    },
    prisma
  );

  return updatedJob;
}
