import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { site } from '@/lib/site';

export const metadata = {
  title: 'Terms of Service',
  description: `Terms governing use of ${site.name}, operated by ${site.company.legalName}, including official LinkedIn API compliance and user content responsibility.`,
  alternates: { canonical: '/terms' },
  openGraph: {
    url: '/terms',
    title: `Terms of Service | ${site.name}`,
    description: `Terms governing use of ${site.name}, operated by ${site.company.legalName}, including official LinkedIn API compliance and user content responsibility.`,
  },
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Terms of Service', path: '/terms' },
        ]}
      />

      <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">Terms of Service</h1>
      <p className="mt-4 text-base leading-relaxed text-slate-600">
        These Terms govern your access to {site.name}, provided by {site.company.legalName}. By
        using the website or workspace tools, you agree to the acceptable-use rules below.{' '}
        {/* TODO: Have legal counsel review before commercial billing. */}
      </p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-slate-700">
        <section>
          <h2 className="text-xl font-bold text-slate-900">1. Platform Compliance</h2>
          <p className="mt-2">
            You agree to comply with LinkedIn&apos;s Developer Terms and User Agreement when
            connecting accounts. {site.name} operates exclusively via official OAuth scopes and
            never supports automated scraping, spam messaging, or unauthorized API circumvention.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">2. Content Responsibility</h2>
          <p className="mt-2">
            You retain full ownership and responsibility for posts reviewed, approved, and published
            from your workspace. Always review AI-assisted drafts for factual accuracy before
            scheduling.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">3. Free Tools &amp; Availability</h2>
          <p className="mt-2">
            Public utilities such as the{' '}
            <Link href="/tools/linkedin-hook-generator" className="text-[#0a66c2] hover:underline">
              LinkedIn Hook Generator
            </Link>{' '}
            are provided on a best-effort basis with rate limits to ensure fair availability for all
            visitors.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">4. Questions</h2>
          <p className="mt-2">
            Questions about these terms may be directed to{' '}
            <Link href="/contact" className="text-[#0a66c2] hover:underline">
              our contact page
            </Link>{' '}
            or <Link href="/privacy" className="text-[#0a66c2] hover:underline">Privacy Policy</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
