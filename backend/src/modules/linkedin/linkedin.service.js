import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { decryptSecret, encryptSecret, sha256Hex } from '../../utils/crypto.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors.js';
import { formatCopyReadyPost, sanitizeContentForClient } from '../content/content.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { normalizeAccountScheduleConfig } from '../scheduler/scheduler.config.js';
import { buildAuthorizationUrl, createLinkedInClient, LinkedInApiError } from './linkedin.client.js';

const STATE_TTL_MS = 10 * 60 * 1000;
const VALID_ORG_ROLES = new Set([
  'ADMINISTRATOR',
  'CONTENT_ADMIN',
  'DIRECT_SPONSORED_CONTENT_POSTER',
]);

function parseGrantedScopes(scopeString, fallback = []) {
  if (!scopeString || typeof scopeString !== 'string') {
    return fallback;
  }
  return scopeString
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Strip encrypted token blobs before exposing SocialAccount objects to controllers or UI.
 */
export function sanitizeAccountForClient(account) {
  if (!account) return account;
  const {
    accessTokenEncrypted: _acc,
    refreshTokenEncrypted: _ref,
    ...safeAccount
  } = account;

  const now = Date.now();
  const expiresAtMs = safeAccount.tokenExpiresAt ? new Date(safeAccount.tokenExpiresAt).getTime() : null;
  const expiresInDays = expiresAtMs ? Math.ceil((expiresAtMs - now) / (1000 * 60 * 60 * 24)) : null;

  return {
    ...safeAccount,
    effectiveScheduleConfig: normalizeAccountScheduleConfig(
      safeAccount.platform,
      safeAccount.scheduleConfig
    ),
    isTokenExpired: expiresAtMs ? expiresAtMs <= now : false,
    expiresInDays,
    hasRefreshToken: Boolean(_ref),
  };
}

/**
 * Initiate official LinkedIn OAuth 2.0 authorization code flow with DB-backed CSRF state.
 */
export async function startLinkedInOAuth(
  userId,
  accountType = 'PERSONAL',
  optionsOrPrisma = {},
  maybePrisma = null
) {
  const isPrismaLike = optionsOrPrisma && typeof optionsOrPrisma.oAuthState === 'object';
  const options = isPrismaLike ? {} : optionsOrPrisma || {};
  const prisma = isPrismaLike ? optionsOrPrisma : maybePrisma || getPrisma();
  const { addAccount = false, manualOnly = false } = options;
  const env = getEnv();
  if (!env.hasLinkedInConfig) {
    throw new BadRequestError(
      'LinkedIn OAuth credentials are not configured in backend/.env',
      'LINKEDIN_NOT_CONFIGURED'
    );
  }

  const scopes = accountType === 'ORGANIZATION' ? env.orgScopes : env.personalScopes;
  if (!scopes.length) {
    throw new BadRequestError(
      'Organization publishing scopes (LINKEDIN_ORG_SCOPES) are not approved/configured yet. Use manual publishing for Hawkative Solutions.',
      'ORG_SCOPES_UNCONFIGURED'
    );
  }

  const rawState = crypto.randomBytes(32).toString('hex');
  const stateHash = sha256Hex(rawState);
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);
  const oauthMeta =
    addAccount || manualOnly ? { addAccount: Boolean(addAccount), manualOnly: Boolean(manualOnly) } : undefined;

  await prisma.oAuthState.create({
    data: {
      userId,
      stateHash,
      accountType,
      redirectUri: env.LINKEDIN_REDIRECT_URI,
      ...(oauthMeta ? { metadata: oauthMeta } : {}),
      expiresAt,
    },
  });

  const authUrl = buildAuthorizationUrl({
    clientId: env.LINKEDIN_CLIENT_ID,
    redirectUri: env.LINKEDIN_REDIRECT_URI,
    state: rawState,
    scopes,
  });

  await recordActivity(
    {
      userId,
      action: 'LINKEDIN_OAUTH_STARTED',
      entityType: 'OAuthState',
      metadata: { accountType, requestedScopes: scopes },
    },
    prisma
  );

  return { authUrl, accountType, expiresAt };
}

