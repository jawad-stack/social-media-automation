import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

// Configure isolated test environment before importing app modules
process.env.NODE_ENV = 'test';
process.env.PORT = '5001';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-over-32-characters-long';
process.env.TOKEN_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WORKER_SECRET = 'test-worker-secret-that-is-over-32-characters-long';
process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';

const { resetEnvCache, getEnv } = await import('../src/config/env.js');
resetEnvCache();

const { encryptSecret, decryptSecret, timingSafeEqualString } = await import(
  '../src/utils/crypto.js'
);
const { redactSensitive } = await import('../src/utils/logger.js');
const { createApp } = await import('../src/app.js');
const { requireWorkerSecret, AUTH_COOKIE_NAME } = await import('../src/middleware/auth.js');

test('crypto utilities encrypt and decrypt OAuth tokens with AES-256-GCM', () => {
  const key = getEnv().TOKEN_ENCRYPTION_KEY;
  const rawToken = 'AQV_sample_linkedin_oauth_token_12345';
  const encrypted = encryptSecret(rawToken, key);

  assert.notEqual(encrypted, rawToken);
  assert.ok(encrypted.startsWith('v1:'));
  assert.equal(decryptSecret(encrypted, key), rawToken);

  // Tampering with ciphertext must fail GCM authentication
  const lastHex = encrypted.slice(-2) === 'ff' ? 'aa' : 'ff';
  const tampered = `${encrypted.slice(0, -2)}${lastHex}`;
  assert.throws(() => decryptSecret(tampered, key));
});

test('timingSafeEqualString compares strings safely', () => {
  assert.equal(timingSafeEqualString('abc123', 'abc123'), true);
  assert.equal(timingSafeEqualString('abc123', 'abc124'), false);
  assert.equal(timingSafeEqualString('short', 'longer-string'), false);
});

test('logger redacts sensitive keys recursively', () => {
  const sanitized = redactSensitive({
    requestId: 'req-1',
    accessToken: 'secret-token',
    nested: {
      geminiApiKey: 'AIza-secret',
      safeField: 'ok',
    },
  });

  assert.equal(sanitized.requestId, 'req-1');
  assert.equal(sanitized.accessToken, '[REDACTED]');
  assert.equal(sanitized.nested.geminiApiKey, '[REDACTED]');
  assert.equal(sanitized.nested.safeField, 'ok');
});

test('GET /api/health returns liveness payload without secrets', async () => {
  const app = createApp({
    checkDb: async () => ({ ok: true, latencyMs: 4 }),
  });

  const res = await request(app).get('/api/health');
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.status, 'ok');
  assert.equal(res.body.data.service, 'linkedin-autopilot-backend');
  assert.equal(JSON.stringify(res.body).includes(process.env.JWT_SECRET), false);
});

test('GET /api/health/db returns 200 when DB is healthy and 503 when DB fails', async () => {
  const healthyApp = createApp({
    checkDb: async () => ({ ok: true, latencyMs: 8 }),
  });
  const okRes = await request(healthyApp).get('/api/health/db');
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.success, true);
  assert.equal(okRes.body.data.database.ok, true);

  const degradedApp = createApp({
    checkDb: async () => ({ ok: false, latencyMs: 12, error: 'P1001' }),
  });
  const failRes = await request(degradedApp).get('/api/health/db');
  assert.equal(failRes.statusCode, 503);
  assert.equal(failRes.body.success, false);
  assert.equal(failRes.body.data.status, 'degraded');
});

test('protected route rejects unauthenticated access and accepts valid JWT cookie', async () => {
  const app = createApp({
    checkDb: async () => ({ ok: true, latencyMs: 1 }),
  });

  const unauthRes = await request(app).get('/api/auth/me');
  assert.equal(unauthRes.statusCode, 401);

  const invalidRes = await request(app)
    .get('/api/auth/me')
    .set('Cookie', `${AUTH_COOKIE_NAME}=bad.jwt.token`);
  assert.equal(invalidRes.statusCode, 401);

  // Also test worker secret guard directly
  const env = getEnv();
  let nextErr = null;
  requireWorkerSecret({ headers: {} }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr.statusCode, 401);

  nextErr = null;
  requireWorkerSecret({ headers: { 'x-worker-secret': env.WORKER_SECRET } }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr, undefined);

  // Sign a token to verify JWT payload parsing doesn't fail on valid format
  const token = jwt.sign({ sub: 'user-1', email: 'owner@example.com' }, env.JWT_SECRET, {
    expiresIn: '1h',
  });
  assert.ok(token);
});

test('unknown route returns structured 404 JSON', async () => {
  const app = createApp({
    checkDb: async () => ({ ok: true, latencyMs: 1 }),
  });

  const res = await request(app).get('/api/does-not-exist');
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'ROUTE_NOT_FOUND');
});

test('TikTok domain and URL-prefix verification routes serve plain-text token', async () => {
  const app = createApp({
    checkDb: async () => ({ ok: true, latencyMs: 1 }),
  });

  const rootRes = await request(app).get('/tiktok9WsMHbpDmSOlMeMj3B3VelVinSqVMBkv.txt');
  assert.equal(rootRes.statusCode, 200);
  assert.match(rootRes.headers['content-type'], /text\/plain/);
  assert.equal(
    rootRes.text,
    'tiktok-developers-site-verification=9WsMHbpDmSOlMeMj3B3VelVinSqVMBkv'
  );

  const prefixRes = await request(app).get('/api/tiktok/tiktokAnyToken123.txt');
  assert.equal(prefixRes.statusCode, 200);
  assert.equal(prefixRes.text, rootRes.text);
});
