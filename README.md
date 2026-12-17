# LinkedIn Autopilot

AI-powered, policy-compliant LinkedIn management platform for **Personal LinkedIn** (Mon/Wed/Fri) and **Hawkative Solutions** (Tue/Thu/Sat), built with Next.js, Express.js, Neon PostgreSQL, Prisma, Google Gemini (`@google/genai`), and GitHub Actions.

## Features

- **Multi-Brand Isolation**: Separate positioning, tone of voice, topics, pillars, hashtags, and `Asia/Karachi` schedules for Personal LinkedIn and Hawkative Solutions.
- **Gemini AI Content Engine**: Structured JSON generation (`@google/genai`), editorial quality validation, emoji/engagement-bait filtering, lexical duplicate prevention, Urdu/bilingual support when requested, and quota-exhaustion circuit-breaking.
- **Permitted Topic Research**: Fetches official engineering blogs and Google News RSS feeds (`fast-xml-parser`), distinguishing verified source facts (`isFactBased: true`) from AI ideation (`AI_IDEATION`).
- **Official LinkedIn OAuth 2.0 & Publishing**: DB-backed CSRF `OAuthState`, AES-256-GCM encrypted token storage, scope/ACL verification, and configurable `Linkedin-Version` calls to `POST /rest/posts`.
- **Automated Queue & Manual Company Fallback**: Database-backed `PublishingJob` locking, idempotency protection, exponential backoff retries, and automatic `PENDING_MANUAL` copy-ready queue when organization API scopes are unapproved.
- **Modern Dashboard UI**: 10-section Next.js App Router dashboard (`Overview`, `Content Calendar`, `Content Studio`, `AI Research`, `Publishing Queue`, `Social Accounts`, `Analytics`, `Brand Settings`, `Activity Logs`, `Settings`).

## Requirements

- Node.js `>= 22.0.0` (tested on `v26.1.0`)
- Neon PostgreSQL database (pooled + direct URLs)
- Google Gemini API key
- LinkedIn Developer App (`Share on LinkedIn` + `Sign In with LinkedIn using OpenID Connect`)

## Local Development

### 1. Environment Setup

Copy [`.env.example`](.env.example) to `backend/.env` and fill in your credentials.

### 2. Backend Setup

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
node prisma/seed.js
npm run dev
```

The Express API listens on `http://localhost:5000` (`/api/health` and `/api/health/db`).

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The Next.js dashboard runs on `http://localhost:3000` and proxies `/api/*` to `BACKEND_INTERNAL_URL` (default `http://localhost:5000`).

## Available Scripts

### Backend (`backend/package.json`)
- `npm run dev` — Run Express server with `--watch`
- `npm start` — Start production Express server
- `npm run prisma:generate` — Generate Prisma Client
- `npm run prisma:migrate:dev` — Run development migrations
- `npm run prisma:migrate:deploy` — Apply migrations in production
- `npm run prisma:seed` — Seed owner account, account placeholders, and default brands
- `npm test` — Run all unit and API tests (`node --test tests/**/*.test.js`)

### Frontend (`frontend/package.json`)
- `npm run dev` — Start Next.js development server
- `npm run build` — Build production Next.js bundle
- `npm start` — Serve production build
- `npm run lint` — Run Next.js lint checks

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [LinkedIn Setup Guide](docs/LINKEDIN_SETUP.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
