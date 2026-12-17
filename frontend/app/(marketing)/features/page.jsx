import Image from 'next/image';
import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { site } from '@/lib/site';

export const metadata = {
  title: 'Features',
  description:
    'AI post drafts in your voice, visual calendar, official scheduling queue, graphic cards, PDF carousels, and honest analytics.',
  alternates: { canonical: '/features' },
  openGraph: {
    url: '/features',
    title: `Features | ${site.name}`,
    description:
      'AI post drafts in your voice, visual calendar, official scheduling queue, graphic cards, PDF carousels, and honest analytics.',
  },
};

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Features', path: '/features' },
        ]}
      />

      <header className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Features built for authentic, official LinkedIn publishing
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          {site.name} combines structured AI writing, RSS topic discovery, multi-brand tone guardrails,
          and a retry-safe queue in one focused workspace built by {site.company.legalName}.
        </p>
      </header>

      <div className="mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <Image
          src="/images/content-studio.png"
          alt={`${site.name} Content Studio interface showing brand selector, AI drafting controls, and human approval workflow`}
          width={1200}
          height={720}
          className="h-auto w-full"
        />
      </div>

      <div className="mt-12 space-y-10">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Voice-separated AI drafting for personal &amp; company brands
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Each LinkedIn destination runs with its own positioning, tone of voice, content pillars,
            and language preferences so personal engineering posts never bleed into corporate company
            updates. Every generated draft runs through Zod validation and similarity checks against
            previous posts to eliminate repeated hooks.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            <strong>Best for:</strong> Founders balancing personal technical writing alongside a company page.{' '}
            <Link href="/blog/write-linkedin-posts-with-ai-without-sounding-like-ai" className="font-medium text-[#0a66c2] hover:underline">
              Read how we keep AI drafts natural →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Topic research from permitted public RSS &amp; tech blogs
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Topic ideas are pulled strictly from public RSS feeds, official product announcements,
            and industry publications without ever scraping LinkedIn. Stored ideas preserve source
            URLs and publication dates so your commentary cites verifiable facts.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            <strong>Best for:</strong> Engineering leaders who want timely technical posts in 30 minutes a week.{' '}
            <Link href="/blog/linkedin-for-founders-in-30-minutes" className="font-medium text-[#0a66c2] hover:underline">
              See the 30-minute founder workflow →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Content calendar with daily collision guardrails
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            View weekly and monthly publishing slots across every status — Draft, Scheduled,
            Publishing, Published, Failed, and Pending Manual. Scheduling checks warn you before
            putting two posts on the same profile on the same calendar day.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            <Link href="/blog/linkedin-content-calendar-guide" className="font-medium text-[#0a66c2] hover:underline">
              Explore the LinkedIn content calendar guide →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Branded PNG graphic cards &amp; PDF carousels
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Turn multi-step frameworks or crisp insights into consistent graphic cards and
            downloadable multi-slide PDF carousels right inside Content Studio. Optional style
            reference matching lets you keep typography and contrast aligned across formats.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            <Link href="/blog/linkedin-post-formats-compared" className="font-medium text-[#0a66c2] hover:underline">
              Compare text posts, graphic cards, and carousels →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Idempotent worker queue &amp; manual company fallback
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            PostgreSQL row locking, unique idempotency keys, and external worker execution ensure
            scheduled posts survive container restarts without duplicate publishing. When organization
            API scopes are pending approval, company posts hold cleanly for copy-ready manual posting.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            <Link href="/linkedin-safety" className="font-medium text-[#0a66c2] hover:underline">
              Inspect our official API safety model →
            </Link>
          </p>
        </section>
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4 rounded-2xl bg-slate-900 p-8 text-white">
        <div className="flex-1">
          <h2 className="text-xl font-bold">Ready to test your opening hooks or workspace?</h2>
          <p className="mt-1 text-sm text-slate-300">
            Try the hook generator free without logging in, or review how setup works end to end.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/tools/linkedin-hook-generator"
            className="inline-flex min-h-11 items-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
          >
            Free hook generator
          </Link>
          <Link
            href="/how-it-works"
            className="inline-flex min-h-11 items-center rounded-lg bg-[#0a66c2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004182]"
          >
            See how it works
          </Link>
        </div>
      </div>
    </div>
  );
}
