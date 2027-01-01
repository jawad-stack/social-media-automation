import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { decryptSecret, encryptSecret, sha256Hex, timingSafeEqualString } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { formatCopyReadyPost } from '../content/content.service.js';
import { sanitizeAccountForClient } from '../linkedin/linkedin.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { renderCarouselSlidePngBuffer } from '../media/media.renderer.js';
import { buildMetaAuthorizationUrl, createMetaClient, MetaApiError } from './meta.client.js';

const STATE_TTL_MS = 10 * 60 * 1000;
const PUBLIC_MEDIA_TTL_MS = 15 * 60 * 1000;

/**
 * Create an HMAC-signed temporary URL so Meta Graph API can fetch rendered PNG slides for Instagram.
 */
export function buildSignedPublicMediaUrl(contentId, slideIndex = 0) {
  const env = getEnv();
  const baseUrl = env.PUBLIC_API_BASE_URL.replace(/\/$/, '');
  const exp = Date.now() + PUBLIC_MEDIA_TTL_MS;
  const payload = `${contentId}:${slideIndex}:${exp}`;
  const sig = crypto
    .createHmac('sha256', env.TOKEN_ENCRYPTION_KEY)
    .update(payload)
    .digest('hex');

  return `${baseUrl}/api/media/public/${contentId}/${slideIndex}?exp=${exp}&sig=${sig}`;
}

export function verifySignedMediaParams({ contentId, slideIndex, exp, sig }) {
  const expNum = Number(exp);
  if (!expNum || expNum <= Date.now() || typeof sig !== 'string') {
    return false;
  }
  const env = getEnv();
  const expected = crypto
    .createHmac('sha256', env.TOKEN_ENCRYPTION_KEY)
    .update(`${contentId}:${slideIndex}:${expNum}`)
    .digest('hex');

  return timingSafeEqualString(sig, expected);
}

/**
 * Return non-secret Meta Graph OAuth & Instagram public-media readiness metadata.
 */
export function getMetaReadinessStatus(env = getEnv()) {
  const missingVars = [];
  if (!env.META_APP_ID || env.META_APP_ID.startsWith('replace-')) missingVars.push('META_APP_ID');
  if (!env.META_APP_SECRET || env.META_APP_SECRET.startsWith('replace-')) {
    missingVars.push('META_APP_SECRET');
  }

  let isPublicMediaReady = false;
  try {
    const parsed = new URL(env.PUBLIC_API_BASE_URL || '');
    const isLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname.endsWith('.local');
    isPublicMediaReady = parsed.protocol === 'https:' && !isLocal;
  } catch {
    isPublicMediaReady = false;
  }

  return {
    configured: env.hasMetaConfig,
    missingVars,
    redirectUri: env.META_REDIRECT_URI,
    publicApiBaseUrl: env.PUBLIC_API_BASE_URL,
    isPublicMediaReady,
    graphVersion: env.META_GRAPH_VERSION,
    hasLoginConfigId: Boolean(env.META_LOGIN_CONFIG_ID?.trim()),
    scopes: env.metaScopes,
  };
}

/**
 * Validate a stored Facebook Page or Instagram Business connection against Meta Graph API.
 */
