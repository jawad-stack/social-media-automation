import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.PORT = '5009';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-over-32-characters-long';
process.env.TOKEN_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WORKER_SECRET = 'test-worker-secret-that-is-over-32-characters-long';
process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';

const { resetEnvCache } = await import('../src/config/env.js');
resetEnvCache();

const { createApp } = await import('../src/app.js');

test('every /api route sets X-Robots-Tag: noindex, nofollow', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');
});

test('/api/auth/me returns 401 fast without hitting the database when unauthenticated', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const start = performance.now();
  const res = await request(app).get('/api/auth/me');
  const elapsed = performance.now() - start;

  assert.equal(res.status, 401);
  assert.ok(elapsed < 300, `Expected < 300ms, got ${elapsed}ms`);
  assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');
});

test('POST /api/public/contact validates email and message length', async () => {
  const app = createApp();
  const badEmail = await request(app).post('/api/public/contact').send({
    email: 'not-an-email',
    message: 'Too short',
  });
  assert.equal(badEmail.status, 400);
});

test('POST /api/public/tools/hooks validates topic length limits', async () => {
  const app = createApp();
  const tooShort = await request(app).post('/api/public/tools/hooks').send({
    topic: 'ab',
  });
  assert.equal(tooShort.status, 400);

  const tooLong = await request(app)
    .post('/api/public/tools/hooks')
    .send({
      topic: 'x'.repeat(201),
    });
  assert.equal(tooLong.status, 400);
});

test('GET /api/seo/visibility requires authentication', async () => {
  const app = createApp();
  const res = await request(app).get('/api/seo/visibility');
  assert.equal(res.status, 401);
});
