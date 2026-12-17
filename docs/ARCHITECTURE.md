# System Architecture

## Overview

LinkedIn Autopilot is a **modular monolith** split cleanly into:

1. **Frontend (`frontend/`)**: Next.js 15 App Router (JavaScript, Tailwind CSS, Lucide React) hosted on Vercel. Uses a Next.js rewrite (`/api/:path*` -> `${BACKEND_INTERNAL_URL}/api/:path*`) so session cookies remain first-party across Vercel and Render.
2. **Backend (`backend/`)**: Express.js (ES Modules, JavaScript) hosted on Render. `src/app.js` exports `createApp()` independently from `src/server.js` for testability and host portability.
3. **Database (`backend/prisma/`)**: Neon PostgreSQL accessed via Prisma ORM (`url` for `-pooler` runtime queries, `directUrl` for migrations).
4. **Scheduler (`.github/workflows/`)**: GitHub Actions cron workflows hitting secured backend worker endpoints (`X-Worker-Secret`) to accommodate free-tier sleep/stateless backend constraints.

## Backend Module Responsibilities

| Module | Responsibility |
| :--- | :--- |
| `auth` | Password verification (`bcryptjs`), JWT HTTP-only session cookies (`la_session`), `/me` lookup |
| `brands` | Brand positioning, tone, pillars, topics, hashtags, and `Asia/Karachi` schedule configuration |
| `research` | Permitted RSS/Atom feed parsing (`fast-xml-parser`), deduplication by `sourceUrl`, keyword/AI scoring |
| `ai` | `@google/genai` structured JSON generation, quality checks, similarity deduplication, quota circuit-breaker |
| `content` | Draft CRUD, regeneration, `aiReasoning` stripping, copy-ready formatting, manual publish marking |
| `linkedin` | Official OAuth 2.0 flow, `OAuthState` CSRF checks, AES-256-GCM token crypto, `/rest/posts` client |
| `accounts` | Connected account inspection, re-validation, and token-wiping disconnect |
| `scheduler` | Wall-clock timezone conversion (`Asia/Karachi` -> UTC), open-slot calculation, `PublishingJob` queue API |
| `publishing` | Atomic `PublishingJob` locking, stale-lock recovery, idempotency guard, backoff retries, manual fallback |
| `jobs` | Weekly 3-post/brand generation orchestration and 7-day token expiration notifications |
| `engagement` | Policy-compliant manual comment reply assistant via Gemini |
| `analytics` | Real published counts and authorized `AnalyticsSnapshot` aggregations (never fabricates metrics) |
| `notifications` | Persistent alerts for token expiry, failed jobs, and `PENDING_MANUAL` posts |
| `logs` | Structured `ActivityLog` audit persistence and redacted JSON console logging |

## Data Flow & Publishing Pipeline

```text
RSS Feeds / AI Ideation ──► ContentIdea ──► Gemini Content Engine ──► Content (DRAFT)
                                                                             │
                                                        Schedule (Asia/Karachi -> UTC)
                                                                             ▼
GitHub Actions (20m) ──► /api/jobs/run-publishing ──► Lock PublishingJob (PENDING -> LOCKED)
                                                             │
                    ┌────────────────────────────────────────┴────────────────────────────────────┐
                    ▼                                                                             ▼
      Personal / Authorized Org                                                    Unauthorized Org (Hawkative)
      POST /rest/posts (Linkedin-Version)                                          Transition to PENDING_MANUAL
                    │                                                                             │
        ┌───────────┴──────────┐                                                                  ▼
        ▼                      ▼                                                    Operator Copies & Marks Published
  PUBLISHED              Retry / Fail                                                             │
  (externalPostId)       (Backoff or AUTH_PERMANENT stop)                                         ▼
                                                                                            PUBLISHED
```

## Database Relationships

- `User` 1:N `SocialAccount`, `Brand`, `OAuthState`, `ActivityLog`, `Notification`
- `Brand` N:1 `SocialAccount` (`defaultAccountId`), 1:N `ContentIdea`, `Content`
- `Content` N:1 `Brand`, `SocialAccount`, `ContentIdea`; 1:N `PublishingJob`, `AnalyticsSnapshot`, `CommentEngagement`
- `PublishingJob` enforces unique `idempotencyKey` and indexed `[status, scheduledAt, nextRetryAt]` / `[lockedAt]` for fast worker polling and stale-lock recovery.
