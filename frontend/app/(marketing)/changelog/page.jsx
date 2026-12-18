import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { pageMeta } from '@/lib/meta';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/changelog',
  title: 'Changelog & Product Updates',
  description: `Real engineering releases and improvements shipped in ${site.name} by ${site.company.legalName}.`,
});

const RELEASES = [
  {
    date: '2026-12-18',
    version: 'v1.4 — Public Platform, Free LinkedIn Tools & Cookie Controls',
    notes: [
      'Launched public server-rendered marketing site, 12 practical LinkedIn guides, and 3 sourced product comparisons.',
      'Released two free browser-accessible tools: the AI LinkedIn Hook Generator and the client-side LinkedIn Post Formatter & Preview.',
      'Added cookie consent controls, Security & Data documentation (/security), and edge-level auth gate redirects on /app.',
    ],
  },
  {
    date: '2026-12-17',
    version: 'v1.3 — Dual-Channel Meta Support & Editorial Visual Cards',
    notes: [
      'Added Meta Graph API OAuth and carousel/image publishing workflows alongside LinkedIn destinations.',
      'Upgraded PNG graphic cards and multi-slide PDF carousel renderers to a high-contrast dark editorial layout with optional visual reference matching.',
      'Added per-day scheduling guardrails so the studio warns before putting two posts on the same profile on the same calendar day.',
    ],
  },
  {
    date: '2026-12-16',
    version: 'v1.2 — Official LinkedIn Posts API & Idempotent Worker Queue',
    notes: [
      'Integrated official LinkedIn OAuth 2.0 authorization, CSRF state validation, and REST Posts API publishing with w_member_social scope validation.',
      'Added PostgreSQL row locking, unique idempotency keys, retry backoff, and copy-ready manual staging for organization pages.',
    ],
  },
];

export default function ChangelogPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Changelog', path: '/changelog' },
        ]}
      />

      <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
        Product Changelog
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-600">
        Dated platform releases shipped for {site.name} by {site.company.legalName}. Every entry
        below reflects implemented production capabilities.
      </p>

      <div className="mt-10 space-y-6">
        {RELEASES.map((release) => (
          <section key={release.version} className="rounded-xl border border-slate-200 bg-white p-7">
            <time dateTime={release.date} className="text-xs font-semibold uppercase tracking-wider text-[#0a66c2]">
              {release.date}
            </time>
            <h2 className="mt-1 text-xl font-bold text-slate-900">{release.version}</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
              {release.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/features" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
          Explore current features →
        </Link>
        <Link href="/status" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
          Check service status →
        </Link>
      </div>
    </div>
  );
}
