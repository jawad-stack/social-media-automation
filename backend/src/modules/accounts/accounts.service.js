import { getPrisma } from '../../config/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { sanitizeAccountForClient, validateAccountConnection } from '../linkedin/linkedin.service.js';
import { validateMetaAccountConnection } from '../meta/meta.service.js';
import { validateTikTokAccountConnection } from '../tiktok/tiktok.service.js';
import { validateYouTubeAccountConnection } from '../youtube/youtube.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { normalizeAccountScheduleConfig } from '../scheduler/scheduler.config.js';

export async function listSocialAccounts(userId, prisma = getPrisma()) {
  const accounts = await prisma.socialAccount.findMany({
    where: { userId },
    orderBy: [{ accountType: 'asc' }, { createdAt: 'asc' }],
  });

  return accounts.map(sanitizeAccountForClient);
}

export async function getSocialAccountById(userId, accountId, prisma = getPrisma()) {
  const account = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }
  return sanitizeAccountForClient(account);
}

export async function disconnectSocialAccount(userId, accountId, prisma = getPrisma()) {
  const existing = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!existing) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }

  const updated = await prisma.socialAccount.update({
    where: { id: accountId },
    data: {
      accessTokenEncrypted: null,
      refreshTokenEncrypted: null,
      tokenExpiresAt: null,
      refreshTokenExpiresAt: null,
      permissions: [],
      connectionStatus: 'DISCONNECTED',
      publishingEnabled: false,
      capabilityReason: 'Disconnected by user',
    },
  });

  await recordActivity(
    {
      userId,
      action: 'SOCIAL_ACCOUNT_DISCONNECTED',
      entityType: 'SocialAccount',
      entityId: accountId,
      metadata: { accountType: existing.accountType },
    },
    prisma
  );

  return sanitizeAccountForClient(updated);
}

export async function revalidateSocialAccount(userId, accountId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const account = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }
  if (account.platform === 'FACEBOOK' || account.platform === 'INSTAGRAM') {
    return validateMetaAccountConnection(userId, accountId, deps);
  }
  if (account.platform === 'TIKTOK') {
    return validateTikTokAccountConnection(userId, accountId, deps);
  }
  if (account.platform === 'YOUTUBE') {
    return validateYouTubeAccountConnection(userId, accountId, deps);
  }
  return validateAccountConnection(userId, accountId, deps);
}

export async function updateAccountAutoSchedule(
  userId,
  accountId,
  autoScheduleEnabled,
  prisma = getPrisma()
) {
  const existing = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!existing) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }

  const updated = await prisma.socialAccount.update({
    where: { id: accountId },
    data: { autoScheduleEnabled: Boolean(autoScheduleEnabled) },
  });

  await recordActivity(
    {
      userId,
      action: 'SOCIAL_ACCOUNT_AUTOSCHEDULE_UPDATED',
      entityType: 'SocialAccount',
      entityId: accountId,
      metadata: { platform: existing.platform, autoScheduleEnabled: Boolean(autoScheduleEnabled) },
    },
    prisma
  );

  return sanitizeAccountForClient(updated);
}

export async function updateAccountScheduleConfig(
  userId,
  accountId,
  scheduleConfig,
  prisma = getPrisma()
) {
  const existing = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!existing) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }

  const normalized = normalizeAccountScheduleConfig(existing.platform, {
    ...(existing.scheduleConfig && typeof existing.scheduleConfig === 'object'
      ? existing.scheduleConfig
      : {}),
    ...(scheduleConfig || {}),
  });

  const updated = await prisma.socialAccount.update({
    where: { id: accountId },
    data: { scheduleConfig: normalized },
  });

  await recordActivity(
    {
      userId,
      action: 'SOCIAL_ACCOUNT_SCHEDULE_CONFIG_UPDATED',
      entityType: 'SocialAccount',
      entityId: accountId,
      metadata: { platform: existing.platform, scheduleConfig: normalized },
    },
    prisma
  );

  return sanitizeAccountForClient(updated);
}