/**
 * Validate OAuth callback state, exchange code, verify permissions, and store encrypted tokens.
 */
export async function handleLinkedInCallback(
  { code, state, error, errorDescription },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.linkedInClient || createLinkedInClient();
  const env = getEnv();

  if (!state) {
    throw new BadRequestError('Missing OAuth state parameter', 'INVALID_OAUTH_STATE');
  }

  const stateHash = sha256Hex(state);
  const now = new Date();

  const existingState = await prisma.oAuthState.findUnique({ where: { stateHash } });
  if (!existingState || existingState.usedAt !== null || existingState.expiresAt <= now) {
    throw new UnauthorizedError('Invalid or expired OAuth state parameter', 'INVALID_OAUTH_STATE');
  }

  // Atomic consumption check prevents replay attacks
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
        action: 'LINKEDIN_OAUTH_DENIED',
        entityType: 'SocialAccount',
        metadata: { error, errorDescription, accountType: existingState.accountType },
      },
      prisma
    );
    return {
      ok: false,
      accountType: existingState.accountType,
      errorCode: error,
      message: errorDescription || 'LinkedIn authorization was cancelled or denied',
    };
  }

  if (!code) {
    throw new BadRequestError('Missing authorization code from LinkedIn', 'MISSING_OAUTH_CODE');
  }

  const tokenData = await client.exchangeCodeForToken({
    code,
    clientId: env.LINKEDIN_CLIENT_ID,
    clientSecret: env.LINKEDIN_CLIENT_SECRET,
    redirectUri: existingState.redirectUri,
  });

  const grantedScopes = parseGrantedScopes(tokenData.scope);
  const accessTokenEncrypted = encryptSecret(tokenData.access_token, env.TOKEN_ENCRYPTION_KEY);
  const refreshTokenEncrypted = tokenData.refresh_token
    ? encryptSecret(tokenData.refresh_token, env.TOKEN_ENCRYPTION_KEY)
    : null;

  const tokenExpiresAt = tokenData.expires_in
    ? new Date(Date.now() + Number(tokenData.expires_in) * 1000)
    : null;
  const refreshTokenExpiresAt = tokenData.refresh_token_expires_in
    ? new Date(Date.now() + Number(tokenData.refresh_token_expires_in) * 1000)
    : null;

  let accountData;
  if (existingState.accountType === 'PERSONAL') {
    const userInfo = await client.getUserInfo(tokenData.access_token);
    const hasPublishingScope = grantedScopes.includes('w_member_social');

    accountData = {
      accountName: userInfo.name || 'Personal LinkedIn',
      platformAccountId: userInfo.sub,
      platformUrn: `urn:li:person:${userInfo.sub}`,
      permissions: grantedScopes,
      connectionStatus: 'CONNECTED',
      publishingEnabled: hasPublishingScope,
      capabilityReason: hasPublishingScope
        ? 'Personal publishing authorized via w_member_social'
        : 'Connected, but w_member_social scope was not granted by LinkedIn',
    };
  } else {
    const capability = await verifyOrganizationCapability(
      tokenData.access_token,
      grantedScopes,
      client
    );
    accountData = {
      accountName: capability.accountName || 'Hawkative Solutions',
      platformAccountId: capability.organizationId,
      platformUrn: capability.organizationUrn,
      permissions: grantedScopes,
      connectionStatus: 'CONNECTED',
      publishingEnabled: capability.publishingEnabled,
      capabilityReason: capability.reason,
    };
  }

  const oauthMeta =
    existingState.metadata && typeof existingState.metadata === 'object' ? existingState.metadata : {};
  const manualOnly = Boolean(oauthMeta.manualOnly);

  const existingAccount = accountData.platformAccountId
    ? await prisma.socialAccount.findFirst({
        where: {
          userId: existingState.userId,
          platform: 'LINKEDIN',
          platformAccountId: accountData.platformAccountId,
        },
      })
    : await prisma.socialAccount.findFirst({
        where: {
          userId: existingState.userId,
          platform: 'LINKEDIN',
          accountType: existingState.accountType,
        },
      });

  const savedAccount = existingAccount
    ? await prisma.socialAccount.update({
        where: { id: existingAccount.id },
        data: {
          ...accountData,
          accessTokenEncrypted,
          refreshTokenEncrypted,
          tokenExpiresAt,
          refreshTokenExpiresAt,
          lastValidatedAt: new Date(),
        },
      })
    : await prisma.socialAccount.create({
        data: {
          userId: existingState.userId,
          platform: 'LINKEDIN',
          accountType: existingState.accountType,
          autoScheduleEnabled: manualOnly ? false : true,
          ...accountData,
          accessTokenEncrypted,
          refreshTokenEncrypted,
          tokenExpiresAt,
          refreshTokenExpiresAt,
          lastValidatedAt: new Date(),
        },
      });

  await recordActivity(
    {
      userId: existingState.userId,
      action: 'LINKEDIN_ACCOUNT_CONNECTED',
      entityType: 'SocialAccount',
      entityId: savedAccount.id,
      metadata: {
        accountType: existingState.accountType,
        publishingEnabled: savedAccount.publishingEnabled,
        permissions: grantedScopes,
      },
    },
    prisma
  );

  return {
    ok: true,
    account: sanitizeAccountForClient(savedAccount),
  };
}

