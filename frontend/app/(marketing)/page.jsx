import Image from 'next/image';
import Link from 'next/link';
import {
  CalendarClock,
  CheckCircle2,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { pageMeta } from '@/lib/meta';
import {
  faqSchema,
  organizationSchema,
  softwareSchema,
  websiteSchema,
} from '@/lib/schema';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/',
  title: { absolute: `${site.name} – ${site.tagline}` },
  description:
    'Write, schedule, and review LinkedIn posts with AI trained on your voice. Keep personal profiles and company pages consistent in minutes a week.',
});

const HOME_FAQS = [
  {
    q: `Is ${site.name} safe for my LinkedIn account?`,
    a: 'Yes. It publishes strictly through official LinkedIn OAuth 2.0 developer permissions and the Posts API. It never uses browser automation, credential scraping, cookies, or unofficial engagement bots.',
  },
  {
    q: 'Can I manage both my personal profile and a company page separately?',
    a: 'Yes. Each brand keeps its own tone guidelines, target audience, content pillars, hashtags, and publishing days so personal insights and company updates never blend together.',
  },
  {
    q: 'What happens if LinkedIn company-page API scopes are not approved yet?',
    a: 'You keep a complete company content calendar and schedule, copy finished posts and visual cards in one click, and mark them published manually without risking your account.',
  },
  {
    q: 'Does AI post to LinkedIn without my approval?',
    a: 'You stay in full control. Drafts sit in Content Studio and the Publishing Queue so you can edit hooks, inspect graphic cards or PDF carousels, and adjust dates before anything goes live.',
  },
  {
    q: 'How does the AI avoid generic or repetitive LinkedIn posts?',
    a: 'Every prompt enforces strict anti-hype and brand-voice instructions, validates output structure with schemas, and compares drafts against recent posts to block repeated hooks or topics.',
  },
  {
    q: 'Can I try writing or formatting LinkedIn posts before signing up?',
    a: 'Yes. Use our free LinkedIn Hook Generator and free LinkedIn Post Formatter & Preview tools with zero sign-up required.',
  },
];

