import { site } from '@/lib/site';
import { fetchPublicComparisons, fetchPublicPosts } from '@/lib/publicContent';

export const revalidate = 3600;

const STATIC_ROUTES = [
  '',
  '/features',
  '/how-it-works',
  '/pricing',
  '/faq',
  '/about',
  '/contact',
  '/linkedin-safety',
  '/privacy',
  '/terms',
  '/blog',
  '/tools/linkedin-hook-generator',
];

export default async function sitemap() {
  const now = new Date();
  const staticEntries = STATIC_ROUTES.map((route) => ({
    url: `${site.url}${route}`,
    lastModified: now,
    changeFrequency: route === '' || route === '/blog' ? 'weekly' : 'monthly',
    priority: route === '' ? 1.0 : route === '/blog' || route === '/features' ? 0.8 : 0.7,
  }));

  const [posts, comparisons] = await Promise.all([
    fetchPublicPosts(),
    fetchPublicComparisons(),
  ]);

  const postEntries = posts.map((post) => ({
    url: `${site.url}/blog/${post.slug}`,
    lastModified: new Date(post.updatedAt || post.updated_at || now),
    changeFrequency: 'monthly',
    priority: 0.75,
  }));

  const comparisonEntries = comparisons.map((comp) => ({
    url: `${site.url}/compare/${comp.slug}`,
    lastModified: new Date(comp.updatedAt || comp.updated_at || now),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  return [...staticEntries, ...postEntries, ...comparisonEntries];
}