/**
 * Verify LinkedIn Organization publishing eligibility:
 * 1) w_organization_social scope granted
 * 2) Approved organization ACL role (ADMINISTRATOR / CONTENT_ADMIN / etc.)
 */
export async function verifyOrganizationCapability(
  accessToken,
  grantedScopes = [],
  client = createLinkedInClient()
) {
  if (!grantedScopes.includes('w_organization_social')) {
    return {
      publishingEnabled: false,
      organizationId: null,
      organizationUrn: null,
      accountName: null,
      reason: 'Missing w_organization_social scope; manual publishing remains active',
    };
  }

  try {
    const acls = await client.getOrganizationAcls(accessToken);
    const eligible = acls.find((acl) => VALID_ORG_ROLES.has(acl.role));
    if (!eligible || !eligible.organization) {
      return {
        publishingEnabled: false,
        organizationId: null,
        organizationUrn: null,
        accountName: null,
        reason: 'Connected member does not hold an approved organization publishing role',
      };
    }

    const orgUrn = eligible.organization;
    const orgId = orgUrn.split(':').pop();
    return {
      publishingEnabled: true,
      organizationId: orgId,
      organizationUrn: orgUrn,
      accountName: 'Hawkative Solutions',
      reason: `Organization publishing authorized (${eligible.role})`,
    };
  } catch (error) {
    return {
      publishingEnabled: false,
      organizationId: null,
      organizationUrn: null,
      accountName: null,
      reason: `Organization API verification failed: ${error.message}`,
    };
  }
}

/**
 * Ensure an account has a valid, unexpired access token, refreshing ONLY when officially supported.
 */
