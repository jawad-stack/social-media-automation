import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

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

test('/api/auth/me returns 401 fast without hitting DB when unauthenticated', async () => {
  const app = createApp({ checkDb: async () => ({ ok: true, latencyMs: 1 }) });
  const start = performance.now();
  const res = await request(app).get('/api/auth/me');
  const elapsed = performance.now() - start;

  assert.equal(res.status, 401);
  assert.ok(elapsed < 300, `Expected < 300ms, got ${elapsed}ms`);
  assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');
});

test('/api/auth/me resolves signed-in user payload cleanly from verified JWT without slow DB round-trip', async () => {
  const app = createApp();
  const token = jwt.sign(
    { sub: 'user-1', email: 'owner@hawkative.test', name: 'Jawad' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  const start = performance.now();
  const res = await request(app).get('/api/auth/me').set('Cookie', [`la_session=${token}`]);
  const elapsed = performance.now() - start;

  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.id, 'user-1');
  assert.equal(res.body.data.user.email, 'owner@hawkative.test');
  assert.ok(elapsed < 100, `Expected < 100ms, got ${elapsed}ms`);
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

test('comparison content files carry verified source URLs and checked_at date within 120 days', () => {
  const maxAgeMs = 120 * 24 * 60 * 60 * 1000;
  const compareDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../frontend/content/compare'
  );
  const files = fs.readdirSync(compareDir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 3, 'Expected at least 3 comparison JSON files');

  for (const file of files) {
    const item = JSON.parse(fs.readFileSync(path.join(compareDir, file), 'utf8'));
    assert.ok(item.checked_at, `${item.slug} missing checked_at`);
    const checkedMs = new Date(`${item.checked_at}T00:00:00Z`).getTime();
    assert.ok(!Number.isNaN(checkedMs), `${item.slug} checked_at invalid`);
    assert.ok(Date.now() - checkedMs <= maxAgeMs, `${item.slug} checked_at older than 120 days`);
    assert.ok(Array.isArray(item.rows) && item.rows.length >= 6, `${item.slug} missing rows`);
    for (const row of item.rows) {
      assert.ok(
        row.sourceUrl && row.sourceUrl.startsWith('https://'),
        `${item.slug} row "${row.dimension}" missing sourceUrl`
      );
    }
  }
});
