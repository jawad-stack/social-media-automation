const defaultUrl = 'https://linkedin-autopilot-smoky.vercel.app';
const rawUrl = (process.env.NEXT_PUBLIC_SITE_URL || defaultUrl).replace(/\/$/, '');
const isVercelPreview = process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production';

export const site = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || 'PostCadence',
  tagline: 'AI autopilot for LinkedIn',
  url: rawUrl,
  apiUrl: (process.env.API_URL || process.env.BACKEND_INTERNAL_URL || 'http://localhost:5000').replace(
    /\/$/,
    ''
  ),
  company: {
    legalName: 'Hawkative Solutions',
    url: `${rawUrl}/about`,
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'contact@hawkativesolutions.com',
    founded: '2026',
    country: 'PK',
    founder: {
      name: 'Muhammad Jawad Iqbal',
      role: 'Founder & Senior Full-Stack Engineer',
      linkedinUrl: 'https://www.linkedin.com/in/muhammad-jawad-iqbal/',
    },
  },
  description:
    'Plan, write, and schedule LinkedIn posts with AI. Draft authentic content in your voice, keep personal and company pages organized, and track performance.',
  sameAs: [
    // TODO: Add verified public URLs for LinkedIn company page, X, Crunchbase, Product Hunt as created.
  ],
  indexable: process.env.NEXT_PUBLIC_INDEXABLE !== 'false' && !isVercelPreview,
  lastUpdated: '2026-12-17',
};
