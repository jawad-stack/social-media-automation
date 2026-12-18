import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { COMPARE_ITEMS, getCompareBySlug } from '@/lib/compareData';
import { pageMeta } from '@/lib/meta';
import { faqSchema } from '@/lib/schema';
import { fitTitle } from '@/lib/seo-title';
import { site } from '@/lib/site';

export const revalidate = 3600;

export async function generateStaticParams() {
  return COMPARE_ITEMS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const item = getCompareBySlug(slug);
  if (!item) return {};

  return pageMeta({
    path: `/compare/${slug}`,
    title: fitTitle(item.title),
    description: item.description,
    useRouteOgImage: true,
    modifiedTime: item.updatedAt,
  });
}

export default async function ComparisonPage({ params }) {
  const { slug } = await params;
  const comparison = getCompareBySlug(slug);
  if (!comparison) {
    notFound();
  }

  const others = COMPARE_ITEMS.filter((item) => item.slug !== slug);
  const faqs = Array.isArray(comparison.faq) ? comparison.faq : [];

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      {faqs.length > 0 && <JsonLd data={faqSchema(faqs)} />}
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
          {comparison.h1 || comparison.title}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">{comparison.summary}</p>
        <p className="mt-3 text-sm text-slate-500">
          Checked on <time dateTime={comparison.checked_at}>{comparison.checked_at}</time> against
          official public documentation.
        </p>
      </header>

      <section className="mt-8">
        <h2 className="text-2xl font-bold text-slate-900">
          How do {site.name} and {comparison.competitor} compare feature by feature?
        </h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-900">
                <th className="px-4 py-3 font-semibold">Criterion</th>
                <th className="px-4 py-3 font-semibold text-[#0a66c2]">{site.name}</th>
                <th className="px-4 py-3 font-semibold">{comparison.competitor}</th>
                <th className="px-4 py-3 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {comparison.rows.map((row) => (
                <tr key={row.dimension}>
                  <td className="px-4 py-3.5 font-medium text-slate-900">{row.dimension}</td>
                  <td className="px-4 py-3.5">{row.postcadence}</td>
                  <td className="px-4 py-3.5">{row.competitorValue}</td>
                  <td className="px-4 py-3.5">
                    <a
                      href={row.sourceUrl}
                      target="_blank"
                      rel="nofollow noreferrer"
                      className="inline-flex min-h-11 items-center font-medium text-[#0a66c2] underline"
                    >
                      {row.sourceLabel}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Checked on <time dateTime={comparison.checked_at}>{comparison.checked_at}</time>. Primary
          sources:{' '}
          {comparison.sources.map((src, idx) => (
            <span key={src.url}>
              {idx > 0 && ' · '}
              <a
                href={src.url}
                target="_blank"
                rel="nofollow noreferrer"
                className="text-[#0a66c2] underline"
              >
                {src.label}
              </a>
            </span>
          ))}
        </p>
      </section>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-blue-200 bg-blue-50/40 p-6">
          <h2 className="text-xl font-bold text-slate-900">Choose {site.name} if…</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
            {comparison.choosePostCadence.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-6">
          <h2 className="text-xl font-bold text-slate-900">
            Choose {comparison.competitor} if…
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
            {comparison.chooseCompetitor.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </section>
      </div>

      {comparison.deepDiveParagraphs?.length > 0 && (
        <section className="mt-10 rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">{comparison.deepDiveHeading}</h2>
          <div className="mt-3 space-y-4 text-base leading-relaxed text-slate-700">
            {comparison.deepDiveParagraphs.map((para) => (
              <p key={para.slice(0, 32)}>{para}</p>
            ))}
          </div>
        </section>
      )}

      <section className="mt-10 rounded-xl border border-slate-200 bg-white p-7">
        <h2 className="text-2xl font-bold text-slate-900">
          How to migrate your content calendar cleanly
        </h2>
        <p className="mt-3 text-base leading-relaxed text-slate-700">{comparison.migrationNotes}</p>
        <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold">
          <Link
            href="/how-it-works"
            className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline"
          >
            Review onboarding steps →
          </Link>
          <Link
            href="/linkedin-safety"
            className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline"
          >
            Official OAuth safety architecture →
          </Link>
          <Link
            href="/tools/linkedin-post-formatter"
            className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline"
          >
            Try the free LinkedIn post formatter →
          </Link>
        </div>
      </section>

      {faqs.length > 0 && (
        <section className="mt-10">
          <h2 className="text-2xl font-bold text-slate-900">Comparison FAQ</h2>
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

      {others.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-8">
          <h2 className="text-lg font-bold text-slate-900">Other comparisons</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {others.map((other) => (
              <Link
                key={other.slug}
                href={`/compare/${other.slug}`}
                className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:border-[#0a66c2]"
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
