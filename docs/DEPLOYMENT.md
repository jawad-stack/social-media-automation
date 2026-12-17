# Deployment Guide (Neon + Render + Vercel + GitHub Actions)

## 1. Database Setup (Neon PostgreSQL Free Tier)

1. Create a Neon project (e.g., `linkedin-autopilot` in `aws-ap-southeast-1`).
2. Copy **two** connection strings:
   - **Pooled** (`-pooler` hostname) -> `DATABASE_URL`
   - **Direct / Unpooled** (no `-pooler`) -> `DATABASE_URL_UNPOOLED`
3. Apply migrations and initial seed locally (once):
   ```bash
   cd backend
   npx prisma migrate deploy
   node prisma/seed.js
   ```

**Neon Free Tier Notes:**
- Idle computes scale to zero after 5 minutes (~300–800ms cold-start on first query).
- Monthly CU-hours and 5 GB egress caps apply; exceeding limits suspends compute until next billing reset.

---

## 2. Backend Deployment (Render Free Tier)

This repository includes [`render.yaml`](../render.yaml) at the root.

1. Go to **Render Dashboard -> New -> Blueprint** and connect `jawad-stack/social-media-automation`.
2. Render configures `linkedin-autopilot-backend`:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install --include=dev && npx prisma generate && npx prisma migrate deploy`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
3. Add the required secret environment variables in Render (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `WORKER_SECRET`, `GEMINI_API_KEY`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`).
4. Verify `https://<your-render-service>.onrender.com/api/health/db` returns `200`.

**Render Free Tier Notes:**
- Services spin down after 15 minutes of inactivity (30–60s cold-start on wake-up).
- Local disk is ephemeral; all durable state lives in Neon PostgreSQL.

---

## 3. Frontend Deployment (Vercel Free Tier)

1. Go to **Vercel Dashboard -> Add New -> Project** and import `jawad-stack/social-media-automation`.
2. Set **Root Directory** to `frontend` (Next.js is auto-detected).
3. Add Environment Variables in Vercel:
   - `NEXT_PUBLIC_API_URL` = `/api`
   - `BACKEND_INTERNAL_URL` = `https://<your-render-service>.onrender.com`
4. Deploy and copy your Vercel domain (e.g., `https://linkedin-autopilot.vercel.app`).
5. Update `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS` in Render to include your Vercel domain, and update `LINKEDIN_REDIRECT_URI` in Render + LinkedIn Developer Portal.

> **Architecture Note:** [`frontend/next.config.mjs`](../frontend/next.config.mjs) rewrites `/api/:path*` to `BACKEND_INTERNAL_URL`, keeping session cookies first-party on your Vercel domain.

---

## 4. Scheduler Setup (GitHub Actions Free Tier)

Workflows in `.github/workflows/`:
- [`publishing-worker.yml`](../.github/workflows/publishing-worker.yml): runs every 20 minutes (`*/20 * * * *`) with `concurrency` protection and `--retry 3 --retry-delay 15 --max-time 90` to wake Render smoothly.
- [`weekly-generation.yml`](../.github/workflows/weekly-generation.yml): runs Sundays at `13:00 UTC` (`18:00 Asia/Karachi`).

Configure **GitHub Repo -> Settings -> Secrets and variables -> Actions**:
- `BACKEND_URL` = `https://<your-render-service>.onrender.com`
- `WORKER_SECRET` = exact `WORKER_SECRET` set on Render.

### Free-Tier Scheduler Limitations & Missed-Job Recovery
- GitHub Actions `schedule` crons can experience 5–45+ minute delays during busy UTC periods, and GitHub disables scheduled workflows after 60 days without repo commits.
- **Missed-job recovery**: The worker queries `scheduledAt <= NOW()` (never exact-minute matching), recovers stale locks older than 10 minutes automatically, and supports immediate manual triggering via **Publishing Queue -> Run Due Jobs Now** or GitHub **Run workflow** (`workflow_dispatch`).