export async function getUsableAccessToken(account, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.linkedInClient || createLinkedInClient();
  const env = getEnv();

  if (!account.accessTokenEncrypted || account.connectionStatus === 'DISCONNECTED') {
    throw new LinkedInApiError('Social account is not connected', {
      statusCode: 401,
      category: 'AUTH_PERMANENT',
    });
  }

  const now = Date.now();
  const expiresAtMs = account.tokenExpiresAt ? new Date(account.tokenExpiresAt).getTime() : null;
  const needsRefresh = expiresAtMs !== null && expiresAtMs <= now + 60 * 1000;

  if (!needsRefresh) {
    return decryptSecret(account.accessTokenEncrypted, env.TOKEN_ENCRYPTION_KEY);
  }

  const refreshExpiresMs = account.refreshTokenExpiresAt
    ? new Date(account.refreshTokenExpiresAt).getTime()
    : null;

  if (account.refreshTokenEncrypted && (!refreshExpiresMs || refreshExpiresMs > now)) {
    const refreshToken = decryptSecret(account.refreshTokenEncrypted, env.TOKEN_ENCRYPTION_KEY);
    const refreshed = await client.refreshAccessToken({
      refreshToken,
      clientId: env.LINKEDIN_CLIENT_ID,
      clientSecret: env.LINKEDIN_CLIENT_SECRET,
    });

    const newAccessEnc = encryptSecret(refreshed.access_token, env.TOKEN_ENCRYPTION_KEY);
    const newRefreshEnc = refreshed.refresh_token
      ? encryptSecret(refreshed.refresh_token, env.TOKEN_ENCRYPTION_KEY)
      : account.refreshTokenEncrypted;

    await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        accessTokenEncrypted: newAccessEnc,
        refreshTokenEncrypted: newRefreshEnc,
        tokenExpiresAt: refreshed.expires_in
          ? new Date(now + Number(refreshed.expires_in) * 1000)
          : account.tokenExpiresAt,
        connectionStatus: 'CONNECTED',
      },
    });

    return refreshed.access_token;
  }

  await prisma.socialAccount.update({
    where: { id: account.id },
    data: {
      connectionStatus: 'EXPIRED',
      publishingEnabled: false,
      capabilityReason: 'Access token expired; reconnect LinkedIn account',
    },
  });

  await prisma.notification.create({
    data: {
      userId: account.userId,
      type: 'TOKEN_EXPIRED',
      title: `${account.accountName} token expired`,
      message: 'Please reconnect your LinkedIn account to resume automated publishing.',
      metadata: { socialAccountId: account.id, accountType: account.accountType },
    },
  });

  throw new LinkedInApiError('LinkedIn access token expired and no refresh token is available', {
    statusCode: 401,
    category: 'AUTH_PERMANENT',
  });
}

/**
 * Re-validate live LinkedIn token and publishing permissions for an account.
 */
export async function validateAccountConnection(userId, accountId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.linkedInClient || createLinkedInClient();

  const account = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new NotFoundError('Social account not found', 'ACCOUNT_NOT_FOUND');
  }

  try {
    const accessToken = await getUsableAccessToken(account, deps);
    if (account.accountType === 'PERSONAL') {
      const userInfo = await client.getUserInfo(accessToken);
      const hasScope = account.permissions.includes('w_member_social');
      const updated = await prisma.socialAccount.update({
        where: { id: account.id },
        data: {
          accountName: userInfo.name || account.accountName,
          platformAccountId: userInfo.sub,
          platformUrn: `urn:li:person:${userInfo.sub}`,
          connectionStatus: 'CONNECTED',
          publishingEnabled: hasScope,
          capabilityReason: hasScope
            ? 'Personal publishing authorized via w_member_social'
            : 'Missing w_member_social scope',
          lastValidatedAt: new Date(),
        },
      });
      return sanitizeAccountForClient(updated);
    }

    const capability = await verifyOrganizationCapability(accessToken, account.permissions, client);
    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        connectionStatus: 'CONNECTED',
        publishingEnabled: capability.publishingEnabled,
        capabilityReason: capability.reason,
        platformAccountId: capability.organizationId || account.platformAccountId,
        platformUrn: capability.organizationUrn || account.platformUrn,
        lastValidatedAt: new Date(),
      },
    });
    return sanitizeAccountForClient(updated);
  } catch (error) {
    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        connectionStatus: error.category === 'AUTH_PERMANENT' ? 'EXPIRED' : 'ERROR',
        publishingEnabled: false,
        capabilityReason: error.message,
        lastValidatedAt: new Date(),
      },
    });
    return sanitizeAccountForClient(updated);
  }
}

/**
 * Upload attached PDF carousel or image to LinkedIn if present and return { id, title } for /rest/posts.
 */
