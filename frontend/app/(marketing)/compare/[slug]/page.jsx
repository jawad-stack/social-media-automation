import Link from 'next/link';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { fetchPublicComparisonBySlug, fetchPublicComparisons } from '@/lib/publicContent';
import { site } from '@/lib/site';

export const revalidate = 3600;

export async function generateStaticParams() {
  const comparisons = await fetchPublicComparisons();
  return comparisons.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const item = await fetchPublicComparisonBySlug(slug);
  if (!item) return {};

  return {
    title: item.title,
    description: item.description,
    alternates: { canonical: `/compare/${slug}` },
    openGraph: {
      url: `/compare/${slug}`,
      title: item.title,
      description: item.description,
    },
  };
}

export default async function ComparisonPage({ params }) {
  const { slug } = await params;
  const [comparison, allComparisons] = await Promise.all([
    fetchPublicComparisonBySlug(slug),
    fetchPublicComparisons(),
  ]);

  if (!comparison) {
    notFound();
  }

  const others = allComparisons.filter((c) => c.slug !== slug);

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Blog & Guides', path: '/blog' },
          { name: `${site.name} vs ${comparison.competitor}`, path: `/compare/${slug}` },
        ]}
      />

      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#0a66c2]">
          Product comparison
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {comparison.title}
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Last updated:{' '}
          {new Date(comparison.updatedAt || comparison.updated_at || site.lastUpdated).toLocaleDateString('en-GB')}
        </p>
      </header>

      <div className="mt-8 space-y-5 text-base leading-relaxed text-slate-700 [&_a]:font-medium [&_a]:text-[#0a66c2] [&_a:hover]:underline [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_li]:my-1.5 [&_p]:leading-relaxed [&_strong]:font-semibold [&_strong]:text-slate-900 [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-xl [&_table]:border [&_table]:border-slate-200 [&_table]:text-left [&_table]:text-sm [&_td]:border-t [&_td]:border-slate-200 [&_td]:px-4 [&_td]:py-3 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-3 [&_th]:font-semibold [&_th]:text-slate-900 [&_ul]:list-disc [&_ul]:pl-6">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {comparison.bodyMd || comparison.body_md || ''}
        </ReactMarkdown>
      </div>

      {others.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-8">
          <h2 className="text-lg font-bold text-slate-900">Other comparisons</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {others.map((other) => (
              <Link
                key={other.slug}
                href={`/compare/${other.slug}`}
                className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:border-[#0a66c2]"
              >
                {site.name} vs {other.competitor} →
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
