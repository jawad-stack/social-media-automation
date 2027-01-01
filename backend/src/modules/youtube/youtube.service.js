import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { decryptSecret, encryptSecret, sha256Hex } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { formatCopyReadyPost } from '../content/content.service.js';
import { sanitizeAccountForClient } from '../linkedin/linkedin.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { buildThumbnailSpecFromContent } from '../media/media.service.js';
import { renderClickbaitThumbnailPngBuffer } from '../media/thumbnail.renderer.js';
import {
  buildYouTubeAuthorizationUrl,
  createYouTubeClient,
  generatePkcePair,
  YouTubeApiError,
} from './youtube.client.js';

const STATE_TTL_MS = 10 * 60 * 1000;
const REFRESH_LEEWAY_MS = 5 * 60 * 1000;

export function getYouTubeReadinessStatus(env = getEnv()) {
  const missingVars = [];
  if (!env.YOUTUBE_CLIENT_ID || env.YOUTUBE_CLIENT_ID.startsWith('replace-')) {
    missingVars.push('YOUTUBE_CLIENT_ID');
  }
  if (!env.YOUTUBE_CLIENT_SECRET || env.YOUTUBE_CLIENT_SECRET.startsWith('replace-')) {
    missingVars.push('YOUTUBE_CLIENT_SECRET');
  }

  return {
    configured: env.hasYouTubeConfig,
    missingVars,
    redirectUri: env.YOUTUBE_REDIRECT_URI,
    scopes: env.youtubeScopes,
    privacyStatus: env.YOUTUBE_PRIVACY_STATUS,
  };
}

function buildCapabilitySummary(scopes = [], privacyStatus = 'public') {
  const hasUpload = scopes.some((s) => s.includes('youtube.upload') || s.endsWith('/youtube'));
  if (!hasUpload) {
    return {
      publishingEnabled: false,
      capabilityReason: 'Missing youtube.upload scope. Reconnect YouTube and grant upload access.',
    };
  }
  return {
    publishingEnabled: true,
    capabilityReason: `YouTube Shorts upload ready (default visibility: ${privacyStatus}).`,
  };
}

export async function getUsableYouTubeAccessToken(account, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.youtubeClient || createYouTubeClient();
  const env = getEnv();

  if (!account.accessTokenEncrypted) {
    throw new YouTubeApiError('YouTube account has no access token stored. Reconnect YouTube.', {
      statusCode: 401,
      category: 'AUTH_PERMANENT',
    });
  }

  const now = Date.now();
  const expiresAt = account.tokenExpiresAt ? new Date(account.tokenExpiresAt).getTime() : null;
  if (!expiresAt || expiresAt - now > REFRESH_LEEWAY_MS) {
    return decryptSecret(account.accessTokenEncrypted, env.TOKEN_ENCRYPTION_KEY);
  }

  if (!account.refreshTokenEncrypted) {
    throw new YouTubeApiError(
      'YouTube access token expired and no refresh token is stored. Reconnect YouTube.',
      { statusCode: 401, category: 'AUTH_PERMANENT' }
    );
  }

  const refreshToken = decryptSecret(account.refreshTokenEncrypted, env.TOKEN_ENCRYPTION_KEY);
  const refreshed = await client.refreshAccessToken({
    refreshToken,
    clientId: env.YOUTUBE_CLIENT_ID,
    clientSecret: env.YOUTUBE_CLIENT_SECRET,
  });

  const nextExpires = new Date(Date.now() + (Number(refreshed.expires_in) || 3599) * 1000);
  await prisma.socialAccount.update({
    where: { id: account.id },
    data: {
      accessTokenEncrypted: encryptSecret(refreshed.access_token, env.TOKEN_ENCRYPTION_KEY),
      ...(refreshed.refresh_token
        ? { refreshTokenEncrypted: encryptSecret(refreshed.refresh_token, env.TOKEN_ENCRYPTION_KEY) }
        : {}),
      tokenExpiresAt: nextExpires,
      lastValidatedAt: new Date(),
    },
  });

  return refreshed.access_token;
}