export async function validateMetaAccountConnection(userId, accountId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.metaClient || createMetaClient();
  const env = getEnv();

  const account = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId, platform: { in: ['FACEBOOK', 'INSTAGRAM'] } },
  });
  if (!account) {
    throw new NotFoundError('Meta account not found', 'ACCOUNT_NOT_FOUND');
  }

  if (!account.accessTokenEncrypted || !account.platformAccountId) {
    const disconnected = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        connectionStatus: 'DISCONNECTED',
        publishingEnabled: false,
        capabilityReason: 'Meta OAuth connection is missing an access token. Reconnect Meta.',
        lastValidatedAt: new Date(),
      },
    });
    return sanitizeAccountForClient(disconnected);
  }

  const token = decryptSecret(account.accessTokenEncrypted, env.TOKEN_ENCRYPTION_KEY);

  try {
    let nextName = account.accountName;
    if (account.platform === 'FACEBOOK') {
      const page = await client.verifyPageAccess({
        pageId: account.platformAccountId,
        pageAccessToken: token,
      });
      nextName = page?.name || account.accountName;
    } else {
      const ig = await client.verifyInstagramAccess({
        igUserId: account.platformAccountId,
        accessToken: token,
      });
      nextName = ig?.username ? `@${ig.username}` : ig?.name || account.accountName;
    }

    const readiness = getMetaReadinessStatus(env);
    const igNeedsHttpsNote =
      account.platform === 'INSTAGRAM' && !readiness.isPublicMediaReady
        ? ' (Warning: set PUBLIC_API_BASE_URL to your public HTTPS backend URL before Instagram image publishing.)'
        : '';

    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        accountName: nextName,
        connectionStatus: 'CONNECTED',
        publishingEnabled: true,
        capabilityReason:
          account.platform === 'INSTAGRAM'
            ? `Instagram Business publishing verified (${nextName})${igNeedsHttpsNote}`
            : `Facebook Page publishing verified (${nextName})`,
        lastValidatedAt: new Date(),
      },
    });
    return sanitizeAccountForClient(updated);
  } catch (error) {
    const isAuthFailure = error?.category === 'AUTH_PERMANENT' || error?.statusCode === 401 || error?.statusCode === 403;
    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        connectionStatus: isAuthFailure ? 'EXPIRED' : 'ERROR',
        publishingEnabled: false,
        capabilityReason: error.message || 'Meta Graph API validation failed',
        lastValidatedAt: new Date(),
      },
    });
    return sanitizeAccountForClient(updated);
  }
}

/**
 * Start Meta OAuth 2.0 flow to connect Facebook Pages and linked Instagram Business accounts.
 */
export async function startMetaOAuth(userId, optionsOrPrisma = {}, maybePrisma = null) {
  const isPrismaLike = optionsOrPrisma && typeof optionsOrPrisma.oAuthState === 'object';
  const options = isPrismaLike ? {} : optionsOrPrisma || {};
  const prisma = isPrismaLike ? optionsOrPrisma : maybePrisma || getPrisma();
  const { addAccount = false, reauth = false, manualOnly = false, videoKitEnabled = false } = options;
  const env = getEnv();
  if (!env.hasMetaConfig) {
    throw new BadRequestError(
      'Meta OAuth credentials (META_APP_ID / META_APP_SECRET) are not configured in environment.',
      'META_NOT_CONFIGURED'
    );
  }

  const rawState = crypto.randomBytes(32).toString('hex');
  const stateHash = sha256Hex(rawState);
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);
  const oauthMeta =
    addAccount || manualOnly || videoKitEnabled
      ? { addAccount: Boolean(addAccount), manualOnly: Boolean(manualOnly), videoKitEnabled: Boolean(videoKitEnabled) }
      : undefined;

  await prisma.oAuthState.create({
    data: {
      userId,
      platform: 'FACEBOOK',
      stateHash,
      accountType: 'ORGANIZATION',
      redirectUri: env.META_REDIRECT_URI,
      ...(oauthMeta ? { metadata: oauthMeta } : {}),
      expiresAt,
    },
  });

  const authUrl = buildMetaAuthorizationUrl({
    appId: env.META_APP_ID,
    redirectUri: env.META_REDIRECT_URI,
    state: rawState,
    scopes: env.metaScopes,
    graphVersion: env.META_GRAPH_VERSION,
    configId: env.META_LOGIN_CONFIG_ID,
    reauth: Boolean(reauth),
  });

  await recordActivity(
    {
      userId,
      action: 'META_OAUTH_STARTED',
      entityType: 'OAuthState',
      metadata: { scopes: env.metaScopes },
    },
    prisma
  );

  return { authUrl, expiresAt };
}