export async function resolveAndUploadContentMedia({
  content,
  accessToken,
  ownerUrn,
  client,
  prisma,
}) {
  const asset = content.mediaAsset;
  if (!asset) return null;

  if (asset.externalUrn) {
    return {
      id: asset.externalUrn,
      title: asset.assetType === 'CAROUSEL_PDF' ? asset.title : undefined,
    };
  }

  const buffer = Buffer.from(asset.binaryData);
  const urn =
    asset.assetType === 'CAROUSEL_PDF'
      ? await client.uploadDocumentAsset({ accessToken, ownerUrn, buffer })
      : asset.assetType === 'SHORT_VIDEO_MP4'
        ? await client.uploadVideoAsset({ accessToken, ownerUrn, buffer })
        : await client.uploadImageAsset({
            accessToken,
            ownerUrn,
            buffer,
            mimeType: asset.mimeType,
          });

  if (prisma?.mediaAsset?.update) {
    await prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { externalUrn: urn },
    });
  }

  return {
    id: urn,
    title:
      asset.assetType === 'CAROUSEL_PDF' || asset.assetType === 'SHORT_VIDEO_MP4'
        ? asset.title
        : undefined,
  };
}

/**
 * Publish a Content item immediately via the official LinkedIn Posts API.
 * Enforces duplicate-post checks, account authorization, and confirmation-only PUBLISHED transitions.
 */
export async function publishContentToLinkedIn(userId, contentId, deps = {}) {
  const prisma = deps.prisma || getPrisma();
  const client = deps.linkedInClient || createLinkedInClient();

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
    throw new ConflictError('Content has already been published to LinkedIn', 'ALREADY_PUBLISHED');
  }

  const account =
    content.socialAccount ||
    (content.brand.defaultAccountId
      ? await prisma.socialAccount.findUnique({ where: { id: content.brand.defaultAccountId } })
      : null);

  if (!account || account.connectionStatus !== 'CONNECTED') {
    throw new BadRequestError('Target LinkedIn account is not connected', 'ACCOUNT_NOT_CONNECTED');
  }
  if (!account.publishingEnabled || !account.platformUrn) {
    throw new ForbiddenError(
      account.capabilityReason || 'Direct API publishing is not enabled for this account',
      'PUBLISHING_NOT_AUTHORIZED'
    );
  }

  const accessToken = await getUsableAccessToken(account, deps);
  const commentary = formatCopyReadyPost(content);

  try {
    const media = await resolveAndUploadContentMedia({
      content,
      accessToken,
      ownerUrn: account.platformUrn,
      client,
      prisma,
    });

    const published = await client.createPost({
      accessToken,
      authorUrn: account.platformUrn,
      commentary,
      media,
    });

    const updated = await prisma.content.update({
      where: { id: content.id },
      data: {
        socialAccountId: account.id,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        externalPostId: published.externalPostId,
        externalPostUrl: published.externalPostUrl,
        lastError: null,
      },
    });

    await recordActivity(
      {
        userId,
        action: 'LINKEDIN_POST_PUBLISHED',
        entityType: 'Content',
        entityId: content.id,
        metadata: {
          accountId: account.id,
          accountType: account.accountType,
          externalPostId: published.externalPostId,
        },
      },
      prisma
    );

    return sanitizeContentForClient(updated);
  } catch (error) {
    if (error instanceof LinkedInApiError && error.category === 'AUTH_PERMANENT') {
      await prisma.socialAccount.update({
        where: { id: account.id },
        data: {
          connectionStatus: 'EXPIRED',
          publishingEnabled: false,
          capabilityReason: error.message,
        },
      });
    }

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
        action: 'LINKEDIN_PUBLISH_FAILED',
        entityType: 'Content',
        entityId: content.id,
        metadata: {
          accountId: account.id,
          category: error.category || 'UNKNOWN',
          message: error.message,
        },
      },
      prisma
    );

    throw error;
  }
}
