import Image from 'next/image';
import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { pageMeta } from '@/lib/meta';
import { fitTitle } from '@/lib/seo-title';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/features',
  title: fitTitle('AI LinkedIn Writer & Scheduler Features'),
  description:
    'Voice-separated AI drafting, RSS topic discovery, content calendar, PNG graphic cards, PDF carousels, and official OAuth queue scheduling.',
});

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
          {site.name} combines structured AI writing, RSS topic discovery, multi-brand tone
          guardrails, visual media rendering, and a retry-safe queue in one focused workspace built
          by {site.company.legalName}.
        </p>
      </header>

      <div className="mt-12 space-y-12">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How does voice-separated AI drafting avoid sounding generic?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Each LinkedIn destination runs with its own positioning prompt, tone of voice, content
            pillars, target audience, hashtags, and language rules so personal engineering lessons
            never bleed into corporate company updates. Every generated draft runs through Zod
            schema validation and cosine similarity checks against recent posts to block repeated
            hooks, forced CTAs, and fabricated metrics.
          </p>
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
            <Image
              src="/images/content-studio.png"
              alt={`${site.name} Content Studio interface displaying brand voice rules, pillar selection, and structured AI draft approval`}
              width={1200}
              height={720}
              className="h-auto w-full"
            />
          </div>
          <p className="mt-4 text-sm text-slate-600">
            <strong>Best for:</strong> Founders balancing personal technical writing alongside a
            company page.{' '}
            <Link
              href="/blog/write-linkedin-posts-with-ai-without-sounding-like-ai"
              className="inline-flex min-h-11 items-center font-medium text-[#0a66c2] hover:underline"
            >
              Read how we keep AI drafts natural →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Where does topic research pull fresh post ideas?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Topic discovery fetches articles and release announcements strictly from permitted public
            RSS feeds, official technology blogs, and industry publications — without ever scraping
            LinkedIn feeds or private profiles. Saved ideas retain their source URL, publication
            timestamp, and brand relevance score so your commentary stays grounded in verifiable facts.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            <strong>Best for:</strong> Engineering leaders who batch weekly content in 30 minutes.{' '}
            <Link
              href="/blog/linkedin-for-founders-in-30-minutes"
              className="inline-flex min-h-11 items-center font-medium text-[#0a66c2] hover:underline"
            >
              See the 30-minute founder workflow →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How does the content calendar prevent scheduling collisions?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Weekly and monthly calendar views display Draft, Scheduled, Publishing, Published,
            Failed, and Pending Manual states side by side in your configured timezone (such as
            Asia/Karachi). Scheduling guardrails warn you before putting two posts on the same
            profile on the same day, keeping personal (Mon/Wed/Fri) and company (Tue/Thu/Sat)
            cadences balanced automatically.
          </p>
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
            <Image
              src="/images/calendar-workflow.png"
              alt={`${site.name} weekly content calendar showing separated Monday–Saturday personal and company schedules`}
              width={1200}
              height={720}
              className="h-auto w-full"
            />
          </div>
          <p className="mt-4 text-sm text-slate-600">
            <strong>Best for:</strong> Teams maintaining steady 3+3 weekly cadence across two brands.{' '}
            <Link
              href="/blog/linkedin-content-calendar-guide"
              className="inline-flex min-h-11 items-center font-medium text-[#0a66c2] hover:underline"
            >
              Explore the LinkedIn content calendar guide →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Can you render graphic cards and PDF carousels without a design tool?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Yes. Content Studio renders server-side PNG graphic cards and multi-slide PDF carousels
            with clean dark/light editorial typography and author footers directly from your approved
            post takeaways. Weekly batch generation rotates text posts, PNG cards, and PDF carousels
            so your feed avoids visual fatigue.
          </p>
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
            <Image
              src="/images/media-cards.png"
              alt={`${site.name} visual studio generating editorial PNG graphic cards and PDF carousel slides`}
              width={1200}
              height={720}
              className="h-auto w-full"
            />
          </div>
          <p className="mt-4 text-sm text-slate-600">
            <strong>Best for:</strong> Technical educators and SaaS founders without dedicated designers.{' '}
            <Link
              href="/blog/linkedin-post-formats-compared"
              className="inline-flex min-h-11 items-center font-medium text-[#0a66c2] hover:underline"
            >
              Compare text posts, graphic cards, and carousels →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How do publishing queues and analytics stay reliable?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            PostgreSQL row locking, unique idempotency keys, exponential backoff, and external worker
            triggers ensure scheduled posts survive free-tier container sleeps without duplicate
            delivery. When organization API scopes are unapproved, company pages stay copy-ready in
            a manual queue, and analytics report only genuine verified numbers.
          </p>
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
            <Image
              src="/images/dashboard-overview.png"
              alt={`${site.name} overview dashboard tracking connected accounts, queue status, and publishing cadence`}
              width={1200}
              height={720}
              className="h-auto w-full"
            />
          </div>
          <p className="mt-4 text-sm text-slate-600">
            <Link
              href="/linkedin-safety"
              className="inline-flex min-h-11 items-center font-medium text-[#0a66c2] hover:underline"
            >
              Inspect our official API safety model →
            </Link>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How do comment drafting and workspace audit logs keep teams aligned?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Consistent publishing also brings thoughtful technical questions in the comments. Our
            Engagement Assistant generates calm, brand-aligned reply suggestions matched to the
            original post context for one-click copying — without ever firing automated browser
            comments or unsolicited direct messages. Every draft change, worker retry, token
            validation check, and manual company publish is recorded inside searchable Activity
            Logs with structured severity levels so founders can audit the entire publishing pipeline
            in seconds.
          </p>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            For teams running multiple destinations, optional Meta Graph integration extends the
            exact same PNG graphic card and slide-image pipeline cleanly to connected Facebook Pages
            and Instagram Business accounts while preserving LinkedIn safety rules independently.
          </p>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Unlike bulky multi-tenant growth suites built around cold DM sequences or viral
            post templates, every module in {site.name} focuses on calm, predictable execution:
            structured Gemini outputs validated with Zod before reaching your database, explicit
            manual staging queues when organization API scopes are pending approval, AES-256-GCM
            encrypted token storage at rest, and transparent analytics that never invent estimated
            metrics when upstream API permissions are limited. Explore our{' '}
            <Link
              href="/pricing"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              Starter &amp; Team pricing options
            </Link>
            , read{' '}
            <Link
              href="/compare/postcadence-vs-taplio"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              how {site.name} compares to Taplio
            </Link>
            , or inspect post formatting inside our{' '}
            <Link
              href="/tools/linkedin-post-formatter"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              free LinkedIn Post Formatter
            </Link>
            .
          </p>
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
            <li>Supported formats: plain text updates, high-contrast PNG graphic cards, and structured 5–7 slide PDF carousels ready for document upload.</li>
            <li>Supported languages: primary English drafting with optional Urdu or bilingual localization whenever explicitly configured per brand.</li>
            <li>Supported safety checks: CSRF OAuth state verification, same-day schedule collision warnings, duplicate similarity checks, and permanent stops on 401/403 API errors.</li>
            <li>Supported workspaces: separate voice rules, hashtags, target audiences, and publishing timezones per connected brand identity.</li>
          </ul>
        </section>
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4 rounded-2xl bg-slate-900 p-8 text-white">
        <div className="flex-1">
          <h2 className="text-xl font-bold">Ready to test your hooks or preview formatting?</h2>
          <p className="mt-1 text-sm text-slate-300">
            Try both free tools without logging in, or review our full workflow.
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
            href="/tools/linkedin-post-formatter"
            className="inline-flex min-h-11 items-center rounded-lg border border-white/30 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
          >
            Post formatter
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