async function upsertMetaAccount(
  prisma,
  userId,
  {
    platform,
    platformAccountId,
    accountName,
    encryptedToken,
    permissions,
    capabilityReason,
    manualOnly = false,
    videoKitEnabled = false,
  }
) {
  const existing = await prisma.socialAccount.findFirst({
    where: { userId, platform, platformAccountId },
  });

  const nextScheduleConfig =
    videoKitEnabled && (platform === 'FACEBOOK' || platform === 'INSTAGRAM')
      ? {
          ...(existing?.scheduleConfig && typeof existing.scheduleConfig === 'object'
            ? existing.scheduleConfig
            : {}),
          videoKitEnabled: true,
        }
      : undefined;

  const payload = {
    accountName,
    platformAccountId,
    platformUrn: platform === 'INSTAGRAM' ? `ig:${platformAccountId}` : `fb:${platformAccountId}`,
    accessTokenEncrypted: encryptedToken,
    refreshTokenEncrypted: null,
    tokenExpiresAt: null, // Long-lived Facebook Page tokens do not expire while user grant remains active
    permissions,
    connectionStatus: 'CONNECTED',
    publishingEnabled: true,
    capabilityReason,
    lastValidatedAt: new Date(),
    ...(nextScheduleConfig ? { scheduleConfig: nextScheduleConfig } : {}),
  };

  if (existing) {
    return prisma.socialAccount.update({
      where: { id: existing.id },
      data: {
        ...payload,
        ...(videoKitEnabled ? { autoScheduleEnabled: false } : {}),
      },
    });
  }
  return prisma.socialAccount.create({
    data: {
      userId,
      platform,
      accountType: 'ORGANIZATION',
      autoScheduleEnabled: manualOnly || videoKitEnabled ? false : true,
      ...payload,
    },
  });
}

/**
 * Handle Meta OAuth callback: exchange for long-lived token, discover Facebook Page + IG Business, and store encrypted tokens.
 */
