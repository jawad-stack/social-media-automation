import Image from 'next/image';
import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { pageMeta } from '@/lib/meta';
import { fitTitle } from '@/lib/seo-title';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/how-it-works',
  title: fitTitle(`How ${site.name} Schedules LinkedIn Posts`),
  description:
    'Connect your LinkedIn profile via OAuth, configure brand guidelines, approve AI drafts in Content Studio, and publish on schedule in ~30 min/week.',
});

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
          How {site.name} schedules LinkedIn posts while keeping you in control
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Connect your profile with official OAuth 2.0, set separate brand topics and cadence,
          approve AI-assisted drafts inside Content Studio in roughly 30 minutes a week, and let
          the PostgreSQL queue publish on schedule.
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

      <div className="mt-12 space-y-8 text-base leading-relaxed text-slate-700">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 1: Connect LinkedIn safely via official OAuth 2.0
          </h2>
          <p className="mt-3">
            Sign in to your private workspace and authorize LinkedIn using the standard OAuth 2.0
            consent screen with CSRF state verification. Only the permissions approved for your
            application (such as <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">w_member_social</code>)
            are stored, encrypted at rest with AES-256-GCM on the Express server, and verified prior
            to every publish job.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 2: Configure separate brand voices and non-overlapping weekly days
          </h2>
          <p className="mt-3">
            Define independent positioning, content pillars, hashtags, language rules, and target
            publishing windows in Brand Settings. By default, personal posts schedule on Monday,
            Wednesday, and Friday, while company page updates schedule on Tuesday, Thursday, and
            Saturday in your preferred timezone.
          </p>
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
            <Image
              src="/images/calendar-workflow.png"
              alt={`${site.name} split weekly content calendar separating personal and company slots`}
              width={1200}
              height={720}
              className="h-auto w-full"
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 3: Review AI drafts, opening hooks, and visual cards (~30 min/week)
          </h2>
          <p className="mt-3">
            Pick ideas from the RSS research queue or enter your own engineering lesson inside
            Content Studio. Gemini drafts a structured title, hook, body, and hashtags tailored to
            that brand&apos;s guardrails; duplicate-similarity validation checks recent posts so hooks do
            not repeat. You edit freely, optionally attach a rendered PNG graphic card or multi-page
            PDF carousel, and approve the slot.
          </p>
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
            <Image
              src="/images/content-studio.png"
              alt={`${site.name} Content Studio review panel for human editing and visual attachment`}
              width={1200}
              height={720}
              className="h-auto w-full"
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Step 4: Automated worker delivery or manual company staging
          </h2>
          <p className="mt-3">
            External scheduled workers wake the backend queue endpoint, claim due jobs safely with
            database row locks and idempotency keys, and publish confirmed posts through
            LinkedIn&apos;s Posts API. If company-page organization scopes are unapproved on your app,
            company items stay queued in copy-ready manual mode with one-click Mark as Published
            tracking.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            What stays human-controlled vs. what runs automatically?
          </h2>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">What you always control</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                <li>Brand positioning, voice boundaries, and banned clichés</li>
                <li>Final copy approval, factual checks, hook edits, and media cards</li>
                <li>Weekly schedule adjustments, pauses, and account disconnection</li>
              </ul>
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">What runs automatically</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                <li>Topic discovery from permitted public RSS &amp; tech feeds</li>
                <li>Structured batch drafting and format rotation (text, image, carousel)</li>
                <li>Idempotent API delivery, retry backoff, and activity logging</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How do scheduled posts survive free-tier server restarts?
          </h2>
          <p className="mt-3">
            Many creators start on affordable or free-tier hosting where Node processes sleep
            between requests. Instead of relying on fragile in-memory timers that wipe on every
            restart, {site.name} persists every due publishing slot inside PostgreSQL alongside
            builds due slots inside PostgreSQL alongside a unique idempotency key and lock
            timestamp. An external GitHub Actions cron workflow triggers the protected worker
            endpoint on schedule, claims unlocked due posts, executes official API publishing only
            when permissions verify cleanly, and stops permanently on expired credentials so nothing
            ever double-posts.
          </p>
          <p className="mt-3">
            Once a post publishes, its confirmed LinkedIn post URN and external timestamp are saved
            directly to PostgreSQL alongside structured audit logs. If a token nears expiration or
            a LinkedIn scope is absent — such as unapproved company organization scopes — the system
            surfaces a clear dashboard notification and preserves that post inside your copy-ready
            manual queue with attached PNG or PDF downloads so you can publish natively in under a
            minute and record completion cleanly.
          </p>
          <p className="mt-3">
            Typical weekly maintenance takes around 30 minutes: five minutes triaging three RSS or
            sprint topics, ten minutes editing structured drafts and hooks, ten minutes inspecting
            rendered media cards and mobile truncation, and five minutes confirming non-overlapping
            slots across Monday through Saturday. No open browser tabs or desktop reminders are
            needed once posts enter the database queue; every run writes clear timestamps and errors
            to Activity Logs for fast operator review. Ready to try it right now? Test ideas inside our{' '}
            <Link
              href="/tools/linkedin-hook-generator"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              free LinkedIn Hook Generator
            </Link>{' '}
            or check preview truncation in the{' '}
            <Link
              href="/tools/linkedin-post-formatter"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              LinkedIn Post Formatter
            </Link>
            .
          </p>
        </section>
      </div>

      <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/features" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
          Review full feature set →
        </Link>
        <Link href="/linkedin-safety" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
          Read LinkedIn safety details →
        </Link>
        <Link href="/pricing" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
          Compare pricing plans →
        </Link>
      </div>
    </div>
  );
}
