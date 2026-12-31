import crypto from 'node:crypto';
import { getPrisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import { formatCopyReadyPost } from '../content/content.service.js';
import { createLinkedInClient } from '../linkedin/linkedin.client.js';
import {
  getUsableAccessToken,
  resolveAndUploadContentMedia,
} from '../linkedin/linkedin.service.js';
import { publishContentToMetaAccount } from '../meta/meta.service.js';
import { publishContentToTikTokAccount } from '../tiktok/tiktok.service.js';
import { publishContentToYouTubeAccount } from '../youtube/youtube.service.js';
import { recordActivity } from '../logs/logs.service.js';

const LOCK_TIMEOUT_MS = 10 * 60 * 1000;
const BASE_RETRY_DELAY_MS = 5 * 60 * 1000;

/**
 * Compute exponential backoff delay in milliseconds for retryable errors.
 */
export function computeRetryDelayMs(attemptsSoFar, category, retryAfterSeconds = null) {
  if (category === 'RATE_LIMIT') {
    const minSeconds = Math.max(Number(retryAfterSeconds) || 60, 60);
    return minSeconds * 1000 * Math.pow(2, attemptsSoFar);
  }
  return BASE_RETRY_DELAY_MS * Math.pow(2, attemptsSoFar);
}

function isPermanentCategory(category) {
  return category === 'AUTH_PERMANENT' || category === 'VALIDATION';
}

/**
 * Recover stale locks left behind by crashed/timed-out workers.
 */
export async function recoverStalePublishingLocks(prisma = getPrisma(), now = new Date()) {
  const cutoff = new Date(now.getTime() - LOCK_TIMEOUT_MS);

  const staleJobs = await prisma.publishingJob.findMany({
    where: {
      status: { in: ['LOCKED', 'PROCESSING'] },
      lockedAt: { lt: cutoff },
    },
  });

  let recovered = 0;
  for (const job of staleJobs) {
    const nextAttempts = job.attempts + 1;
    const exhausted = nextAttempts >= job.maxAttempts;

    await prisma.publishingJob.update({
      where: { id: job.id },
      data: {
        status: exhausted ? 'FAILED' : 'PENDING',
        attempts: nextAttempts,
        lockedAt: null,
        lockedBy: null,
        lastError: 'Recovered stale worker lock after timeout',
        errorCategory: 'TRANSIENT',
        ...(exhausted ? { completedAt: now } : { nextRetryAt: now }),
      },
    });

    if (exhausted) {
      await prisma.content.update({
        where: { id: job.contentId },
        data: { status: 'FAILED', lastError: 'Publishing job timed out across max attempts' },
      });
    }

    await recordActivity(
      {
        level: 'WARN',
        action: 'PUBLISHING_STALE_LOCK_RECOVERED',
        entityType: 'PublishingJob',
        entityId: job.id,
        metadata: { exhausted, nextAttempts },
      },
      prisma
    );
    recovered += 1;
  }

  return recovered;
}

async function transitionToManualRequired(prisma, job, content, reason) {
  await prisma.$transaction([
    prisma.publishingJob.update({
      where: { id: job.id },
      data: {
        status: 'MANUAL_REQUIRED',
        lockedAt: null,
        lockedBy: null,
        lastError: reason,
        completedAt: new Date(),
      },
    }),
    prisma.content.update({
      where: { id: content.id },
      data: {
        status: 'PENDING_MANUAL',
        lastError: null,
      },
    }),
    prisma.notification.create({
      data: {
        userId: content.brand.userId,
        type: 'MANUAL_PUBLISH_REQUIRED',
        title: `${content.brand.name}: Ready for manual publishing`,
        message: `"${content.title}" is due and ready to copy and publish manually on LinkedIn.`,
        metadata: {
          contentId: content.id,
          brandId: content.brandId,
          reason,
        },
      },
    }),
  ]);

  await recordActivity(
    {
      userId: content.brand.userId,
      level: 'INFO',
      action: 'PUBLISHING_MOVED_TO_MANUAL',
      entityType: 'PublishingJob',
      entityId: job.id,
      metadata: { contentId: content.id, reason },
    },
    prisma
  );

  return { jobId: job.id, contentId: content.id, outcome: 'MANUAL_REQUIRED', reason };
}

async function handleJobFailure(prisma, job, content, account, error, now) {
  const category = error.category || 'TRANSIENT';
  const nextAttempts = job.attempts + 1;
  const shouldStop = isPermanentCategory(category) || nextAttempts >= job.maxAttempts;

  if (shouldStop) {
    await prisma.$transaction([
      prisma.publishingJob.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          attempts: nextAttempts,
          errorCategory: category,
          lastError: error.message,
          lockedAt: null,
          lockedBy: null,
          completedAt: now,
        },
      }),
      prisma.content.update({
        where: { id: content.id },
        data: {
          status: 'FAILED',
          lastError: error.message,
        },
      }),
      prisma.notification.create({
        data: {
          userId: content.brand.userId,
          type: 'PUBLISHING_FAILED',
          title: `Publishing failed for "${content.title}"`,
          message: error.message,
          metadata: {
            jobId: job.id,
            contentId: content.id,
            category,
          },
        },
      }),
    ]);

    if (category === 'AUTH_PERMANENT' && account) {
      await prisma.socialAccount.update({
        where: { id: account.id },
        data: {
          connectionStatus: 'EXPIRED',
          publishingEnabled: false,
          capabilityReason: error.message,
        },
      });
    }

    await recordActivity(
      {
        userId: content.brand.userId,
        level: 'ERROR',
        action: 'PUBLISHING_JOB_FAILED',
        entityType: 'PublishingJob',
        entityId: job.id,
        metadata: { contentId: content.id, category, attempts: nextAttempts, message: error.message },
      },
      prisma
    );

    return { jobId: job.id, contentId: content.id, outcome: 'FAILED', category, error: error.message };
  }

  const delayMs = computeRetryDelayMs(job.attempts, category, error.retryAfterSeconds);
  const nextRetryAt = new Date(now.getTime() + delayMs);

  await prisma.$transaction([
    prisma.publishingJob.update({
      where: { id: job.id },
      data: {
        status: 'PENDING',
        attempts: nextAttempts,
        nextRetryAt,
        errorCategory: category,
        lastError: error.message,
        lockedAt: null,
        lockedBy: null,
      },
    }),
    prisma.content.update({
      where: { id: content.id },
      data: {
        status: 'SCHEDULED',
        lastError: `Retry ${nextAttempts}/${job.maxAttempts} scheduled: ${error.message}`,
      },
    }),
  ]);

  await recordActivity(
    {
      userId: content.brand.userId,
      level: 'WARN',
      action: 'PUBLISHING_JOB_RETRY_SCHEDULED',
      entityType: 'PublishingJob',
      entityId: job.id,
      metadata: {
        contentId: content.id,
        category,
        attempts: nextAttempts,
        nextRetryAt: nextRetryAt.toISOString(),
      },
    },
    prisma
  );

  return {
    jobId: job.id,
    contentId: content.id,
    outcome: 'RETRY_SCHEDULED',
    nextRetryAt: nextRetryAt.toISOString(),
  };
}

