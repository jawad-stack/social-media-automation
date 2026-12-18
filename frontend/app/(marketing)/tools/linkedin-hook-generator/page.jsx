import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { pageMeta } from '@/lib/meta';
import { faqSchema } from '@/lib/schema';
import { HookGeneratorClient } from './HookGeneratorClient';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/tools/linkedin-hook-generator',
  title: 'Free LinkedIn Hook Generator',
  description:
    'Generate 10 scroll-stopping opening lines for your next LinkedIn post. Free AI hook generator with no sign-up required.',
  image: '/tools/linkedin-hook-generator/opengraph-image',
});

const TOOL_FAQS = [
  {
    q: 'Do I need an account to use the LinkedIn hook generator?',
    a: 'No. Enter any topic, pick your audience and tone, and get 10 opening lines immediately without logging in.',
  },
  {
    q: 'What makes a LinkedIn hook perform well without clickbait?',
    a: 'Clear hooks state a concrete problem, real tradeoff, or candid observation within the first 150 characters so readers click "see more" out of genuine curiosity.',
  },
  {
    q: 'How do I pick the best hook from the 10 generated options?',
    a: 'Choose the line that matches a real experience or lesson you can back up cleanly in the next three paragraphs — never force an angle that feels exaggerated.',
  },
];

const HOOK_EXAMPLES = [
  'Tutorials teach syntax. Production teaches what breaks when traffic hits your queue.',
  'Three focused LinkedIn posts a week beats daily posting bursts you abandon after three weeks.',
  'If an AI post starts with "In today’s fast-paced world," your reader already scrolled past.',
  'We blocked duplicate LinkedIn publishing with two database columns instead of complex microservices.',
  'Separating your personal profile voice from your company page doubles clarity for buyers.',
  'Automation should draft and queue posts — human judgment should still approve what ships.',
  'Your LinkedIn calendar shouldn’t break just because company-page API scopes are still pending.',
  'Shorter paragraphs and one crisp takeaway outperform wall-of-text technical summaries.',
  'Before writing a post about AI agents, write down the exact failure case the agent prevented.',
  'Consistent posting happens in a 30-minute weekly batch, not when staring at an empty composer at 9 AM.',
];

export default function HookGeneratorPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <JsonLd data={faqSchema(TOOL_FAQS)} />
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Free Hook Generator', path: '/tools/linkedin-hook-generator' },
        ]}
      />

      <header>
        <p className="text-xs font-medium text-slate-500">Free tool · No sign-up required</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Free LinkedIn hook generator
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Generate 10 practical, non-clickbait opening lines tailored to your topic and audience.
          Built to sit cleanly above LinkedIn&apos;s &ldquo;see more&rdquo; fold.
        </p>
      </header>

      <div className="mt-8">
        <HookGeneratorClient />
      </div>

      <article className="mt-14 space-y-8 text-base leading-relaxed text-slate-700">
        <section>
          <h2 className="text-2xl font-bold text-slate-900">
            What is a LinkedIn hook and why does the first sentence matter?
          </h2>
          <p className="mt-3">
            A LinkedIn hook is the opening 1 to 2 lines visible before LinkedIn truncates your post
            with a &ldquo;see more&rdquo; button. Whether readers expand your full breakdown — and
            leave thoughtful comments — depends primarily on whether those opening ~150 characters
            promise something concrete, specific, and worth two minutes of attention.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-slate-900">
            10 grounded LinkedIn hook examples you can adapt today
          </h2>
          <p className="mt-3">
            Strong technical and B2B hooks avoid fake income claims, vague hype adjectives, and
            manufactured outrage. Notice how each example below leads with a concrete lesson or
            decision framework:
          </p>
          <ol className="mt-4 list-decimal space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-6 pl-10 text-sm text-slate-800">
            {HOOK_EXAMPLES.map((example) => (
              <li key={example}>{example}</li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-slate-900">
            How to check your hook fold and write stronger posts
          </h2>
          <p className="mt-3">
            Lead with what changed, what failed first, or the exact tradeoff you resolved rather than
            warming up with two paragraphs of background context. Draft three hook variations before
            picking one, preview truncation inside our{' '}
            <Link
              href="/tools/linkedin-post-formatter"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              free LinkedIn Post Formatter &amp; See-More Preview
            </Link>
            , and delete every adjective that does not carry factual meaning.
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link
              href="/blog/linkedin-hook-examples"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] hover:underline"
            >
              Read our LinkedIn hook examples guide →
            </Link>
            <Link
              href="/blog/write-linkedin-posts-with-ai-without-sounding-like-ai"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] hover:underline"
            >
              Keep AI drafts authentic →
            </Link>
            <a
              href="/downloads/linkedin-hook-swipe-framework.csv"
              download
              className="inline-flex min-h-11 items-center font-semibold text-slate-800 underline"
            >
              Download Hook Formula CSV →
            </a>
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-slate-900">Tool questions</h2>
          <div className="mt-4 space-y-4">
            {TOOL_FAQS.map((item) => (
              <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-base font-semibold text-slate-900">{item.q}</h3>
                <p className="mt-2 text-sm text-slate-600">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