export async function handleMetaCallback({ code, state, error, errorDescription }, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.metaClient || createMetaClient();
  const env = getEnv();

  if (!state) {
    throw new BadRequestError('Missing OAuth state parameter', 'INVALID_OAUTH_STATE');
  }

  const stateHash = sha256Hex(state);
  const now = new Date();
  const existingState = await prisma.oAuthState.findUnique({ where: { stateHash } });
  if (
    !existingState ||
    existingState.platform !== 'FACEBOOK' ||
    existingState.usedAt !== null ||
    existingState.expiresAt <= now
  ) {
    throw new UnauthorizedError('Invalid or expired Meta OAuth state', 'INVALID_OAUTH_STATE');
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
        action: 'META_OAUTH_DENIED',
        entityType: 'SocialAccount',
        metadata: { error, errorDescription },
      },
      prisma
    );
    return { ok: false, errorCode: error, message: errorDescription || 'Meta authorization denied' };
  }

  if (!code) {
    throw new BadRequestError('Missing authorization code from Meta', 'MISSING_OAUTH_CODE');
  }

  const shortTokenRes = await client.exchangeCodeForUserToken({
    code,
    appId: env.META_APP_ID,
    appSecret: env.META_APP_SECRET,
    redirectUri: existingState.redirectUri,
  });

  const longTokenRes = await client.exchangeForLongLivedToken({
    shortToken: shortTokenRes.access_token,
    appId: env.META_APP_ID,
    appSecret: env.META_APP_SECRET,
  });

  const userToken = longTokenRes.access_token || shortTokenRes.access_token;
  const pages = await client.listManagedPagesAndInstagram(userToken, {
    appId: env.META_APP_ID,
    appSecret: env.META_APP_SECRET,
  });

  if (!pages.length) {
    const diagnostics = client.inspectOAuthDiagnostics
      ? await client.inspectOAuthDiagnostics(userToken, {
          appId: env.META_APP_ID,
          appSecret: env.META_APP_SECRET,
        })
      : null;

    await recordActivity(
      {
        userId: existingState.userId,
        level: 'WARN',
        action: 'META_NO_MANAGED_PAGES',
        entityType: 'SocialAccount',
        metadata: {
          hadConfigId: Boolean(env.META_LOGIN_CONFIG_ID?.trim()),
          diagnostics,
        },
      },
      prisma
    );
    return {
      ok: false,
      errorCode: 'NO_MANAGED_PAGES',
      message:
        'Meta returned 0 Pages. Ensure business_management + pages_show_list are enabled, check at least one Facebook Page during login (or remove post-automation in Facebook Settings -> Business Integrations and reconnect).',
    };
  }

  const oauthMeta =
    existingState.metadata && typeof existingState.metadata === 'object' ? existingState.metadata : {};
  const manualOnly = Boolean(oauthMeta.manualOnly);
  const videoKitEnabled = Boolean(oauthMeta.videoKitEnabled);

  const connectedAccounts = [];
  for (const page of pages) {
    if (!page.access_token) continue;
    const encryptedPageToken = encryptSecret(page.access_token, env.TOKEN_ENCRYPTION_KEY);

    const fbAcc = await upsertMetaAccount(prisma, existingState.userId, {
      platform: 'FACEBOOK',
      platformAccountId: page.id,
      accountName: page.name,
      encryptedToken: encryptedPageToken,
      permissions: ['pages_manage_posts', 'pages_read_engagement'],
      capabilityReason: videoKitEnabled
        ? 'Facebook Page ready (Manual Video Studio Kit)'
        : 'Facebook Page publishing authorized via Meta Graph API',
      manualOnly,
      videoKitEnabled,
    });
    connectedAccounts.push(sanitizeAccountForClient(fbAcc));

    if (page.instagram_business_account?.id) {
      const ig = page.instagram_business_account;
      const igAcc = await upsertMetaAccount(prisma, existingState.userId, {
        platform: 'INSTAGRAM',
        platformAccountId: ig.id,
        accountName: ig.username ? `@${ig.username}` : ig.name || `${page.name} IG`,
        encryptedToken: encryptedPageToken,
        permissions: ['instagram_basic', 'instagram_content_publish'],
        capabilityReason: videoKitEnabled
          ? `Instagram Business ready (Manual Video Studio Kit linked to ${page.name})`
          : `Instagram Business publishing linked to ${page.name}`,
        manualOnly,
        videoKitEnabled,
      });
      connectedAccounts.push(sanitizeAccountForClient(igAcc));
    }
  }

  if (connectedAccounts.length === 0) {
    await recordActivity(
      {
        userId: existingState.userId,
        level: 'WARN',
        action: 'META_PAGES_MISSING_TOKEN',
        entityType: 'SocialAccount',
        metadata: { pagesCount: pages.length, pageIds: pages.map((p) => p.id) },
      },
      prisma
    );
    return {
      ok: false,
      errorCode: 'PAGES_MISSING_ACCESS_TOKEN',
      message: 'Meta listed your Page(s) without a Page Access Token. Ensure pages_manage_posts is granted.',
    };
  }

  await recordActivity(
    {
      userId: existingState.userId,
      action: 'META_ACCOUNTS_CONNECTED',
      entityType: 'SocialAccount',
      metadata: {
        connectedCount: connectedAccounts.length,
        platforms: connectedAccounts.map((a) => a.platform),
      },
    },
    prisma
  );

  return { ok: true, accounts: connectedAccounts };
}

/**
 * Publish a Content item (with optional Graphic Card or Carousel slides) to Facebook Page or Instagram Business.
 */
