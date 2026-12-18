import { COMPARE_ITEMS } from './compareData';
import { DEFAULT_AUTHOR, SEED_BLOG_POSTS } from './seoSeedData';
import { site } from './site';

const SEO_TITLE_BY_SLUG = Object.fromEntries(
  SEED_BLOG_POSTS.map((p) => [p.slug, p.seoTitle || p.title])
);

function mapSeedPost(post) {
  return {
    slug: post.slug,
    seoTitle: post.seoTitle || post.title,
    title: post.title,
    description: post.description,
    bodyMd: post.bodyMd,
    faq: post.faq || [],
    primaryKeyword: post.primaryKeyword,
    publishedAt: post.publishedAt.toISOString(),
    updatedAt: (post.updatedAt || post.publishedAt).toISOString(),
    authorName: DEFAULT_AUTHOR.name,
    authorSlug: DEFAULT_AUTHOR.slug,
    authorBio: DEFAULT_AUTHOR.bio,
    linkedinUrl: DEFAULT_AUTHOR.linkedinUrl,
    reviewedBy: post.reviewedBy,
  };
}

export async function fetchPublicPosts() {
  try {
    const res = await fetch(`${site.apiUrl}/api/public/posts`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const payload = await res.json();
      const items = payload?.data?.items;
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item) => ({
          ...item,
          seoTitle: item.seoTitle || SEO_TITLE_BY_SLUG[item.slug] || item.title,
        }));
      }
    }
  } catch {
    // Fallback cleanly to built-in editorial seed catalog during cold build
  }
  return SEED_BLOG_POSTS.map(mapSeedPost);
}

export async function fetchPublicPostBySlug(slug) {
  try {
    const res = await fetch(`${site.apiUrl}/api/public/posts/${encodeURIComponent(slug)}`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.data?.item) {
        const item = payload.data.item;
        return {
          ...item,
          seoTitle: item.seoTitle || SEO_TITLE_BY_SLUG[item.slug] || item.title,
        };
      }
    }
  } catch {
    // Fallback cleanly
  }
  const found = SEED_BLOG_POSTS.find((p) => p.slug === slug);
  return found ? mapSeedPost(found) : null;
}

export async function fetchPublicComparisons() {
  return COMPARE_ITEMS;
}

export async function fetchPublicComparisonBySlug(slug) {
  return COMPARE_ITEMS.find((c) => c.slug === slug) || null;
}
