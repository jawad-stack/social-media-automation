import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { pageMeta } from '@/lib/meta';
import { faqSchema } from '@/lib/schema';
import { fitTitle } from '@/lib/seo-title';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/pricing',
  title: fitTitle(`${site.name} Pricing - Free Plan & Teams`),
  description:
    'Start free on the Starter plan for personal profiles and company page staging. See exact included limits, bring-your-own-key setup, and billing FAQ.',
});

const PRICING_FAQS = [
  {
    q: 'What is included in the $0 Starter plan?',
    a: 'The Starter plan includes one personal LinkedIn destination plus a company brand calendar workflow, structured AI drafting using your configured Google Gemini API key, PNG cards, PDF carousels, and PostgreSQL scheduling.',
  },
  {
    q: 'Are there long-term contracts or per-channel lock-in?',
    a: 'No. Your posts, brand settings, and activity logs stay in PostgreSQL and can be paused or exported anytime.',
  },
  {
    q: 'Does Starter include hosted Gemini AI quota?',
    a: 'Starter workspaces connect your own Google Gemini API key on your backend server so model costs stay transparent at Google AI Studio rates. Managed team hosting plans are custom-scoped on request.',
  },
  {
    q: 'Is company page manual staging free?',
    a: 'Yes. Whether your LinkedIn developer app has organization API approval or runs in copy-ready manual company mode, the full company calendar and status tracking are included on Starter.',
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
          Start on the free Starter plan ($0 / month) with full personal publishing and company page
          calendar workflows. No contracts, no per-post commissions, and no hidden browser-bot
          add-ons.
        </p>
      </header>

      <section className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <h2 className="sr-only">Plan and limit comparison table</h2>
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <th className="px-6 py-4 font-semibold">Capability &amp; Limit</th>
              <th className="px-6 py-4 font-semibold">
                Starter — $0 / month
                <span className="mt-0.5 block text-xs font-normal text-slate-500">
                  Individual creators &amp; founders (live now)
                </span>
              </th>
              <th className="px-6 py-4 font-semibold text-[#0a66c2]">
                Team &amp; Managed — Custom Quote
                <span className="mt-0.5 block text-xs font-normal text-slate-500">
                  {/* TODO (OWNER): Replace with published monthly price once multi-tenant billing launches */}
                  Agencies &amp; multi-seat orgs (via inquiry)
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Personal LinkedIn publishing</td>
              <td className="px-6 py-4">1 personal account via official OAuth 2.0</td>
              <td className="px-6 py-4">Multiple executive &amp; team profiles</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Company page workflow</td>
              <td className="px-6 py-4">1 company brand (official API or manual staging queue)</td>
              <td className="px-6 py-4">Multi-page workspaces with review approvals</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Recommended weekly cadence</td>
              <td className="px-6 py-4">3 personal + 3 company posts / week (configurable)</td>
              <td className="px-6 py-4">Custom per-brand publishing schedules</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">AI drafting &amp; topic research</td>
              <td className="px-6 py-4">Included (bring your own Gemini API key)</td>
              <td className="px-6 py-4">Managed pooled AI quota &amp; custom prompt tuning</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">PNG graphic cards &amp; PDF carousels</td>
              <td className="px-6 py-4">Included (dark/light editorial templates)</td>
              <td className="px-6 py-4">Custom brand template packs</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Public Hook Generator &amp; Formatter</td>
              <td className="px-6 py-4">Free public access (20 AI hook runs / day / IP)</td>
              <td className="px-6 py-4">Included</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-slate-900">Support &amp; deployment</td>
              <td className="px-6 py-4">Documentation &amp; email support</td>
              <td className="px-6 py-4">Guided setup by {site.company.legalName}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm leading-relaxed text-slate-700">
        <h2 className="text-lg font-bold text-slate-900">Transparent infrastructure &amp; cost philosophy</h2>
        <p className="mt-2">
          Starter works seamlessly on free-tier Postgres (Neon), Node hosting (Render), Next.js
          hosting (Vercel), and scheduled GitHub Actions worker triggers — keeping monthly platform
          overhead minimal while maintaining encrypted OAuth tokens and full database backups.
        </p>
        <p className="mt-3">
          Because Starter uses your own Google Gemini API key from Google AI Studio, you never pay
          an inflated seat markup just to run weekly topic research and draft generation. You keep
          direct ownership of your workspace data, brand prompt templates, and generated media
          buffers at every step. If your organization wants guided deployment, custom branding, or
          multi-brand approval workflows configured on your infrastructure, reach out via our
          Contact page for a transparent scoped estimate before committing anything.
        </p>
        <h3 className="mt-5 text-base font-bold text-slate-900">
          What is always free with zero sign-up required?
        </h3>
        <p className="mt-1.5">
          Every public engineering guide in our Blog, every sourced tool comparison against Buffer,
          Taplio, and AuthoredUp, our downloadable Weekly Content Calendar and Hook Formula CSV
          templates, the browser-side LinkedIn Post Formatter &amp; See-More Preview, and the
          rate-limited public LinkedIn Hook Generator (up to 20 AI hook requests per IP per day) are
          open to everyone at no charge.
        </p>
        <p className="mt-2">
          Organizations evaluating Starter against commercial subscriptions can also inspect our{' '}
          <Link href="/compare/postcadence-vs-buffer" className="font-semibold text-[#0a66c2] underline">
            PostCadence vs Buffer breakdown
          </Link>
          , read{' '}
          <Link href="/compare/postcadence-vs-taplio" className="font-semibold text-[#0a66c2] underline">
            PostCadence vs Taplio
          </Link>
          , or review our{' '}
          <Link href="/security" className="font-semibold text-[#0a66c2] underline">
            Security &amp; Data overview
          </Link>{' '}
          and{' '}
          <Link href="/terms" className="font-semibold text-[#0a66c2] underline">
            Terms of Service
          </Link>{' '}
          before connecting any OAuth account. Everything you schedule stays exportable in plain
          Markdown or CSV without cancellation penalties or multi-month contracts. For custom team
          setups covering multiple LinkedIn writers or agency clients, tell us your target weekly
          cadence on our Contact page and we will respond with a straightforward implementation plan.
        </p>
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
          Request team / managed setup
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
          <Link href="/faq" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] hover:underline">
            full FAQ
          </Link>
          , inspect{' '}
          <Link href="/security" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] hover:underline">
            Security &amp; Data
          </Link>
          , or read{' '}
          <Link href="/linkedin-safety" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] hover:underline">
            LinkedIn safety details
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