export async function startYouTubeOAuth(userId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const env = getEnv();
  const { addAccount = false, manualOnly = false, videoKitEnabled = false } = deps;

  if (!env.hasYouTubeConfig) {
    throw new BadRequestError(
      'YouTube OAuth is not configured yet. Add YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET first.',
      'YOUTUBE_NOT_CONFIGURED'
    );
  }

  const state = crypto.randomBytes(24).toString('hex');
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const stateHash = sha256Hex(state);
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);
  const oauthMeta =
    addAccount || manualOnly || videoKitEnabled
      ? { addAccount: Boolean(addAccount), manualOnly: Boolean(manualOnly), videoKitEnabled: Boolean(videoKitEnabled) }
      : undefined;

  await prisma.oAuthState.create({
    data: {
      userId,
      platform: 'YOUTUBE',
      stateHash,
      accountType: 'PERSONAL',
      redirectUri: env.YOUTUBE_REDIRECT_URI,
      codeVerifierEncrypted: encryptSecret(codeVerifier, env.TOKEN_ENCRYPTION_KEY),
      ...(oauthMeta ? { metadata: oauthMeta } : {}),
      expiresAt,
    },
  });

  const authUrl = buildYouTubeAuthorizationUrl({
    clientId: env.YOUTUBE_CLIENT_ID,
    redirectUri: env.YOUTUBE_REDIRECT_URI,
    state,
    scopes: env.youtubeScopes,
    codeChallenge,
    selectAccount: true,
  });

  await recordActivity(
    {
      userId,
      action: 'YOUTUBE_OAUTH_STARTED',
      entityType: 'OAuthState',
      metadata: { scopes: env.youtubeScopes },
    },
    prisma
  );

  return {
    authUrl,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function handleYouTubeCallback(
  { code, state, error, errorDescription },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.youtubeClient || createYouTubeClient();
  const env = getEnv();

  if (!state) {
    throw new BadRequestError('Missing OAuth state parameter', 'INVALID_OAUTH_STATE');
  }

  const stateHash = sha256Hex(state);
  const now = new Date();
  const existingState = await prisma.oAuthState.findUnique({ where: { stateHash } });

  if (
    !existingState ||
    existingState.platform !== 'YOUTUBE' ||
    existingState.usedAt !== null ||
    existingState.expiresAt <= now
  ) {
    throw new UnauthorizedError('Invalid or expired YouTube OAuth state', 'INVALID_OAUTH_STATE');
  }

  const consumed = await prisma.oAuthState.updateMany({
    where: { id: existingState.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (consumed.count !== 1) {
    throw new UnauthorizedError('OAuth state already consumed', 'OAUTH_STATE_REPLAYED');
  }

  if (error) {
    await recordActivity(
      {
        userId: existingState.userId,
        level: 'WARN',
        action: 'YOUTUBE_OAUTH_DENIED',
        entityType: 'SocialAccount',
        metadata: { error, errorDescription },
      },
      prisma
    );
    return {
      ok: false,
      errorCode: error,
      message: errorDescription || 'YouTube authorization denied',
    };
  }

  if (!code) {
    throw new BadRequestError('Missing authorization code from Google', 'MISSING_OAUTH_CODE');
  }

  const codeVerifier = existingState.codeVerifierEncrypted
    ? decryptSecret(existingState.codeVerifierEncrypted, env.TOKEN_ENCRYPTION_KEY)
    : undefined;

  const tokenRes = await client.exchangeCodeForToken({
    code,
    clientId: env.YOUTUBE_CLIENT_ID,
    clientSecret: env.YOUTUBE_CLIENT_SECRET,
    redirectUri: existingState.redirectUri,
    codeVerifier,
  });

  const accessToken = tokenRes.access_token;
  const channel = await client.getMyChannel({ accessToken });

  const scopes = String(tokenRes.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const effectiveScopes = scopes.length ? scopes : env.youtubeScopes;
  const cap = buildCapabilitySummary(effectiveScopes, env.YOUTUBE_PRIVACY_STATUS);

  const tokenExpiresAt = new Date(Date.now() + (Number(tokenRes.expires_in) || 3599) * 1000);
  const encryptedRefresh = tokenRes.refresh_token
    ? encryptSecret(tokenRes.refresh_token, env.TOKEN_ENCRYPTION_KEY)
    : null;
  const oauthMeta =
    existingState.metadata && typeof existingState.metadata === 'object' ? existingState.metadata : {};
  const manualOnly = Boolean(oauthMeta.manualOnly);
  const videoKitEnabled = Boolean(oauthMeta.videoKitEnabled);

  const existingChannel = prisma.socialAccount.findFirst
    ? await prisma.socialAccount.findFirst({
        where: {
          userId: existingState.userId,
          platform: 'YOUTUBE',
          platformAccountId: channel.channelId,
        },
      })
    : null;

  const nextScheduleConfig = videoKitEnabled
    ? {
        ...(existingChannel?.scheduleConfig && typeof existingChannel.scheduleConfig === 'object'
          ? existingChannel.scheduleConfig
          : {}),
        videoKitEnabled: true,
      }
    : undefined;

  const saved = await prisma.socialAccount.upsert({
    where: {
      userId_platform_platformAccountId: {
        userId: existingState.userId,
        platform: 'YOUTUBE',
        platformAccountId: channel.channelId,
      },
    },
    update: {
      accountType: 'PERSONAL',
      accountName: channel.title,
      platformUrn: channel.channelId,
      accessTokenEncrypted: encryptSecret(accessToken, env.TOKEN_ENCRYPTION_KEY),
      ...(encryptedRefresh ? { refreshTokenEncrypted: encryptedRefresh } : {}),
      tokenExpiresAt,
      permissions: effectiveScopes,
      connectionStatus: 'CONNECTED',
      publishingEnabled: cap.publishingEnabled,
      capabilityReason: videoKitEnabled
        ? 'YouTube channel ready (Manual Video Studio Kit)'
        : cap.capabilityReason,
      ...(nextScheduleConfig ? { scheduleConfig: nextScheduleConfig } : {}),
      ...(videoKitEnabled ? { autoScheduleEnabled: false } : {}),
      lastValidatedAt: now,
    },
    create: {
      userId: existingState.userId,
      platform: 'YOUTUBE',
      accountType: 'PERSONAL',
      accountName: channel.title,
      platformAccountId: channel.channelId,
      platformUrn: channel.channelId,
      accessTokenEncrypted: encryptSecret(accessToken, env.TOKEN_ENCRYPTION_KEY),
      refreshTokenEncrypted: encryptedRefresh,
      tokenExpiresAt,
      permissions: effectiveScopes,
      connectionStatus: 'CONNECTED',
      publishingEnabled: cap.publishingEnabled,
      autoScheduleEnabled: manualOnly || videoKitEnabled ? false : true,
      ...(nextScheduleConfig ? { scheduleConfig: nextScheduleConfig } : {}),
      capabilityReason: videoKitEnabled
        ? 'YouTube channel ready (Manual Video Studio Kit)'
        : cap.capabilityReason,
      lastValidatedAt: now,
    },
  });

  await recordActivity(
    {
      userId: existingState.userId,
      action: 'YOUTUBE_CONNECTED',
      entityType: 'SocialAccount',
      entityId: saved.id,
      metadata: {
        accountName: saved.accountName,
        channelId: channel.channelId,
        scopes: effectiveScopes,
        publishingEnabled: saved.publishingEnabled,
      },
    },
    prisma
  );

  return { ok: true, account: sanitizeAccountForClient(saved) };
}

export async function validateYouTubeAccountConnection(userId, accountId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.youtubeClient || createYouTubeClient();
  const env = getEnv();

  const account = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId, platform: 'YOUTUBE' },
  });
  if (!account) {
    throw new NotFoundError('YouTube account not found', 'ACCOUNT_NOT_FOUND');
  }

  try {
    const accessToken = await getUsableYouTubeAccessToken(account, { prisma, youtubeClient: client });
    const channel = await client.getMyChannel({ accessToken });
    const cap = buildCapabilitySummary(account.permissions || [], env.YOUTUBE_PRIVACY_STATUS);

    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        accountName: channel.title || account.accountName,
        connectionStatus: 'CONNECTED',
        publishingEnabled: cap.publishingEnabled,
        capabilityReason: cap.capabilityReason,
        lastValidatedAt: new Date(),
      },
    });
    return sanitizeAccountForClient(updated);
  } catch (error) {
    const isPerm = error.category === 'AUTH_PERMANENT';
    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        connectionStatus: isPerm ? 'EXPIRED' : 'ERROR',
        publishingEnabled: !isPerm,
        capabilityReason: error.message,
        lastValidatedAt: new Date(),
      },
    });
    return sanitizeAccountForClient(updated);
  }
}