/**
 * Process a single due PublishingJob with atomic lock acquisition, validation,
 * idempotency protection, and LinkedIn API execution.
 */
export async function processSinglePublishingJob(
  jobId,
  {
    workerId = `worker-${crypto.randomBytes(4).toString('hex')}`,
    now = new Date(),
    prisma = getPrisma(),
    linkedInClient,
    metaClient,
    tiktokClient,
    youtubeClient,
  } = {}
) {
  const client = linkedInClient || createLinkedInClient();

  // Atomic lock: only one worker can claim a PENDING unlocked job
  const lockResult = await prisma.publishingJob.updateMany({
    where: {
      id: jobId,
      status: 'PENDING',
      lockedAt: null,
    },
    data: {
      status: 'LOCKED',
      lockedAt: now,
      lockedBy: workerId,
    },
  });

  if (lockResult.count !== 1) {
    return { jobId, outcome: 'SKIPPED_LOCKED' };
  }

  const job = await prisma.publishingJob.findUnique({
    where: { id: jobId },
    include: {
      content: {
        include: {
          brand: true,
          socialAccount: true,
          mediaAsset: true,
        },
      },
      socialAccount: true,
    },
  });

  if (!job || !job.content) {
    return { jobId, outcome: 'NOT_FOUND' };
  }

  const content = job.content;

  // Idempotency guard: if already published externally, complete cleanly without re-posting
  if (content.status === 'PUBLISHED' || content.externalPostId) {
    await prisma.publishingJob.update({
      where: { id: job.id },
      data: {
        status: 'COMPLETED',
        lockedAt: null,
        lockedBy: null,
        completedAt: now,
        lastError: null,
      },
    });
    return { jobId: job.id, contentId: content.id, outcome: 'ALREADY_PUBLISHED_IDEMPOTENT' };
  }

  await prisma.$transaction([
    prisma.publishingJob.update({
      where: { id: job.id },
      data: { status: 'PROCESSING' },
    }),
    prisma.content.update({
      where: { id: content.id },
      data: { status: 'PUBLISHING' },
    }),
  ]);

  const commentary = formatCopyReadyPost(content);
  if (!commentary || commentary.length > 3000) {
    const validationErr = new Error('Post body is empty or exceeds LinkedIn 3000-character limit');
    validationErr.category = 'VALIDATION';
    return handleJobFailure(prisma, job, content, null, validationErr, now);
  }

  let account = job.socialAccount || content.socialAccount;
  if (!account && content.brand.defaultAccountId) {
    account = await prisma.socialAccount.findUnique({
      where: { id: content.brand.defaultAccountId },
    });
  }

  const isLinkedInCompany =
    (!account || (account.platform || 'LINKEDIN') === 'LINKEDIN') &&
    (content.brand.brandType === 'COMPANY' || account?.accountType === 'ORGANIZATION');

  if (
    isLinkedInCompany &&
    (!account ||
      account.connectionStatus !== 'CONNECTED' ||
      !account.publishingEnabled ||
      !account.platformUrn)
  ) {
    return transitionToManualRequired(
      prisma,
      job,
      content,
      account?.capabilityReason ||
        'Organization publishing API is not authorized; awaiting manual copy-and-publish.'
    );
  }

  if (
    !account ||
    account.connectionStatus !== 'CONNECTED' ||
    !account.publishingEnabled ||
    !account.platformUrn
  ) {
    const authErr = new Error(
      account?.capabilityReason || 'Target social account is not connected or lacks publishing scope'
    );
    authErr.category = 'AUTH_PERMANENT';
    return handleJobFailure(prisma, job, content, account, authErr, now);
  }

  try {
    if (
      content.contentType === 'VIDEO' &&
      content.mediaAsset?.assetType === 'SHORT_VIDEO_MP4' &&
      (content.mediaAsset.slideData?.renderStatus === 'RENDERING' ||
        !content.mediaAsset.sizeBytes)
    ) {
      const renderPendingErr = new Error(
        'Short video MP4 is still rendering; deferring publishing until render completes.'
      );
      renderPendingErr.category = 'TRANSIENT';
      return handleJobFailure(prisma, job, content, account, renderPendingErr, now);
    }

    let published;
    if (account.platform === 'FACEBOOK' || account.platform === 'INSTAGRAM') {
      published = await publishContentToMetaAccount({
        content,
        account,
        brand: content.brand,
        prisma,
        metaClient,
      });
    } else if (account.platform === 'TIKTOK') {
      published = await publishContentToTikTokAccount({
        content,
        account,
        prisma,
        tiktokClient,
      });
    } else if (account.platform === 'YOUTUBE') {
      published = await publishContentToYouTubeAccount({
        content,
        account,
        prisma,
        youtubeClient,
      });
    } else {
      const accessToken = await getUsableAccessToken(account, { prisma, linkedInClient: client });
      const media = await resolveAndUploadContentMedia({
        content,
        accessToken,
        ownerUrn: account.platformUrn,
        client,
        prisma,
      });
      published = await client.createPost({
        accessToken,
        authorUrn: account.platformUrn,
        commentary,
        media,
      });
    }

    await prisma.$transaction([
      prisma.content.update({
        where: { id: content.id },
        data: {
          socialAccountId: account.id,
          status: 'PUBLISHED',
          publishedAt: now,
          externalPostId: published.externalPostId,
          externalPostUrl: published.externalPostUrl,
          lastError: null,
        },
      }),
      prisma.publishingJob.update({
        where: { id: job.id },
        data: {
          socialAccountId: account.id,
          status: 'COMPLETED',
          completedAt: now,
          lockedAt: null,
          lockedBy: null,
          lastError: null,
          errorCategory: null,
        },
      }),
    ]);

    await recordActivity(
      {
        userId: content.brand.userId,
        action: 'PUBLISHING_JOB_COMPLETED',
        entityType: 'PublishingJob',
        entityId: job.id,
        metadata: {
          contentId: content.id,
          accountType: account.accountType,
          externalPostId: published.externalPostId,
        },
      },
      prisma
    );

    return {
      jobId: job.id,
      contentId: content.id,
      outcome: 'PUBLISHED',
      externalPostId: published.externalPostId,
    };
  } catch (error) {
    return handleJobFailure(prisma, job, content, account, error, now);
  }
}

/**
 * Fetch and execute all due publishing jobs (including stale-lock recovery).
 */
export async function runPublishingQueueWorker(
  { limit = 10, now = new Date(), prisma = getPrisma(), linkedInClient } = {}
) {
  const workerId = `worker-${crypto.randomBytes(4).toString('hex')}`;
  const recoveredLocks = await recoverStalePublishingLocks(prisma, now);

  const dueJobs = await prisma.publishingJob.findMany({
    where: {
      status: 'PENDING',
      scheduledAt: { lte: now },
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
    },
    orderBy: { scheduledAt: 'asc' },
    take: limit,
    select: { id: true },
  });

  const results = [];
  for (const job of dueJobs) {
    try {
      const outcome = await processSinglePublishingJob(job.id, {
        workerId,
        now,
        prisma,
        linkedInClient,
      });
      results.push(outcome);
    } catch (error) {
      logger.error('Unexpected worker error processing job', { jobId: job.id, error });
      results.push({ jobId: job.id, outcome: 'WORKER_ERROR', error: error.message });
    }
  }

  return {
    workerId,
    recoveredLocks,
    processedCount: results.length,
    results,
  };
}
