import { COMPARE_ITEMS } from '@/lib/compareData';
import { fetchPublicPosts } from '@/lib/publicContent';
import { site } from '@/lib/site';

export const revalidate = 3600;

const STATIC_ROUTE_DATES = [
  { route: '', lastModified: '2026-12-18', changeFrequency: 'weekly', priority: 1.0 },
  { route: '/features', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.85 },
  { route: '/how-it-works', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.85 },
  { route: '/pricing', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.85 },
  { route: '/faq', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.75 },
  { route: '/about', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.75 },
  { route: '/contact', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.65 },
  { route: '/linkedin-safety', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.8 },
  { route: '/security', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.75 },
  { route: '/changelog', lastModified: '2026-12-18', changeFrequency: 'weekly', priority: 0.7 },
  { route: '/status', lastModified: '2026-12-18', changeFrequency: 'weekly', priority: 0.6 },
  { route: '/privacy', lastModified: '2026-12-18', changeFrequency: 'yearly', priority: 0.5 },
  { route: '/terms', lastModified: '2026-12-18', changeFrequency: 'yearly', priority: 0.5 },
  { route: '/blog', lastModified: '2026-12-18', changeFrequency: 'weekly', priority: 0.85 },
  { route: '/tools/linkedin-hook-generator', lastModified: '2026-12-17', changeFrequency: 'monthly', priority: 0.8 },
  { route: '/tools/linkedin-post-formatter', lastModified: '2026-12-18', changeFrequency: 'monthly', priority: 0.8 },
];

export default async function sitemap() {
  const staticEntries = STATIC_ROUTE_DATES.map((item) => ({
    url: `${site.url}${item.route}`,
    lastModified: new Date(`${item.lastModified}T09:00:00Z`),
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));

  const posts = await fetchPublicPosts();

  const postEntries = posts.map((post) => ({
    url: `${site.url}/blog/${post.slug}`,
    lastModified: new Date(post.updatedAt || post.updated_at || post.publishedAt || '2026-12-17T09:00:00Z'),
    changeFrequency: 'monthly',
    priority: 0.75,
  }));

  const comparisonEntries = COMPARE_ITEMS.map((comp) => ({
    url: `${site.url}/compare/${comp.slug}`,
    lastModified: new Date(comp.updatedAt || `${comp.checked_at}T09:00:00Z`),
    changeFrequency: 'monthly',
    priority: 0.75,
  }));

  return [...staticEntries, ...postEntries, ...comparisonEntries];
}