export async function publishContentToYouTubeAccount({
  content,
  account,
  prisma = getPrisma(),
  youtubeClient,
}) {
  const client = youtubeClient || createYouTubeClient();
  const env = getEnv();

  if (!account || account.connectionStatus !== 'CONNECTED') {
    throw new YouTubeApiError('YouTube account is not connected', {
      statusCode: 400,
      category: 'AUTH_PERMANENT',
    });
  }

  let asset = content.mediaAsset;
  if (asset && !asset.binaryData && prisma.mediaAsset?.findUnique) {
    asset = await prisma.mediaAsset.findUnique({ where: { id: asset.id } });
  }

  if (!asset || asset.assetType !== 'SHORT_VIDEO_MP4') {
    throw new YouTubeApiError(
      'YouTube Shorts publishing requires a rendered Short Video MP4 asset.',
      { statusCode: 400, category: 'VALIDATION' }
    );
  }

  if (asset.slideData?.renderStatus === 'RENDERING' || !asset.binaryData?.length) {
    throw new YouTubeApiError('Short video MP4 is still rendering; deferring YouTube upload.', {
      statusCode: 409,
      category: 'TRANSIENT',
    });
  }

  const accessToken = await getUsableYouTubeAccessToken(account, { prisma, youtubeClient: client });
  const title = content.title || content.hook || 'YouTube Video';
  const description = formatCopyReadyPost(content);
  const slideData = asset.slideData && typeof asset.slideData === 'object' ? asset.slideData : {};
  const isShort =
    slideData.aspectRatio !== '16:9' && Number(slideData.estimatedDurationSec || 45) <= 65;

  const uploadResult = await client.uploadShortVideo({
    accessToken,
    title,
    description,
    tags: content.hashtags || [],
    videoBuffer: asset.binaryData,
    privacyStatus: env.YOUTUBE_PRIVACY_STATUS,
    isShort,
  });

  if (uploadResult?.externalPostId && typeof client.setVideoThumbnail === 'function') {
    try {
      const thumbSpec = buildThumbnailSpecFromContent(content, slideData);
      const customSvg = slideData?.agentIllustrations?.[0]?.svgMarkup || '';
      const pngBuffer = renderClickbaitThumbnailPngBuffer({
        thumbnailSpec: thumbSpec,
        brandName: content.brand?.brandType === 'PERSONAL' ? 'Jawad Iqbal' : content.brand?.name || 'Jawad Iqbal',
        brandType: content.brand?.brandType || 'PERSONAL',
        aspectRatio: slideData.aspectRatio || '9:16',
        customSvg,
      });
      await client.setVideoThumbnail({
        accessToken,
        videoId: uploadResult.externalPostId,
        pngBuffer,
      });
    } catch (thumbErr) {
      logger.warn('YouTube custom thumbnail upload skipped (non-fatal)', {
        videoId: uploadResult.externalPostId,
        error: thumbErr.message,
      });
    }
  }

  return uploadResult;
}