export async function publishContentToMetaAccount({ content, account, brand, prisma = getPrisma(), metaClient }) {
  const client = metaClient || createMetaClient();
  const env = getEnv();

  if (!account.accessTokenEncrypted || account.connectionStatus !== 'CONNECTED') {
    throw new MetaApiError('Meta account is not connected', {
      statusCode: 401,
      category: 'AUTH_PERMANENT',
    });
  }

  const pageAccessToken = decryptSecret(account.accessTokenEncrypted, env.TOKEN_ENCRYPTION_KEY);
  const caption = formatCopyReadyPost(content);
  const asset = content.mediaAsset;

  if (account.platform === 'FACEBOOK') {
    if (asset?.assetType === 'SHORT_VIDEO_MP4' && asset.binaryData) {
      return client.publishToFacebookPage({
        pageId: account.platformAccountId,
        pageAccessToken,
        message: caption,
        video: {
          buffer: Buffer.from(asset.binaryData),
          title: content.title,
        },
      });
    }

    const images = [];
    if (asset?.assetType === 'CAROUSEL_PDF' && asset.slideData?.slides) {
      const totalSlides = 1 + asset.slideData.slides.length;
      for (let i = 0; i < Math.min(totalSlides, 10); i += 1) {
        const pngBuf = renderCarouselSlidePngBuffer({
          slideData: asset.slideData,
          slideIndex: i,
          brandName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
          authorSubtitle: brand.description,
          brandType: brand.brandType,
        });
        images.push({ buffer: pngBuf, mimeType: 'image/png' });
      }
    } else if (asset?.binaryData) {
      images.push({ buffer: Buffer.from(asset.binaryData), mimeType: asset.mimeType });
    }

    return client.publishToFacebookPage({
      pageId: account.platformAccountId,
      pageAccessToken,
      message: caption,
      images,
    });
  }

  if (account.platform === 'INSTAGRAM') {
    const readiness = getMetaReadinessStatus(env);
    if (!readiness.isPublicMediaReady) {
      throw new MetaApiError(
        `PUBLIC_API_BASE_URL ("${env.PUBLIC_API_BASE_URL}") must be a public HTTPS backend URL so Instagram Graph API can fetch rendered media.`,
        { statusCode: 400, category: 'VALIDATION' }
      );
    }

    if (content.contentType === 'STORY') {
      const mediaUrl = buildSignedPublicMediaUrl(content.id, 0);
      return client.publishToInstagram({
        igUserId: account.platformAccountId,
        accessToken: pageAccessToken,
        caption: '',
        isStory: true,
        ...(asset?.assetType === 'SHORT_VIDEO_MP4'
          ? { videoUrl: mediaUrl }
          : { imageUrls: [mediaUrl] }),
      });
    }

    if (asset?.assetType === 'SHORT_VIDEO_MP4') {
      const videoUrl = buildSignedPublicMediaUrl(content.id, 0);
      const coverUrl = buildSignedPublicMediaUrl(content.id, 'thumbnail');
      return client.publishToInstagram({
        igUserId: account.platformAccountId,
        accessToken: pageAccessToken,
        caption: caption.slice(0, 2200),
        videoUrl,
        coverUrl,
      });
    }

    const imageUrls = [];
    if (asset?.assetType === 'CAROUSEL_PDF' && asset.slideData?.slides) {
      const totalSlides = Math.min(1 + asset.slideData.slides.length, 10);
      for (let i = 0; i < totalSlides; i += 1) {
        imageUrls.push(buildSignedPublicMediaUrl(content.id, i));
      }
    } else if (asset) {
      imageUrls.push(buildSignedPublicMediaUrl(content.id, 0));
    }

    return client.publishToInstagram({
      igUserId: account.platformAccountId,
      accessToken: pageAccessToken,
      caption: caption.slice(0, 2200),
      imageUrls,
    });
  }

  throw new MetaApiError(`Unsupported Meta platform: ${account.platform}`, {
    statusCode: 400,
    category: 'VALIDATION',
  });
}
