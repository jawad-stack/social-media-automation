import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { faqSchema } from '@/lib/schema';
import { site } from '@/lib/site';

export const metadata = {
  title: 'Pricing',
  description:
    'Simple plans for creators, engineers, and B2B teams. Start free, run personal and company workflows, and upgrade only when your team scales.',
  alternates: { canonical: '/pricing' },
  openGraph: {
    url: '/pricing',
    title: `Pricing | ${site.name}`,
    description:
      'Simple plans for creators, engineers, and B2B teams. Start free, run personal and company workflows, and upgrade only when your team scales.',
  },
};

const PRICING_FAQS = [
  {
    q: 'What is included in the Starter plan?',
    a: 'The Starter plan supports one personal LinkedIn destination plus a company brand calendar workflow, structured AI drafting using your configured Gemini API key, and database-backed scheduling.',
  },
  {
    q: 'Are there long-term contracts or lock-in?',
    a: 'No. Your posts, brand settings, and activity logs belong to you in PostgreSQL and can be exported or paused anytime.',
  },
  {
    q: 'Does using AI require separate API credits?',
    a: 'Starter workspaces bring their own Google Gemini API key so AI usage stays transparent and under your control. Hosted managed tiers (coming for teams) bundle pooled AI quotas.',
  },
  {
    q: 'Do you charge extra if a company page is in manual publishing mode?',
    a: 'No. Company page calendar planning and copy-ready manual publishing support are included cleanly alongside personal auto-publishing.',
  },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <JsonLd data={faqSchema(PRICING_FAQS)} />
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Pricing', path: '/pricing' },
        ]}
      />

      <header className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Simple, transparent pricing for creators and teams
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Start free with full personal and company LinkedIn workflow support. No contracts, no
          per-channel surprises, and zero hidden browser-bot add-ons.
        </p>
      </header>

      <section className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <h2 className="sr-only">Plan comparison table</h2>
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <th className="px-6 py-4 font-semibold">Capability</th>
              <th className="px-6 py-4 font-semibold">
                Starter ($0 / month)
                <span className="mt-0.5 block text-xs font-normal text-slate-500">
                  Creators &amp; solo founders
                </span>
              </th>
              <th className="px-6 py-4 font-semibold text-[#0a66c2]">
                Team &amp; Managed (Waitlist / Custom)
                <span className="mt-0.5 block text-xs font-normal text-slate-500">
                  Agencies &amp; multi-brand orgs
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Personal LinkedIn publishing</td>
              <td className="px-6 py-4">Official OAuth 2.0 auto-publish</td>
              <td className="px-6 py-4">Multiple executive profiles</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Company page workflow</td>
              <td className="px-6 py-4">Calendar + official API or copy-ready manual queue</td>
              <td className="px-6 py-4">Multi-page approval &amp; team roles</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">AI post &amp; hook drafting</td>
              <td className="px-6 py-4">Included (bring your own Gemini key)</td>
              <td className="px-6 py-4">Managed quota + shared prompt templates</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Graphic cards &amp; PDF carousels</td>
              <td className="px-6 py-4">Included</td>
              <td className="px-6 py-4">Custom brand template packs</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Free Hook Generator tool</td>
              <td className="px-6 py-4">Unlimited public access (rate-limited)</td>
              <td className="px-6 py-4">Included</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Support</td>
              <td className="px-6 py-4">Email &amp; documentation</td>
              <td className="px-6 py-4">Dedicated setup with {site.company.legalName}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-lg bg-[#0a66c2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#004182]"
        >
          Start free
        </Link>
        <Link
          href="/contact"
          className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Ask about managed setup
        </Link>
      </div>

      <section className="mt-14">
        <h2 className="text-2xl font-bold text-slate-900">Billing &amp; plan questions</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {PRICING_FAQS.map((item) => (
            <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900">{item.q}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-slate-600">
          Have more questions? Check the{' '}
          <Link href="/faq" className="font-semibold text-[#0a66c2] hover:underline">
            full FAQ
          </Link>{' '}
          or read our{' '}
          <Link href="/linkedin-safety" className="font-semibold text-[#0a66c2] hover:underline">
            LinkedIn safety architecture
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
