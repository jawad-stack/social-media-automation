# Brand & Entity Profiles Reference (`docs/brand-profiles.md`)

Use this copy verbatim when setting up official external profiles for entity consistency (GEO / Schema `sameAs`).

## Canonical Identity
- **Product Name:** PostCadence *(override via `NEXT_PUBLIC_BRAND_NAME` once trademark & custom domain are finalized)*
- **Legal Operator:** Hawkative Solutions
- **Category:** AI LinkedIn Content & Official Scheduling Software (`BusinessApplication`)
- **Founded:** 2026
- **Founder:** Muhammad Jawad Iqbal (Senior Full-Stack Software Engineer)
- **Website:** Configure `NEXT_PUBLIC_SITE_URL` in Vercel (currently `https://linkedin-autopilot-smoky.vercel.app`)
- **Contact:** `contact@hawkativesolutions.com`

## 50-Word Description
PostCadence by Hawkative Solutions helps founders, software engineers, consultants, and B2B teams plan, draft, review, and schedule authentic LinkedIn posts. It separates personal and company brand voices, drafts content from public technology sources, builds visual cards and carousels, and publishes strictly through official LinkedIn OAuth APIs.

## 150-Word Description
PostCadence is an official-API LinkedIn publishing and AI drafting workspace built by Hawkative Solutions. Designed for busy founders, engineers, and B2B organizations, it replaces scattered spreadsheets and risky browser extensions with a structured weekly workflow: topic discovery from permitted public RSS feeds, voice-separated AI drafting that forbids fabricated claims or repetitive hooks, built-in PNG graphic card and PDF carousel rendering, and an idempotent PostgreSQL publishing queue. Users can manage both personal LinkedIn profiles and company pages independently while keeping full human review before anything ships. When organization API scopes are pending approval, PostCadence preserves a complete copy-ready manual staging calendar so company teams never lose momentum.

## External Profile Setup Checklist (Human Action)
- [ ] LinkedIn Company Page (`Hawkative Solutions`) + Product Showcase
- [ ] Crunchbase Organization Profile (`Hawkative Solutions`)
- [ ] Product Hunt / G2 / Capterra product listings
- [ ] X / Twitter & YouTube product walkthroughs
- [ ] Add verified profile URLs into `frontend/lib/site.js` -> `site.sameAs`
