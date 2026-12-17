import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.PORT = '5001';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-over-32-characters-long';
process.env.TOKEN_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WORKER_SECRET = 'test-worker-secret-that-is-over-32-characters-long';
process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';
process.env.LINKEDIN_CLIENT_ID = 'mock-li-client-id';
process.env.LINKEDIN_CLIENT_SECRET = 'mock-li-client-secret';
process.env.LINKEDIN_REDIRECT_URI = 'http://localhost:5000/api/linkedin/callback';
process.env.LINKEDIN_API_VERSION = '202601';
process.env.LINKEDIN_PERSONAL_SCOPES = 'openid,profile,w_member_social';
process.env.LINKEDIN_ORG_SCOPES = '';

const { resetEnvCache, getEnv } = await import('../src/config/env.js');
resetEnvCache();

const { decryptSecret, encryptSecret, sha256Hex } = await import('../src/utils/crypto.js');
const { createLinkedInClient, buildAuthorizationUrl } = await import(
  '../src/modules/linkedin/linkedin.client.js'
);
const {
  handleLinkedInCallback,
  publishContentToLinkedIn,
  sanitizeAccountForClient,
  startLinkedInOAuth,
  verifyOrganizationCapability,
  getUsableAccessToken,
} = await import('../src/modules/linkedin/linkedin.service.js');
const { createApp } = await import('../src/app.js');

