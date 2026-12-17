import { site } from './site';
import { DEFAULT_AUTHOR, SEED_BLOG_POSTS, SEED_COMPARISONS } from './seoSeedData';

function mapSeedPost(post) {
  return {
    slug: post.slug,
    title: post.title,
    description: post.description,
    bodyMd: post.bodyMd,
    faq: post.faq || [],
    primaryKeyword: post.primaryKeyword,
    publishedAt: post.publishedAt.toISOString(),
    updatedAt: post.publishedAt.toISOString(),
    authorName: DEFAULT_AUTHOR.name,
    authorSlug: DEFAULT_AUTHOR.slug,
    authorBio: DEFAULT_AUTHOR.bio,
    linkedinUrl: DEFAULT_AUTHOR.linkedinUrl,
    reviewedBy: post.reviewedBy,
  };
}

function mapSeedComparison(item) {
  return {
    slug: item.slug,
    competitor: item.competitor,
    title: item.title,
    description: item.description,
    bodyMd: item.bodyMd,
    updatedAt: item.updatedAt.toISOString(),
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
        return items;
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
        return payload.data.item;
      }
    }
  } catch {
    // Fallback cleanly
  }
  const found = SEED_BLOG_POSTS.find((p) => p.slug === slug);
  return found ? mapSeedPost(found) : null;
}

export async function fetchPublicComparisons() {
  try {
    const res = await fetch(`${site.apiUrl}/api/public/comparisons`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const payload = await res.json();
      const items = payload?.data?.items;
      if (Array.isArray(items) && items.length > 0) {
        return items;
      }
    }
  } catch {
    // Fallback cleanly
  }
  return SEED_COMPARISONS.map(mapSeedComparison);
}

export async function fetchPublicComparisonBySlug(slug) {
  try {
    const res = await fetch(`${site.apiUrl}/api/public/comparisons/${encodeURIComponent(slug)}`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.data?.item) {
        return payload.data.item;
      }
    }
  } catch {
    // Fallback cleanly
  }
  const found = SEED_COMPARISONS.find((c) => c.slug === slug);
  return found ? mapSeedComparison(found) : null;
}
