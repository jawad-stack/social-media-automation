import Link from 'next/link';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { fetchPublicPostBySlug, fetchPublicPosts } from '@/lib/publicContent';
import { pageMeta } from '@/lib/meta';
import { articleSchema, faqSchema, personSchema } from '@/lib/schema';
import { fitTitle } from '@/lib/seo-title';
import { founder, site } from '@/lib/site';

export const revalidate = 3600;

export async function generateStaticParams() {
  const posts = await fetchPublicPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = await fetchPublicPostBySlug(slug);
  if (!post) return {};

  return pageMeta({
    path: `/blog/${slug}`,
    title: fitTitle(post.seoTitle || post.title),
    description: post.description,
    image: `/blog/${slug}/opengraph-image`,
    type: 'article',
    publishedTime: post.publishedAt || post.published_at,
    modifiedTime: post.updatedAt || post.updated_at,
  });
}

export default async function BlogPostPage({ params }) {
  const { slug } = await params;
  const [post, allPosts] = await Promise.all([
    fetchPublicPostBySlug(slug),
    fetchPublicPosts(),
  ]);

  if (!post) {
    notFound();
  }

  const publishedDate = post.publishedAt || post.published_at || post.updatedAt || site.lastUpdated;
  const updatedDate = post.updatedAt || post.updated_at || publishedDate;
  const authorName = post.authorName || post.author_name || founder.name;
  const authorUrl = post.linkedinUrl || post.linkedin_url || '/about';
  const related = allPosts.filter((item) => item.slug !== slug).slice(0, 3);
  const faqs = Array.isArray(post.faq) ? post.faq : [];

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <JsonLd
        data={[
          personSchema,
          articleSchema({
            title: post.title,
            description: post.description,
            slug,
            published: new Date(publishedDate).toISOString(),
            updated: new Date(updatedDate).toISOString(),
          }),
          ...(faqs.length > 0 ? [faqSchema(faqs)] : []),
        ]}
      />

      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
          { name: post.title, path: `/blog/${slug}` },
        ]}
      />

      <header className="border-b border-slate-200 pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {post.title}
        </h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
          <span>
            By{' '}
            {authorUrl.startsWith('http') ? (
              <a
                href={authorUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] hover:underline"
              >
                {authorName}
              </a>
            ) : (
              <Link
                href={authorUrl}
                className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] hover:underline"
              >
                {authorName}
              </Link>
            )}
          </span>
          <span aria-hidden="true">·</span>
          <span>Reviewed by {post.reviewedBy || authorName}</span>
          <span aria-hidden="true">·</span>
          <span>
            Updated{' '}
            <time dateTime={new Date(updatedDate).toISOString()}>
              {new Date(updatedDate).toLocaleDateString('en-GB', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </time>
          </span>
        </p>
      </header>

      <div className="mt-8 space-y-5 text-base leading-relaxed text-slate-700 [&_a]:font-medium [&_a]:text-[#0a66c2] [&_a]:underline [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-slate-900 [&_li]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:leading-relaxed [&_strong]:font-semibold [&_strong]:text-slate-900 [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-xl [&_table]:border [&_table]:border-slate-200 [&_table]:text-left [&_table]:text-sm [&_td]:border-t [&_td]:border-slate-200 [&_td]:px-4 [&_td]:py-3 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-3 [&_th]:font-semibold [&_th]:text-slate-900 [&_ul]:list-disc [&_ul]:pl-6">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {post.bodyMd || post.body_md || ''}
        </ReactMarkdown>
      </div>

      {faqs.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-8">
          <h2 className="text-2xl font-bold text-slate-900">Frequently asked questions</h2>
          <div className="mt-4 space-y-4">
            {faqs.map((item) => (
              <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-base font-semibold text-slate-900">{item.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <aside className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">About the author</p>
        <p className="mt-1 text-base font-bold text-slate-900">{authorName}</p>
        <p className="mt-1 text-sm text-slate-600">
          {post.authorBio || post.author_bio || founder.bio}
        </p>
        <Link
          href="/about"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[#0a66c2] hover:underline"
        >
          Read full bio &amp; editorial standards →
        </Link>
      </aside>

      {related.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-8">
          <h2 className="text-xl font-bold text-slate-900">Related LinkedIn guides</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {related.map((item) => (
              <Link
                key={item.slug}
                href={`/blog/${item.slug}`}
                className="rounded-xl border border-slate-200 bg-white p-4 hover:border-[#0a66c2]"
              >
                <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                <span className="mt-1 inline-flex min-h-11 items-center text-xs font-medium text-[#0a66c2]">
                  Read article →
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#0a66c2] p-7 text-white">
        <div>
          <h2 className="text-xl font-bold">Put this guide into your weekly rhythm</h2>
          <p className="mt-1 text-sm text-blue-100">
            Test hooks or preview feed truncation free, or organize weekly drafts inside {site.name}.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/tools/linkedin-hook-generator"
            className="inline-flex min-h-11 items-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#0a66c2] hover:bg-blue-50"
          >
            Hook generator
          </Link>
          <Link
            href="/tools/linkedin-post-formatter"
            className="inline-flex min-h-11 items-center rounded-lg border border-white/40 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
          >
            Post formatter
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-lg border border-white/40 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
          >
            Start free
          </Link>
        </div>
      </div>
    </article>
  );
}
