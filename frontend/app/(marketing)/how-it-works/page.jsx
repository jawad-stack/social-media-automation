import Image from 'next/image';
import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { site } from '@/lib/site';

export const metadata = {
  title: 'How it works',
  description:
    'Connect your LinkedIn profile via OAuth, configure brand guidelines, review AI drafts in Content Studio, and publish on schedule.',
  alternates: { canonical: '/how-it-works' },
  openGraph: {
    url: '/how-it-works',
    title: `How it works | ${site.name}`,
    description:
      'Connect your LinkedIn profile via OAuth, configure brand guidelines, review AI drafts in Content Studio, and publish on schedule.',
  },
};

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'How it works', path: '/how-it-works' },
        ]}
      />

      <header className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          How {site.name} automates LinkedIn while keeping you in control
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Connect your profile with official OAuth 2.0, set brand topics and cadence, review AI drafts
          inside Content Studio, and let the database queue publish on your schedule.
        </p>
      </header>

      <div className="mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <Image
          src="/images/dashboard-overview.png"
          alt={`${site.name} overview dashboard displaying connected accounts, cadence status, and scheduled jobs`}
          width={1200}
          height={720}
          className="h-auto w-full"
        />
      </div>

      <div className="mt-12 space-y-8">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 1: Connect LinkedIn via official OAuth 2.0
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Sign in to your private workspace and authorize LinkedIn using the standard OAuth 2.0
            consent screen. Only granted developer scopes are stored, encrypted with an application
            encryption key on the server, and validated before every publishing job.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 2: Configure separate brand voices and posting days
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Assign distinct content pillars, tone rules, hashtags, and weekly slots — for example,
            Monday, Wednesday, and Friday for your personal profile, and Tuesday, Thursday, and
            Saturday for your company page in your preferred timezone.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 3: Review AI drafts and visual cards in Content Studio
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Generate batches from public RSS topic ideas or a fresh brief, refine the opening hook,
            attach a graphic card or multi-slide PDF carousel, and confirm the publish timestamp.
            Duplicate-content checks compare drafts against your history so you never repeat yourself.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 4: Automated worker delivery (or manual company staging)
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Scheduled workers check due PostgreSQL jobs, lock each row safely, verify scopes and
            tokens, and publish via LinkedIn&apos;s Posts API with idempotency keys. Company pages without
            approved API scopes stay organized in your copy-ready manual queue.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            What you control vs. what runs automatically
          </h2>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">You always control</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                <li>Brand positioning, voice boundaries, and allowed topics</li>
                <li>Final copy approval, hook edits, and visual attachments</li>
                <li>Schedule overrides, pauses, and account disconnection</li>
              </ul>
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Automated for you</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                <li>Topic discovery from permitted tech feeds</li>
                <li>Structured weekly batch drafting and format suggestions</li>
                <li>Retry-safe official API publishing and failure notifications</li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/features" className="text-[#0a66c2] hover:underline">
          Review full feature set →
        </Link>
        <Link href="/linkedin-safety" className="text-[#0a66c2] hover:underline">
          Read LinkedIn safety details →
        </Link>
        <Link href="/pricing" className="text-[#0a66c2] hover:underline">
          Check pricing plans →
        </Link>
      </div>
    </div>
  );
}
