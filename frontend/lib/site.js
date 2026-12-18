const fallbackUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : 'http://localhost:3000';
const rawUrl = (process.env.NEXT_PUBLIC_SITE_URL || fallbackUrl).replace(/\/$/, '');
const isVercelPreview = Boolean(process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production');

export const founder = {
  name: 'Muhammad Jawad Iqbal',
  role: 'Founder & Senior Full-Stack Engineer',
  bio:
    process.env.NEXT_PUBLIC_FOUNDER_BIO ||
    'Senior Full-Stack Software Engineer building Next.js, Node.js, PostgreSQL, and Gemini-powered automation systems at Hawkative Solutions. Built PostCadence to run reliable, official-API LinkedIn publishing workflows without spam.',
  // TODO (OWNER): Replace with your square portrait headshot (>= 400x400px) at frontend/public/images/founder.jpg
  photo: '/images/founder-monogram.png',
  sameAs: [
    'https://www.linkedin.com/in/muhammad-jawad-iqbal/',
    // TODO (OWNER): Add your GitHub and X profile URLs when ready
  ],
};

export const site = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || 'PostCadence',
  tagline: 'AI Autopilot for LinkedIn Posts',
  url: rawUrl,
  apiUrl: (process.env.API_URL || process.env.BACKEND_INTERNAL_URL || 'http://localhost:5000').replace(
    /\/$/,
    ''
  ),
  company: {
    legalName: 'Hawkative Solutions',
    url: `${rawUrl}/about`,
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'contact@hawkativesolutions.com',
    securityEmail: process.env.NEXT_PUBLIC_SECURITY_EMAIL || 'security@hawkativesolutions.com',
    founded: '2026',
    country: 'PK',
  },
  description:
    'Plan, write, and schedule LinkedIn posts with AI. Draft authentic content in your voice, keep personal and company pages organized, and track performance.',
  sameAs: [
    // TODO (OWNER): Add verified public URLs for LinkedIn company page, X, Crunchbase, Product Hunt, G2 as created.
  ],
  indexable: process.env.NEXT_PUBLIC_INDEXABLE !== 'false' && !isVercelPreview,
  lastUpdated: '2026-12-18',
};