const FEATURE_CARDS = [
  {
    icon: Sparkles,
    title: 'AI drafts in your real voice',
    copy: 'Generate structured LinkedIn drafts tailored to separate personal and company brand guidelines. Anti-hype prompts forbid fabricated client stories, emoji spam, and generic engagement bait.',
  },
  {
    icon: CalendarClock,
    title: 'Visual weekly & monthly calendar',
    copy: 'See drafts, scheduled posts, publishing statuses, and manual company deliverables in one clear timeline. Conflict warnings stop accidental double-posting on the same day.',
  },
  {
    icon: ShieldCheck,
    title: 'Official OAuth scheduling queue',
    copy: 'Posts publish through database-backed worker queues using official LinkedIn APIs, idempotency locks, and retry backoff. Tokens stay encrypted server-side at rest.',
  },
  {
    icon: Layers,
    title: 'Personal + company separation',
    copy: 'Maintain an authentic practitioner voice on Monday, Wednesday, and Friday, while running customer-focused company posts on Tuesday, Thursday, and Saturday.',
  },
  {
    icon: TrendingUp,
    title: 'Honest analytics & snapshots',
    copy: 'Track real published counts, queue completions, and authorized engagement snapshots clearly. When an API scope is restricted, the platform never invents estimated metrics.',
  },
  {
    icon: CheckCircle2,
    title: 'Graphic cards & PDF carousels',
    copy: 'Turn crisp takeaways into high-contrast PNG graphic cards or multi-slide PDF carousels directly from Content Studio so every week mixes formats naturally.',
  },
];

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={[
          organizationSchema,
          websiteSchema,
          softwareSchema,
          faqSchema(HOME_FAQS),
        ]}
      />

      {/* 1. Hero */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-slate-50 to-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div>
            <p className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#0a66c2]">
              Built by {site.company.legalName}
            </p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              AI autopilot for your LinkedIn posts
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-slate-600">
              {site.name} is an AI tool for LinkedIn by {site.company.legalName} that helps
              founders, senior engineers, consultants, and B2B teams plan, write, review, and
              schedule authentic posts for personal profiles and company pages in minutes a week.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-lg bg-[#0a66c2] px-6 py-3 text-base font-semibold text-white transition hover:bg-[#004182]"
              >
                Start free
              </Link>
              <Link
                href="/how-it-works"
                className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-base font-medium text-slate-800 transition hover:bg-slate-50"
              >
                See how it works
              </Link>
              <Link
                href="/tools/linkedin-hook-generator"
                className="inline-flex min-h-11 items-center px-3 py-3 text-sm font-medium text-[#0a66c2] hover:underline"
              >
                Try free hook generator →
              </Link>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
            <Image
              src="/images/dashboard-overview.png"
              alt={`${site.name} workspace showing connected personal and company publishing schedules`}
              width={1200}
              height={720}
              priority
              className="h-auto w-full"
            />
          </div>
        </div>
      </section>

      {/* 2. Who it's for */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          Who uses {site.name}?
        </h2>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600">
          {site.name} is designed for technical founders, senior software engineers, agencies, and
          B2B service companies that want consistent visibility without hiring a social media
          agency or sounding like generic automation spam.
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-semibold text-slate-900">Technical founders</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Turn weekly sprint lessons, architecture choices, and client solutions into a steady
              three-post rhythm without interrupting deep product work.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-semibold text-slate-900">Consultants &amp; engineers</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Share practical engineering takeaways and system design tradeoffs in an authentic voice
              that builds long-term industry credibility.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-semibold text-slate-900">B2B service agencies</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Keep your company page active with customer-focused automation guides while keeping
              founder commentary clearly separated on personal profiles.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-semibold text-slate-900">Product &amp; dev teams</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Pull ideas directly from public technology feeds and product announcements, then approve
              batches together before queuing.
            </p>
          </div>
        </div>
      </section>

      {/* 3. What it does */}
      <section className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
                What {site.name} does
              </h2>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
                Every workflow connects topic research, brand-safe AI drafting, visual asset
                creation, and reliable queue delivery inside one structured workspace.
              </p>
            </div>
            <Link
              href="/features"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0a66c2] hover:underline"
            >
              Explore all features →
            </Link>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#0a66c2]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{card.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{card.copy}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. How it works */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">How it works</h2>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600">
          {site.name} separates setup, weekly batch drafting, human approval, and automated worker
          execution so nothing publishes unreviewed and server restarts never drop a post.
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0a66c2]">Step 1</p>
            <h3 className="mt-2 text-base font-semibold text-slate-900">
              Connect &amp; configure brands
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Authorize your personal LinkedIn account with official OAuth 2.0 and define separate
              voice rules, pillars, and days for personal vs company brands.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0a66c2]">Step 2</p>
            <h3 className="mt-2 text-base font-semibold text-slate-900">
              Discover real topics
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Pull relevant updates from permitted RSS feeds and technology blogs so drafts are
              anchored in real developments rather than vague recycled quotes.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0a66c2]">Step 3</p>
            <h3 className="mt-2 text-base font-semibold text-slate-900">
              Review &amp; attach visuals
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Edit opening hooks, check tone accuracy, and generate optional graphic cards or PDF
              carousels directly inside Content Studio before approving slots.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0a66c2]">Step 4</p>
            <h3 className="mt-2 text-base font-semibold text-slate-900">
              Publish with idempotency
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Database locks and idempotency keys deliver scheduled posts via LinkedIn&apos;s official
              API — or hold copy-ready posts cleanly for manual company publishing.
            </p>
          </div>
        </div>

        <div className="mt-6">
          <Link
            href="/how-it-works"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0a66c2] hover:underline"
          >
            Read the complete workflow breakdown →
          </Link>
        </div>
      </section>

      {/* 5. LinkedIn safety */}
      <section className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-8">
            <h2 className="text-2xl font-bold text-slate-900">
              Is it safe for my LinkedIn account?
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Yes — {site.name} uses LinkedIn&apos;s official OAuth 2.0 developer authorization and
              sanctioned Posts APIs only. We never touch browser cookies, headless scraping bots,
              auto-connect scripts, or automated DM outreach, and if company-page API scopes are not
              approved on your LinkedIn app, we disable direct org posting and give you a clean
              manual copy-ready workflow instead.
            </p>
            <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold">
              <Link
                href="/linkedin-safety"
                className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline"
              >
                Read how account safety works →
              </Link>
              <Link
                href="/blog/is-linkedin-automation-safe"
                className="inline-flex min-h-11 items-center text-slate-700 hover:underline"
              >
                What LinkedIn allows vs restricts →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Early adopter notes (never fabricated) */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold text-slate-900">Early adopter notes</h2>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600">
          {site.name} was first built in production by {site.company.legalName} to run weekly
          technical writing across both personal and company channels.
        </p>
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
          {/* TODO (OWNER): Replace with verified customer quotes and logos once external users publish case studies. */}
          Verified customer quotes and case studies will be added here as external teams onboard. We
          never publish synthetic reviews or invented engagement claims.
        </div>
      </section>

      {/* 7. Pricing preview */}
      <section className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">Pricing preview</h2>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
                Start free on the Starter plan with personal and company workspaces, structured AI
                drafting, and the visual calendar. Upgrade only when your organization requests
                managed hosting or multi-seat workflows.
              </p>
            </div>
            <Link
              href="/pricing"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0a66c2] hover:underline"
            >
              Compare full plan table →
            </Link>
          </div>
        </div>
      </section>

      {/* 8. FAQs */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Frequently asked questions
            </h2>
            <p className="mt-2 text-base text-slate-600">
              Clear answers about official API usage, AI quality, and workflow control.
            </p>
          </div>
          <Link
            href="/faq"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0a66c2] hover:underline"
          >
            View all FAQs →
          </Link>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {HOME_FAQS.map((item) => (
            <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900">{item.q}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 9. Final CTA */}
      <section className="bg-[#0a66c2] text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">
              Ready to build a steady LinkedIn cadence?
            </h2>
            <p className="mt-2 max-w-2xl text-base text-blue-100">
              Try our free Hook Generator or Post Formatter without signing up, or open your
              workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-lg bg-white px-5 py-2.5 text-base font-semibold text-[#0a66c2] hover:bg-blue-50"
            >
              Start free
            </Link>
            <Link
              href="/tools/linkedin-post-formatter"
              className="inline-flex min-h-11 items-center rounded-lg border border-white/40 px-5 py-2.5 text-base font-medium text-white hover:bg-white/10"
            >
              Post formatter
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
