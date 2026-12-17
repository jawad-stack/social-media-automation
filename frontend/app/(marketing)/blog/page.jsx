import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { fetchPublicComparisons, fetchPublicPosts } from '@/lib/publicContent';
import { site } from '@/lib/site';

export const revalidate = 3600;

export const metadata = {
  title: 'LinkedIn growth blog',
  description:
    'Practical guides on LinkedIn posting cadence, hooks, AI content quality, official API safety, and content calendars.',
  alternates: { canonical: '/blog' },
  openGraph: {
    url: '/blog',
    title: `LinkedIn growth blog | ${site.name}`,
    description:
      'Practical guides on LinkedIn posting cadence, hooks, AI content quality, official API safety, and content calendars.',
  },
};

export default async function BlogIndexPage() {
  const [posts, comparisons] = await Promise.all([
    fetchPublicPosts(),
    fetchPublicComparisons(),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
        ]}
      />

      <header className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          LinkedIn growth &amp; engineering blog
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Practical guides on LinkedIn posting frequency, authentic AI drafting, content formats,
          and official API safety — written and reviewed by engineers at {site.company.legalName}.
        </p>
      </header>

      <section className="mt-10 grid gap-6 md:grid-cols-2">
        {posts.map((post) => (
          <article
            key={post.slug}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-[#0a66c2]"
          >
            <div>
              {post.primaryKeyword && (
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0a66c2]">
                  {post.primaryKeyword}
                </p>
              )}
              <h2 className="mt-2 text-xl font-bold text-slate-900">
                <Link href={`/blog/${post.slug}`} className="hover:text-[#0a66c2]">
                  {post.title}
                </Link>
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{post.description}</p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
              <span>By {post.author || site.company.founder.name}</span>
              <Link
                href={`/blog/${post.slug}`}
                className="font-semibold text-[#0a66c2] hover:underline"
              >
                Read guide →
              </Link>
            </div>
          </article>
        ))}
      </section>

      {comparisons.length > 0 && (
        <section className="mt-14 border-t border-slate-200 pt-10">
          <h2 className="text-2xl font-bold text-slate-900">Product comparisons</h2>
          <p className="mt-2 text-sm text-slate-600">
            Fair, factual breakdowns comparing {site.name} against established scheduling tools.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {comparisons.map((comp) => (
              <Link
                key={comp.slug}
                href={`/compare/${comp.slug}`}
                className="rounded-xl border border-slate-200 bg-slate-50 p-5 hover:border-[#0a66c2] hover:bg-white"
              >
                <p className="text-sm font-bold text-slate-900">{site.name} vs {comp.competitor}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{comp.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
