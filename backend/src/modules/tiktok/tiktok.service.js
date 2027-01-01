import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { decryptSecret, encryptSecret, sha256Hex } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { formatCopyReadyPost } from '../content/content.service.js';
import { sanitizeAccountForClient } from '../linkedin/linkedin.service.js';
import { recordActivity } from '../logs/logs.service.js';
import {
  buildTikTokAuthorizationUrl,
  createTikTokClient,
  generatePkcePair,
  TikTokApiError,
} from './tiktok.client.js';

const STATE_TTL_MS = 10 * 60 * 1000;
const REFRESH_LEEWAY_MS = 5 * 60 * 1000;

export function getTikTokReadinessStatus(env = getEnv()) {
  const missingVars = [];
  if (!env.TIKTOK_CLIENT_KEY || env.TIKTOK_CLIENT_KEY.startsWith('replace-')) {
    missingVars.push('TIKTOK_CLIENT_KEY');
  }
  if (!env.TIKTOK_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET.startsWith('replace-')) {
    missingVars.push('TIKTOK_CLIENT_SECRET');
  }

  return {
    configured: env.hasTikTokConfig,
    missingVars,
    redirectUri: env.TIKTOK_REDIRECT_URI,
    scopes: env.tiktokScopes,
    postMode: env.TIKTOK_POST_MODE,
  };
}

function buildCapabilitySummary(scopes = [], creatorInfo = null, postMode = 'DIRECT_OR_INBOX') {
  const hasPublish = scopes.includes('video.publish');
  const hasUpload = scopes.includes('video.upload');
  const privacyOptions = creatorInfo?.privacy_level_options || [];

  if (!hasPublish && !hasUpload) {
    return {
      publishingEnabled: false,
      capabilityReason: 'Missing TikTok video.upload / video.publish scope. Reconnect and grant video scopes.',
    };
  }

  if (hasPublish && postMode !== 'INBOX') {
    if (privacyOptions.includes('PUBLIC_TO_EVERYONE')) {
      return {
        publishingEnabled: true,
        capabilityReason: 'TikTok Direct Post ready (Public visibility approved).',
      };
    }
    return {
      publishingEnabled: true,
      capabilityReason: hasUpload
        ? 'TikTok Sandbox/Unaudited mode: Direct Post publishes as Private (SELF_ONLY) or sends drafts to TikTok Inbox until App Audit is approved.'
        : 'TikTok Sandbox/Unaudited mode: Direct Post publishes as Private (SELF_ONLY) until App Audit is approved.',
    };
  }

  return {
    publishingEnabled: true,
    capabilityReason: 'TikTok Inbox Upload ready (videos arrive in your TikTok app Inbox drafts).',
  };
}

