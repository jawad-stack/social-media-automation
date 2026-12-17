# API Documentation

Base URL: `/api` (proxied via Next.js `/api/*` or direct Express origin `http://localhost:5000/api`).

## Authentication

- **User Endpoints**: Require HTTP-only `la_session` cookie (set by `POST /api/auth/login`) or `Authorization: Bearer <jwt>`.
- **Worker Endpoints (`/api/jobs/*`)**: Require `X-Worker-Secret: <WORKER_SECRET>` header.

---

## Health

- `GET /api/health` — Liveness probe (service status, uptime, capability flags).
- `GET /api/health/db` — Database readiness probe (`SELECT 1` latency against Neon).

## Auth

- `POST /api/auth/login` — Body: `{ email, password }`. Sets `la_session` cookie.
- `POST /api/auth/logout` — Clears `la_session` cookie.
- `GET /api/auth/me` — Returns authenticated user profile.

## Overview & Analytics

- `GET /api/overview` — Dashboard KPIs, connected accounts, upcoming schedule, recent logs, unread notifications.
- `GET /api/analytics?days=30&brandId=...` — Real content status counts, snapshot sums, trends, and `apiSyncAvailable` flag.

## Brands

- `GET /api/brands` — List user's brands with default account info and counts.
- `GET /api/brands/:id` — Fetch single brand.
- `PATCH /api/brands/:id` — Update positioning, tone, pillars, topics, hashtags, `postingDays` (`0..6`), `postingTime` (`HH:MM`), `timezone`, `postsPerWeek`, `isActive`.

## Content & Manual Publishing

- `GET /api/content?brandId=...&status=...&limit=50` — List posts (`aiReasoning` stripped).
- `GET /api/content/manual-queue` — List `PENDING_MANUAL` posts with `copyReadyText`.
- `POST /api/content/generate` — Body: `{ brandId, pillar?, topic?, ideaId?, language: "EN"|"UR"|"BILINGUAL" }`.
- `POST /api/content` — Create manual draft `{ brandId, title, hook?, body, hashtags?, contentPillar?, language? }`.
- `GET /api/content/:id` — Get post + `copyReadyText`.
- `PATCH /api/content/:id` — Update editable draft fields.
- `POST /api/content/:id/regenerate` — Body: `{ instruction?, language? }`.
- `POST /api/content/:id/mark-published` — Body: `{ externalPostUrl?, externalPostId?, publishedAt? }`.

## AI Topic Research

- `GET /api/research/ideas?brandId=...&status=...` — List `ContentIdea` items.
- `POST /api/research/discover` — Body: `{ brandId, limitPerFeed?, useAiAnalysis? }`. Fetches RSS/Atom feeds.
- `POST /api/research/ideas/generate` — Body: `{ brandId, count? }`. Generates `AI_IDEATION` angles.
- `PATCH /api/research/ideas/:id` — Body: `{ status: "NEW"|"APPROVED"|"USED"|"DISMISSED" }`.

## LinkedIn OAuth & Accounts

- `GET /api/linkedin/connect?accountType=PERSONAL|ORGANIZATION` — Returns `{ authUrl, accountType, expiresAt }`.
- `GET /api/linkedin/callback` — Official OAuth callback; validates `OAuthState`, stores encrypted tokens, redirects to `${FRONTEND_URL}/accounts`.
- `POST /api/linkedin/publish/:contentId` — Immediately publish an authorized post via `POST /rest/posts`.
- `GET /api/accounts` — List sanitized `SocialAccount` records (tokens stripped).
- `POST /api/accounts/:id/validate` — Re-verify token expiry and scopes/ACLs against LinkedIn.
- `POST /api/accounts/:id/disconnect` — Wipe stored tokens and mark `DISCONNECTED`.

## Scheduler & Queue

- `GET /api/scheduler/queue?brandId=...&status=...` — List `PublishingJob` rows.
- `POST /api/scheduler/schedule` — Body: `{ contentId, scheduledAt?, socialAccountId? }`. Auto-picks next brand slot if `scheduledAt` omitted.
- `POST /api/scheduler/jobs/:jobId/cancel` — Cancel pending job and revert content to `DRAFT`.
- `POST /api/scheduler/jobs/:jobId/retry` — Re-queue `FAILED` / `MANUAL_REQUIRED` job.
- `POST /api/scheduler/run-now` — Manually trigger publishing queue execution.

## Engagement, Notifications & Logs

- `GET /api/engagement` — List comment reply suggestions (`MANUAL_ASSISTED`).
- `POST /api/engagement/suggest` — Body: `{ brandId?, contentId?, authorName?, commentText }`.
- `PATCH /api/engagement/:id/status` — Body: `{ status: "PENDING_REVIEW"|"COPIED"|"REPLIED_MANUALLY"|"DISMISSED" }`.
- `GET /api/notifications` / `POST /api/notifications/:id/read` / `POST /api/notifications/read-all`
- `GET /api/logs?level=INFO|WARN|ERROR&entityType=...&limit=80`

## Worker Endpoints (`X-Worker-Secret` Required)

- `POST /api/jobs/run-publishing` — Recover stale locks and process due `PublishingJob` rows.
- `POST /api/jobs/weekly-generation` — Generate and schedule missing weekly posts (up to `postsPerWeek`) per active brand.
- `POST /api/jobs/check-tokens` — Scan for tokens expiring within 7 days and emit alerts.
