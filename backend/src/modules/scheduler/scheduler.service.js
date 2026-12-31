import crypto from 'node:crypto';
import { getPrisma } from '../../config/prisma.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { sanitizeContentForClient } from '../content/content.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { computeNextScheduleSlots, getDateKeyInTimeZone } from './scheduler.timezone.js';

/**
 * Schedule an existing Content item and enqueue a database-backed PublishingJob.
 * If scheduledAt is omitted, automatically picks the next open slot for the brand's timezone.
 * Enforces a 1-post-per-day warning (`SAME_DAY_CONFLICT`) unless `confirmSameDay` is true.
 */
export async function scheduleContentItem(
  userId,
  { contentId, scheduledAt, socialAccountId, confirmSameDay = false },
  prisma = getPrisma()
) {
  const content = await prisma.content.findFirst({
    where: { id: contentId, brand: { userId } },
    include: { brand: true, socialAccount: true, mediaAsset: true },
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

  const targetAccountId = socialAccountId ?? content.socialAccountId ?? content.brand.defaultAccountId;
  let targetPlatform = content.socialAccount?.platform || content.targetPlatform || 'LINKEDIN';
  if (targetAccountId && (!socialAccountId || socialAccountId !== content.socialAccountId) && prisma.socialAccount?.findFirst) {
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

  const occupied = await prisma.content.findMany({
    where: {
      brandId: content.brandId,
      id: { not: content.id },
      ...(targetAccountId ? { socialAccountId: targetAccountId } : { targetPlatform }),
      status: { in: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PENDING_MANUAL'] },
      scheduledAt: { not: null },
    },
    select: { id: true, title: true, scheduledAt: true },
  });

  let targetDate;
  if (scheduledAt) {
    targetDate = new Date(scheduledAt);
    if (Number.isNaN(targetDate.getTime())) {
      throw new BadRequestError('Invalid scheduledAt timestamp', 'INVALID_SCHEDULE_TIME');
    }

    const targetDayKey = getDateKeyInTimeZone(targetDate, content.brand.timezone);
    const sameDayPost = occupied.find(
      (item) => getDateKeyInTimeZone(item.scheduledAt, content.brand.timezone) === targetDayKey
    );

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