test('buildAuthorizationUrl constructs valid LinkedIn OAuth URL and blocks unapproved org scopes', async () => {
  const url = buildAuthorizationUrl({
    clientId: 'cid',
    redirectUri: 'http://localhost:5000/api/linkedin/callback',
    state: 'randomstate',
    scopes: ['openid', 'profile', 'w_member_social'],
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://www.linkedin.com');
  assert.equal(parsed.searchParams.get('client_id'), 'cid');
  assert.equal(parsed.searchParams.get('state'), 'randomstate');

  const fakePrisma = {
    oAuthState: { create: async () => ({ id: 'st-1' }) },
    activityLog: { create: async () => ({}) },
  };
  const started = await startLinkedInOAuth('user-1', 'PERSONAL', fakePrisma);
  assert.ok(started.authUrl.includes('w_member_social'));

  await assert.rejects(
    () => startLinkedInOAuth('user-1', 'ORGANIZATION', fakePrisma),
    /Organization publishing scopes/
  );
});

test('handleLinkedInCallback validates state, prevents replay, encrypts tokens, and strips secrets', async () => {
  const rawState = 'state-abc-123';
  const stateHash = sha256Hex(rawState);
  let consumedOnce = false;
  let savedRecord = null;

  const mockPrisma = {
    oAuthState: {
      findUnique: async ({ where }) =>
        where.stateHash === stateHash
          ? {
              id: 'os-1',
              userId: 'user-1',
              stateHash,
              accountType: 'PERSONAL',
              redirectUri: 'http://localhost:5000/api/linkedin/callback',
              expiresAt: new Date(Date.now() + 60_000),
              usedAt: consumedOnce ? new Date() : null,
            }
          : null,
      updateMany: async () => {
        if (consumedOnce) return { count: 0 };
        consumedOnce = true;
        return { count: 1 };
      },
    },
    socialAccount: {
      findFirst: async () => null,
      create: async ({ data }) => {
        savedRecord = { id: 'acc-1', ...data };
        return savedRecord;
      },
    },
    activityLog: { create: async () => ({}) },
  };

  const mockClient = {
    exchangeCodeForToken: async () => ({
      access_token: 'li_real_access_token_xyz',
      expires_in: 5184000,
      scope: 'openid,profile,w_member_social',
    }),
    getUserInfo: async () => ({
      sub: 'member987',
      name: 'Jawad Iqbal',
    }),
  };

  const result = await handleLinkedInCallback(
    { code: 'auth-code-1', state: rawState },
    { prisma: mockPrisma, linkedInClient: mockClient }
  );

  assert.equal(result.ok, true);
  assert.equal(result.account.platformUrn, 'urn:li:person:member987');
  assert.equal(result.account.publishingEnabled, true);
  assert.equal('accessTokenEncrypted' in result.account, false);
  assert.equal('refreshTokenEncrypted' in result.account, false);

  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  assert.equal(decryptSecret(savedRecord.accessTokenEncrypted, key), 'li_real_access_token_xyz');

  // Replaying the exact same state must be rejected
  await assert.rejects(
    () =>
      handleLinkedInCallback(
        { code: 'auth-code-1', state: rawState },
        { prisma: mockPrisma, linkedInClient: mockClient }
      ),
    /Invalid or expired OAuth state/
  );
});

test('verifyOrganizationCapability disables publishing when scope or org role is missing', async () => {
  const noScope = await verifyOrganizationCapability('tok', ['openid', 'profile']);
  assert.equal(noScope.publishingEnabled, false);

  const noRole = await verifyOrganizationCapability('tok', ['w_organization_social'], {
    getOrganizationAcls: async () => [{ role: 'VIEWER', organization: 'urn:li:organization:999' }],
  });
  assert.equal(noRole.publishingEnabled, false);

  const adminOk = await verifyOrganizationCapability('tok', ['w_organization_social'], {
    getOrganizationAcls: async () => [
      { role: 'ADMINISTRATOR', organization: 'urn:li:organization:555123' },
    ],
  });
  assert.equal(adminOk.publishingEnabled, true);
  assert.equal(adminOk.organizationUrn, 'urn:li:organization:555123');
});

test('getUsableAccessToken marks account EXPIRED when no refresh token exists', async () => {
  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  let updatedAccount = null;
  let createdNotification = null;

  const mockPrisma = {
    socialAccount: {
      update: async ({ data }) => {
        updatedAccount = data;
        return data;
      },
    },
    notification: {
      create: async ({ data }) => {
        createdNotification = data;
        return data;
      },
    },
  };

  await assert.rejects(
    () =>
      getUsableAccessToken(
        {
          id: 'acc-1',
          userId: 'user-1',
          accountName: 'Personal LinkedIn',
          accountType: 'PERSONAL',
          connectionStatus: 'CONNECTED',
          accessTokenEncrypted: encryptSecret('expired-tok', key),
          refreshTokenEncrypted: null,
          tokenExpiresAt: new Date(Date.now() - 1000),
        },
        { prisma: mockPrisma }
      ),
    /expired/i
  );

  assert.equal(updatedAccount.connectionStatus, 'EXPIRED');
  assert.equal(updatedAccount.publishingEnabled, false);
  assert.equal(createdNotification.type, 'TOKEN_EXPIRED');
});

test('createLinkedInClient sends configurable Linkedin-Version header and parses x-restli-id', async () => {
  let capturedRequest = null;
  const mockFetch = async (url, options) => {
    capturedRequest = { url, options };
    return {
      ok: true,
      status: 201,
      headers: new Headers({ 'x-restli-id': 'urn:li:share:700112233' }),
      text: async () => '',
    };
  };

  const client = createLinkedInClient({ fetchImpl: mockFetch, apiVersion: '202601' });
  const res = await client.createPost({
    accessToken: 'tok-123',
    authorUrn: 'urn:li:person:abc',
    commentary: 'Hello engineering community!',
  });

  assert.equal(capturedRequest.url, 'https://api.linkedin.com/rest/posts');
  assert.equal(capturedRequest.options.headers['Linkedin-Version'], '202601');
  assert.equal(capturedRequest.options.headers['X-Restli-Protocol-Version'], '2.0.0');
  const parsedBody = JSON.parse(capturedRequest.options.body);
  assert.equal(parsedBody.isReshareDisabledByAuthor, false);
  assert.equal('isReshareDisabledByCreator' in parsedBody, false);
  assert.equal(res.externalPostId, 'urn:li:share:700112233');
});

test('publishContentToLinkedIn prevents duplicate publish and never marks PUBLISHED on API error', async () => {
  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  let contentStatus = 'DRAFT';
  let accountStatus = 'CONNECTED';

  const makePrisma = (initialStatus, existingExternalId = null) => ({
    content: {
      findFirst: async () => ({
        id: 'cnt-1',
        title: 'Test Post',
        body: 'Full LinkedIn post body for verification.',
        hashtags: ['#NodeJS'],
        status: initialStatus,
        externalPostId: existingExternalId,
        brand: { id: 'b-1', defaultAccountId: 'acc-1' },
        socialAccount: {
          id: 'acc-1',
          userId: 'user-1',
          accountType: 'PERSONAL',
          platformUrn: 'urn:li:person:abc',
          connectionStatus: accountStatus,
          publishingEnabled: true,
          accessTokenEncrypted: encryptSecret('valid-tok', key),
          tokenExpiresAt: new Date(Date.now() + 3600_000),
        },
      }),
      update: async ({ data }) => {
        contentStatus = data.status;
        return { id: 'cnt-1', ...data };
      },
    },
    socialAccount: {
      update: async ({ data }) => {
        accountStatus = data.connectionStatus;
        return data;
      },
    },
    activityLog: { create: async () => ({}) },
  });

  // 1. Duplicate publish blocked
  await assert.rejects(
    () => publishContentToLinkedIn('user-1', 'cnt-1', { prisma: makePrisma('PUBLISHED', 'urn:li:share:1') }),
    /already been published/
  );

  // 2. Permanent 401 failure disables account & marks content FAILED (never PUBLISHED)
  const unauthorizedFetch = async () => ({
    ok: false,
    status: 401,
    headers: new Headers(),
    text: async () => JSON.stringify({ message: 'Invalid access token' }),
  });

  await assert.rejects(
    () =>
      publishContentToLinkedIn('user-1', 'cnt-1', {
        prisma: makePrisma('DRAFT'),
        linkedInClient: createLinkedInClient({ fetchImpl: unauthorizedFetch }),
      }),
    /Invalid access token/
  );

  assert.equal(contentStatus, 'FAILED');
  assert.equal(accountStatus, 'EXPIRED');
});

test('Phase 4 endpoints enforce authentication and sanitize account fields', async () => {
  const sanitized = sanitizeAccountForClient({
    id: 'acc-1',
    accountName: 'Personal',
    accessTokenEncrypted: 'secret',
    refreshTokenEncrypted: 'secret2',
    tokenExpiresAt: new Date(Date.now() + 5 * 86400 * 1000),
  });
  assert.equal('accessTokenEncrypted' in sanitized, false);
  assert.equal(sanitized.isTokenExpired, false);
  assert.equal(sanitized.hasRefreshToken, true);

  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const connectRes = await request(app).get('/api/linkedin/connect');
  const accountsRes = await request(app).get('/api/accounts');
  assert.equal(connectRes.statusCode, 401);
  assert.equal(accountsRes.statusCode, 401);
});
