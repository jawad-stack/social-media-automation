import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { decryptSecret, encryptSecret, sha256Hex, timingSafeEqualString } from '../../utils/crypto.js';
import { BadRequestError, UnauthorizedError } from '../../utils/errors.js';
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
 * Start Meta OAuth 2.0 flow to connect Facebook Pages and linked Instagram Business accounts.
 */
export async function startMetaOAuth(userId, prisma = getPrisma()) {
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

  await prisma.oAuthState.create({
    data: {
      userId,
      platform: 'FACEBOOK',
      stateHash,
      accountType: 'ORGANIZATION',
      redirectUri: env.META_REDIRECT_URI,
      expiresAt,
    },
  });

  const authUrl = buildMetaAuthorizationUrl({
    appId: env.META_APP_ID,
    redirectUri: env.META_REDIRECT_URI,
    state: rawState,
    scopes: env.metaScopes,
    graphVersion: env.META_GRAPH_VERSION,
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

async function upsertMetaAccount(prisma, userId, { platform, platformAccountId, accountName, encryptedToken, permissions, capabilityReason }) {
  const existing = await prisma.socialAccount.findFirst({
    where: { userId, platform, platformAccountId },
  });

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
  };

  if (existing) {
    return prisma.socialAccount.update({ where: { id: existing.id }, data: payload });
  }
  return prisma.socialAccount.create({
    data: {
      userId,
      platform,
      accountType: 'ORGANIZATION',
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
  const pages = await client.listManagedPagesAndInstagram(userToken);

  if (!pages.length) {
    return {
      ok: false,
      errorCode: 'NO_MANAGED_PAGES',
      message: 'No managed Facebook Pages found for this account.',
    };
  }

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
      capabilityReason: 'Facebook Page publishing authorized via Meta Graph API',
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
        capabilityReason: `Instagram Business publishing linked to ${page.name}`,
      });
      connectedAccounts.push(sanitizeAccountForClient(igAcc));
    }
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
