# SEO & GEO Implementation Changelog

## 2026-12-18 — Road to 90+ Pass & Cookie Consent / Privacy Upgrade

### Social Sharing Cards & Title Discipline (Tasks 1 & 2)
- Added `frontend/lib/meta.js` (`pageMeta()`) and `frontend/lib/seo-title.js` (`fitTitle()`) and migrated every public marketing, blog, comparison, and tool page onto them so every route emits explicit canonicals, complete Open Graph images, and Twitter `summary_large_image` cards.
- Fixed root `opengraph-image` preservation on `/`, and added per-route dynamic OG images for `compare/[slug]`, `tools/linkedin-hook-generator`, and `tools/linkedin-post-formatter`.
- Tightened every `<title>` tag to ≤ 60 characters without repeating the brand suffix (`PostCadence – AI Autopilot for LinkedIn Posts` on `/`).

### Privacy, Cookie Consent & Trust Surfaces (User #1 + Tasks 4, 6, 12)
- Added accessible `CookieConsentBanner` and footer `CookiePreferencesTrigger` (`frontend/components/CookieConsent.jsx`), storing consent cleanly (`pc_cookie_consent`) with `44px+` tap targets.
- Expanded `/privacy` with a full Cookie & Storage Preference table and updated `/terms` with acceptable use, API dependencies, termination, and liability sections.
- Added `/security` (AES-256-GCM encryption at rest, OAuth scopes, Vercel/Render/Neon/Gemini sub-processors, vulnerability reporting), `/changelog`, and `/status`.
- Added `Person` JSON-LD (`personSchema`) and founder link inside `Organization` JSON-LD (`schema.js`), expanded `/about` (> 550 words) and `/contact` (> 250 words), and created `/tools/linkedin-post-formatter` (client-side Unicode formatter + mobile/desktop fold preview).

### Comparison Sourcing, Flagship Blog Depth & Infrastructure Speed (Tasks 5, 7, 10, 11, 14)
- Structured comparison content in `frontend/content/compare/*.json` (900+ words each) with `checked_at` dates, `rel="nofollow"` links to official competitor pages, migration notes, and FAQs, validated by automated tests.
- Expanded the 6 flagship blog posts with primary-source LinkedIn docs links, engineering walkthroughs, comparison tables, checklists, and downloadable CSV templates (`/downloads/linkedin-weekly-calendar-template.csv`, `/downloads/linkedin-hook-swipe-framework.csv`).
- Removed `Host:` from `robots.txt`, updated `sitemap.js` with explicit per-route `lastmod` dates instead of build timestamps, ensured `min-h-11` (`44px`) mobile tap targets across marketing navigation/footer/CTAs, and eliminated DB queries from `/api/auth/me` using signed JWT payload claims (`handleMe`).
- Added `scripts/seo-smoke.mjs` and `.github/workflows/seo-smoke.yml`.

---

## 2026-12-17 — Initial Technical Foundation
- Split marketing (`/`), auth (`/login`), and authenticated dashboard (`/app`) routes; set `middleware.js` 307 auth gate and `X-Robots-Tag: noindex, nofollow`.
- Configured security headers, `robots.txt`, `sitemap.js`, `llms.txt`, icons, Prisma SEO/GEO schema models, and public API routes.