export async function getUsableTikTokAccessToken(account, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.tiktokClient || createTikTokClient();
  const env = getEnv();

  if (!account.accessTokenEncrypted) {
    throw new TikTokApiError('TikTok account has no access token stored. Reconnect TikTok.', {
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
    throw new TikTokApiError('TikTok access token expired and no refresh token is stored. Reconnect TikTok.', {
      statusCode: 401,
      category: 'AUTH_PERMANENT',
    });
  }

  const refreshToken = decryptSecret(account.refreshTokenEncrypted, env.TOKEN_ENCRYPTION_KEY);
  const refreshed = await client.refreshAccessToken({
    refreshToken,
    clientKey: env.TIKTOK_CLIENT_KEY,
    clientSecret: env.TIKTOK_CLIENT_SECRET,
  });

  const nextExpires = new Date(Date.now() + (Number(refreshed.expires_in) || 86400) * 1000);
  const nextRefreshExpires = refreshed.refresh_expires_in
    ? new Date(Date.now() + Number(refreshed.refresh_expires_in) * 1000)
    : account.refreshTokenExpiresAt;

  await prisma.socialAccount.update({
    where: { id: account.id },
    data: {
      accessTokenEncrypted: encryptSecret(refreshed.access_token, env.TOKEN_ENCRYPTION_KEY),
      ...(refreshed.refresh_token
        ? { refreshTokenEncrypted: encryptSecret(refreshed.refresh_token, env.TOKEN_ENCRYPTION_KEY) }
        : {}),
      tokenExpiresAt: nextExpires,
      refreshTokenExpiresAt: nextRefreshExpires,
      lastValidatedAt: new Date(),
    },
  });

  return refreshed.access_token;
}

export async function startTikTokOAuth(userId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const env = getEnv();
  const { manualOnly = false, addAccount = false } = deps;

  if (!env.hasTikTokConfig) {
    throw new BadRequestError(
      'TikTok OAuth is not configured yet. Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET first.',
      'TIKTOK_NOT_CONFIGURED'
    );
  }

  const state = crypto.randomBytes(24).toString('hex');
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const stateHash = sha256Hex(state);
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);
  const oauthMeta =
    manualOnly || addAccount ? { manualOnly: Boolean(manualOnly), addAccount: Boolean(addAccount) } : undefined;

  await prisma.oAuthState.create({
    data: {
      userId,
      platform: 'TIKTOK',
      stateHash,
      accountType: 'PERSONAL',
      redirectUri: env.TIKTOK_REDIRECT_URI,
      codeVerifierEncrypted: encryptSecret(codeVerifier, env.TOKEN_ENCRYPTION_KEY),
      ...(oauthMeta ? { metadata: oauthMeta } : {}),
      expiresAt,
    },
  });

  const authUrl = buildTikTokAuthorizationUrl({
    clientKey: env.TIKTOK_CLIENT_KEY,
    redirectUri: env.TIKTOK_REDIRECT_URI,
    state,
    scopes: env.tiktokScopes,
    codeChallenge,
  });

  await recordActivity(
    {
      userId,
      action: 'TIKTOK_OAUTH_STARTED',
      entityType: 'OAuthState',
      metadata: { scopes: env.tiktokScopes },
    },
    prisma
  );

  return {
    authUrl,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function handleTikTokCallback(
  { code, state, error, errorDescription },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.tiktokClient || createTikTokClient();
  const env = getEnv();

  if (!state) {
    throw new BadRequestError('Missing OAuth state parameter', 'INVALID_OAUTH_STATE');
  }

  const stateHash = sha256Hex(state);
  const now = new Date();
  const existingState = await prisma.oAuthState.findUnique({ where: { stateHash } });

  if (
    !existingState ||
    existingState.platform !== 'TIKTOK' ||
    existingState.usedAt !== null ||
    existingState.expiresAt <= now
  ) {
    throw new UnauthorizedError('Invalid or expired TikTok OAuth state', 'INVALID_OAUTH_STATE');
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
        action: 'TIKTOK_OAUTH_DENIED',
        entityType: 'SocialAccount',
        metadata: { error, errorDescription },
      },
      prisma
    );
    return { ok: false, errorCode: error, message: errorDescription || 'TikTok authorization denied' };
  }

  if (!code) {
    throw new BadRequestError('Missing authorization code from TikTok', 'MISSING_OAUTH_CODE');
  }

  const codeVerifier = existingState.codeVerifierEncrypted
    ? decryptSecret(existingState.codeVerifierEncrypted, env.TOKEN_ENCRYPTION_KEY)
    : undefined;

  const tokenRes = await client.exchangeCodeForToken({
    code,
    clientKey: env.TIKTOK_CLIENT_KEY,
    clientSecret: env.TIKTOK_CLIENT_SECRET,
    redirectUri: existingState.redirectUri,
    codeVerifier,
  });

  const accessToken = tokenRes.access_token;
  const scopes = String(tokenRes.scope || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const userInfo = await client.getUserInfo({ accessToken, scopes });
  const creatorInfo = await client.queryCreatorInfo({ accessToken });

  const openId = tokenRes.open_id || userInfo.open_id;
  if (!openId) {
    throw new TikTokApiError('TikTok did not return open_id for user', {
      statusCode: 502,
      category: 'TRANSIENT',
    });
  }

  const cap = buildCapabilitySummary(scopes, creatorInfo, env.TIKTOK_POST_MODE);
  const displayName = userInfo.username
    ? `@${userInfo.username.replace(/^@/, '')}`
    : userInfo.display_name || 'TikTok Creator';

  const tokenExpiresAt = new Date(Date.now() + (Number(tokenRes.expires_in) || 86400) * 1000);
  const refreshTokenExpiresAt = tokenRes.refresh_expires_in
    ? new Date(Date.now() + Number(tokenRes.refresh_expires_in) * 1000)
    : null;
  const oauthMeta =
    existingState.metadata && typeof existingState.metadata === 'object' ? existingState.metadata : {};
  const manualOnly = Boolean(oauthMeta.manualOnly);

  const saved = await prisma.socialAccount.upsert({
    where: {
      userId_platform_platformAccountId: {
        userId: existingState.userId,
        platform: 'TIKTOK',
        platformAccountId: openId,
      },
    },
    update: {
      accountType: 'PERSONAL',
      accountName: displayName,
      platformUrn: openId,
      accessTokenEncrypted: encryptSecret(accessToken, env.TOKEN_ENCRYPTION_KEY),
      refreshTokenEncrypted: tokenRes.refresh_token
        ? encryptSecret(tokenRes.refresh_token, env.TOKEN_ENCRYPTION_KEY)
        : null,
      tokenExpiresAt,
      refreshTokenExpiresAt,
      permissions: scopes,
      connectionStatus: 'CONNECTED',
      publishingEnabled: cap.publishingEnabled,
      capabilityReason: cap.capabilityReason,
      lastValidatedAt: now,
    },
    create: {
      userId: existingState.userId,
      platform: 'TIKTOK',
      accountType: 'PERSONAL',
      accountName: displayName,
      platformAccountId: openId,
      platformUrn: openId,
      accessTokenEncrypted: encryptSecret(accessToken, env.TOKEN_ENCRYPTION_KEY),
      refreshTokenEncrypted: tokenRes.refresh_token
        ? encryptSecret(tokenRes.refresh_token, env.TOKEN_ENCRYPTION_KEY)
        : null,
      tokenExpiresAt,
      refreshTokenExpiresAt,
      permissions: scopes,
      connectionStatus: 'CONNECTED',
      publishingEnabled: cap.publishingEnabled,
      autoScheduleEnabled: manualOnly ? false : true,
      capabilityReason: cap.capabilityReason,
      lastValidatedAt: now,
    },
  });

  await recordActivity(
    {
      userId: existingState.userId,
      action: 'TIKTOK_CONNECTED',
      entityType: 'SocialAccount',
      entityId: saved.id,
      metadata: {
        accountName: saved.accountName,
        scopes,
        publishingEnabled: saved.publishingEnabled,
      },
    },
    prisma
  );

  return { ok: true, account: sanitizeAccountForClient(saved) };
}

export async function validateTikTokAccountConnection(userId, accountId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.tiktokClient || createTikTokClient();
  const env = getEnv();

  const account = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId, platform: 'TIKTOK' },
  });
  if (!account) {
    throw new NotFoundError('TikTok account not found', 'ACCOUNT_NOT_FOUND');
  }

  try {
    const accessToken = await getUsableTikTokAccessToken(account, { prisma, tiktokClient: client });
    const userInfo = await client.getUserInfo({ accessToken, scopes: account.permissions || [] });
    const creatorInfo = await client.queryCreatorInfo({ accessToken });
    const cap = buildCapabilitySummary(account.permissions || [], creatorInfo, env.TIKTOK_POST_MODE);

    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        accountName: userInfo.username
          ? `@${userInfo.username.replace(/^@/, '')}`
          : userInfo.display_name || account.accountName,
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

export async function publishContentToTikTokAccount({
  content,
  account,
  prisma = getPrisma(),
  tiktokClient,
}) {
  const client = tiktokClient || createTikTokClient();
  const env = getEnv();

  if (!account || account.connectionStatus !== 'CONNECTED') {
    throw new TikTokApiError('TikTok account is not connected', {
      statusCode: 400,
      category: 'AUTH_PERMANENT',
    });
  }

  let asset = content.mediaAsset;
  if (asset && !asset.binaryData && prisma.mediaAsset?.findUnique) {
    asset = await prisma.mediaAsset.findUnique({ where: { id: asset.id } });
  }

  if (!asset || asset.assetType !== 'SHORT_VIDEO_MP4') {
    throw new TikTokApiError(
      'TikTok publishing requires a rendered Short Video MP4 asset.',
      { statusCode: 400, category: 'VALIDATION' }
    );
  }

  if (asset.slideData?.renderStatus === 'RENDERING' || !asset.binaryData?.length) {
    throw new TikTokApiError('Short video MP4 is still rendering; deferring TikTok upload.', {
      statusCode: 409,
      category: 'TRANSIENT',
    });
  }

  const accessToken = await getUsableTikTokAccessToken(account, { prisma, tiktokClient: client });
  const scopes = account.permissions || [];
  const creatorInfo = await client.queryCreatorInfo({ accessToken });
  const privacyOptions = creatorInfo?.privacy_level_options || [];

  let mode = 'DIRECT';
  let privacyLevel = 'SELF_ONLY';

  if (env.TIKTOK_POST_MODE === 'INBOX' || !scopes.includes('video.publish')) {
    mode = 'INBOX';
  } else if (privacyOptions.includes('PUBLIC_TO_EVERYONE')) {
    privacyLevel = 'PUBLIC_TO_EVERYONE';
  } else {
    privacyLevel = 'SELF_ONLY';
  }

  const caption = formatCopyReadyPost(content).slice(0, 2200);
  const isUnauditedClientError = (err) => {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '').toLowerCase();
    return (
      code.includes('unaudited_client') ||
      msg.includes('content-sharing-guidelines') ||
      (err?.statusCode === 403 && msg.includes('guidelines'))
    );
  };

  try {
    return await client.publishVideoFromBuffer({
      accessToken,
      title: caption,
      videoBuffer: asset.binaryData,
      privacyLevel,
      mode,
    });
  } catch (err) {
    if (mode !== 'DIRECT' || !isUnauditedClientError(err)) {
      throw err;
    }

    // 1) Retry Direct Post as SELF_ONLY if PUBLIC_TO_EVERYONE was rejected for an unaudited/sandbox app.
    if (privacyLevel !== 'SELF_ONLY') {
      try {
        return await client.publishVideoFromBuffer({
          accessToken,
          title: caption,
          videoBuffer: asset.binaryData,
          privacyLevel: 'SELF_ONLY',
          mode: 'DIRECT',
        });
      } catch (selfOnlyErr) {
        if (!isUnauditedClientError(selfOnlyErr)) {
          throw selfOnlyErr;
        }
        err = selfOnlyErr;
      }
    }

    // 2) If TikTok still blocks unaudited Direct Post (e.g. target account is not Private),
    // fall back to TikTok Inbox Draft upload when video.upload + DIRECT_OR_INBOX are enabled.
    if (env.TIKTOK_POST_MODE !== 'DIRECT' && scopes.includes('video.upload')) {
      return client.publishVideoFromBuffer({
        accessToken,
        title: caption,
        videoBuffer: asset.binaryData,
        privacyLevel: 'SELF_ONLY',
        mode: 'INBOX',
      });
    }

    throw err;
  }
}
