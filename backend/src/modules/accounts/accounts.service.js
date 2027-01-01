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

  const cfg = scheduleConfig || {};
  const existingCfg =
    existing.scheduleConfig && typeof existing.scheduleConfig === 'object' ? existing.scheduleConfig : {};
  const mergedRaw = { ...existingCfg, ...cfg };
  const normalized = normalizeAccountScheduleConfig(existing.platform, mergedRaw);
  if (mergedRaw.videoKitEnabled !== undefined) {
    normalized.videoKitEnabled = Boolean(mergedRaw.videoKitEnabled);
  }

  const updated = await prisma.socialAccount.update({
    where: { id: accountId },
    data: {
      scheduleConfig: normalized,
      ...(normalized.videoKitEnabled === true ? { autoScheduleEnabled: false } : {}),
    },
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

export async function updateSocialAccountDetails(
  userId,
  accountId,
  { accountName, autoScheduleEnabled, videoKitEnabled } = {},
  prisma = getPrisma()
) {
  const existing = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!existing) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }

  const existingCfg =
    existing.scheduleConfig && typeof existing.scheduleConfig === 'object' ? existing.scheduleConfig : {};
  const canUseVideoKit = ['FACEBOOK', 'INSTAGRAM', 'YOUTUBE'].includes(existing.platform);
  const nextVideoKit =
    videoKitEnabled !== undefined && canUseVideoKit ? Boolean(videoKitEnabled) : existingCfg.videoKitEnabled;

  const nextScheduleConfig =
    videoKitEnabled !== undefined && canUseVideoKit
      ? {
          ...normalizeAccountScheduleConfig(existing.platform, existingCfg),
          videoKitEnabled: Boolean(videoKitEnabled),
        }
      : undefined;

  const updated = await prisma.socialAccount.update({
    where: { id: accountId },
    data: {
      ...(accountName ? { accountName: String(accountName).trim().slice(0, 120) } : {}),
      ...(nextVideoKit === true
        ? { autoScheduleEnabled: false }
        : autoScheduleEnabled !== undefined
          ? { autoScheduleEnabled: Boolean(autoScheduleEnabled) }
          : {}),
      ...(nextScheduleConfig ? { scheduleConfig: nextScheduleConfig } : {}),
    },
  });

  await recordActivity(
    {
      userId,
      action: 'SOCIAL_ACCOUNT_UPDATED',
      entityType: 'SocialAccount',
      entityId: accountId,
      metadata: {
        platform: existing.platform,
        accountName: updated.accountName,
        autoScheduleEnabled: updated.autoScheduleEnabled,
        videoKitEnabled: nextVideoKit,
      },
    },
    prisma
  );

  return sanitizeAccountForClient(updated);
}

export async function deleteSocialAccount(userId, accountId, prisma = getPrisma()) {
  const existing = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!existing) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }

  await prisma.socialAccount.delete({ where: { id: accountId } });
  await recordActivity(
    {
      userId,
      action: 'SOCIAL_ACCOUNT_REMOVED',
      entityType: 'SocialAccount',
      entityId: accountId,
      metadata: { platform: existing.platform, accountName: existing.accountName },
    },
    prisma
  );

  return { removed: true, id: accountId };
}
