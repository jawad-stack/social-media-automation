import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { faqSchema } from '@/lib/schema';
import { site } from '@/lib/site';

export const metadata = {
  title: 'FAQ',
  description:
    'Answers about LinkedIn safety, official API rules, AI content quality, data privacy, pricing, and managing personal + company accounts.',
  alternates: { canonical: '/faq' },
  openGraph: {
    url: '/faq',
    title: `FAQ | ${site.name}`,
    description:
      'Answers about LinkedIn safety, official API rules, AI content quality, data privacy, pricing, and managing personal + company accounts.',
  },
};

const FAQ_GROUPS = [
  {
    group: 'LinkedIn Safety & Rules',
    items: [
      {
        q: `Does ${site.name} comply with LinkedIn's platform policies?`,
        a: 'Yes. It uses only official LinkedIn OAuth 2.0 developer authorization and the official Posts API. It never uses browser automation, credential harvesting, cookie hijacking, scraping, or automated DM/connection scripts.',
      },
      {
        q: 'What happens if my LinkedIn app lacks company-page publishing approval?',
        a: 'Direct organization publishing stays disabled cleanly. Your company page continues working through a full content calendar with one-click copy and a Mark as Published action.',
      },
      {
        q: 'Can scheduled jobs accidentally publish the same post twice?',
        a: 'No. Every publishing job uses PostgreSQL row locking and a unique idempotency key so retries never duplicate live posts.',
      },
    ],
  },
  {
    group: 'AI Quality & Brand Voice',
    items: [
      {
        q: 'How do you keep AI-generated LinkedIn posts from sounding generic?',
        a: 'Each brand stores a dedicated positioning prompt, allowed topics, tone instructions, and banned clichés. Drafts are verified against schemas and recent history to prevent repetitive hooks.',
      },
      {
        q: 'Will AI invent fake metrics or customer stories in my posts?',
        a: 'No. Prompts explicitly forbid fabricating statistics, testimonials, fake achievements, or case studies.',
      },
      {
        q: 'Can I write posts in Urdu or bilingual mixes?',
        a: 'Yes. Posts default to clear English, and brand settings allow Urdu or bilingual phrasing whenever requested.',
      },
    ],
  },
  {
    group: 'Data & Privacy',
    items: [
      {
        q: 'How are LinkedIn OAuth access tokens stored?',
        a: 'OAuth tokens are encrypted at rest on the backend using an application encryption key and are never exposed in client-side browser code or API error responses.',
      },
      {
        q: 'How is Google Gemini used with my content?',
        a: 'Topic briefs and brand guidelines are sent securely from the backend server to the Google Gemini API solely to draft or rewrite requested posts and hooks. API keys never leave the server.',
      },
      {
        q: 'Can I disconnect my LinkedIn account anytime?',
        a: 'Yes. You can revoke and disconnect your connected account directly from Social Accounts inside the dashboard.',
      },
    ],
  },
  {
    group: 'Workflow, Pricing & Teams',
    items: [
      {
        q: 'How many posts per week is the default schedule?',
        a: 'By default, Personal LinkedIn targets 3 posts per week (Monday, Wednesday, Friday) and your company brand targets 3 posts per week (Tuesday, Thursday, Saturday) in your chosen timezone.',
      },
      {
        q: 'Can I adjust schedules or avoid double-posting on the same day?',
        a: 'Yes. Schedules are configurable per brand, and the studio warns you before placing a second post on the same day for the same profile.',
      },
      {
        q: 'Who built this platform?',
        a: `${site.name} is built and maintained by ${site.company.legalName}. Learn more on our About page or reach out via Contact.`,
      },
    ],
  },
];

const ALL_FAQS = FAQ_GROUPS.flatMap((g) => g.items);

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <JsonLd data={faqSchema(ALL_FAQS)} />
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'FAQ', path: '/faq' },
        ]}
      />

      <header>
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Frequently asked questions
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Straightforward answers on LinkedIn API compliance, AI content control, token security,
          pricing, and daily operations.
        </p>
      </header>

      <div className="mt-10 space-y-10">
        {FAQ_GROUPS.map((group) => (
          <section key={group.group}>
            <h2 className="text-2xl font-bold text-slate-900">{group.group}</h2>
            <div className="mt-4 space-y-4">
              {group.items.map((item) => (
                <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="text-base font-semibold text-slate-900">{item.q}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-12 rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-700">
        Still have a technical question?{' '}
        <Link href="/contact" className="font-semibold text-[#0a66c2] hover:underline">
          Contact {site.company.legalName}
        </Link>
        , inspect{' '}
        <Link href="/linkedin-safety" className="font-semibold text-[#0a66c2] hover:underline">
          LinkedIn safety
        </Link>
        , or test our{' '}
        <Link href="/tools/linkedin-hook-generator" className="font-semibold text-[#0a66c2] hover:underline">
          free hook generator
        </Link>
        .
      </div>
    </div>
  );
}
