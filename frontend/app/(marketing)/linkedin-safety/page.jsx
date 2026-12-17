import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { site } from '@/lib/site';

export const metadata = {
  title: `How ${site.name} keeps your LinkedIn account safe`,
  description:
    'Learn how official OAuth 2.0 scopes, AES token encryption, idempotent job pacing, and human approval keep your LinkedIn account compliant.',
  alternates: { canonical: '/linkedin-safety' },
  openGraph: {
    url: '/linkedin-safety',
    title: `How ${site.name} keeps your LinkedIn account safe | ${site.name}`,
    description:
      'Learn how official OAuth 2.0 scopes, AES token encryption, idempotent job pacing, and human approval keep your LinkedIn account compliant.',
  },
};

export default function LinkedInSafetyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'LinkedIn Safety', path: '/linkedin-safety' },
        ]}
      />

      <header>
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          How {site.name} keeps your LinkedIn account safe
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          {site.name} connects strictly through LinkedIn&apos;s official OAuth 2.0 flow and Posts API —
          never through browser extensions, cookie theft, scraping, or unauthorized engagement bots.
        </p>
      </header>

      <div className="mt-10 space-y-8">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How does official LinkedIn publishing work technically?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            When you connect an account, {site.name} redirects you to LinkedIn&apos;s consent screen
            with CSRF state verification and requests only the scopes granted to the developer app
            (such as <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">w_member_social</code>).
            Before every job runs, the backend verifies token expiry, granted scopes, and account
            eligibility before sending a request to LinkedIn&apos;s REST Posts endpoint.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How are cadence pacing and retries controlled?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Default scheduling paces content at 3 posts per week per destination on non-overlapping
            days, with dashboard warnings if two posts land on the same day. Publishing jobs use
            database locks, idempotency keys, exponential backoff on transient failures, and immediate
            stop rules on authorization errors so your account never gets hammered by retry loops.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How are OAuth tokens and private credentials handled?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            OAuth access tokens are encrypted on the server before saving to PostgreSQL and are
            never sent back to browser code, localStorage, or public logs. You can disconnect an
            account anytime with one click inside Social Accounts.
          </p>
        </section>

        <section className="rounded-xl border border-rose-200 bg-rose-50/50 p-7">
          <h2 className="text-2xl font-bold text-slate-900">What we never do</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-base text-slate-700">
            <li>We never scrape LinkedIn profiles, search results, or private feed pages.</li>
            <li>We never use headless browsers, session cookies, or Chrome extensions to fake clicks.</li>
            <li>We never automate connection requests, likes, comments, or direct messages.</li>
            <li>We never bypass missing company-page API approvals — manual staging is used instead.</li>
          </ul>
        </section>
      </div>

      <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/blog/is-linkedin-automation-safe" className="text-[#0a66c2] hover:underline">
          Read the full automation safety guide →
        </Link>
        <Link href="/how-it-works" className="text-[#0a66c2] hover:underline">
          See how the queue works →
        </Link>
        <Link href="/privacy" className="text-[#0a66c2] hover:underline">
          Privacy Policy →
        </Link>
      </div>
    </div>
  );
}
