import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { pageMeta } from '@/lib/meta';
import { faqSchema } from '@/lib/schema';
import { site } from '@/lib/site';
import { PostFormatterClient } from './PostFormatterClient';

export const metadata = pageMeta({
  path: '/tools/linkedin-post-formatter',
  title: 'LinkedIn Post Formatter & See-More Preview',
  description:
    'Format LinkedIn posts with clean bold/italic Unicode text, inspect mobile and desktop see-more folds, and check the 3,000-character limit free.',
  image: '/tools/linkedin-post-formatter/opengraph-image',
});

const FORMATTER_FAQS = [
  {
    q: 'Why does formatting LinkedIn posts before the fold matter?',
    a: 'LinkedIn truncates long posts after roughly 140 characters on mobile or 210 characters on desktop. Checking the exact cut point ensures your hook finishes cleanly before "...see more".',
  },
  {
    q: 'Is Unicode bold and italic safe for screen readers and accessibility?',
    a: 'Use bold or italic Unicode styling sparingly — ideally only for short section labels or key phrases — because screen readers may read mathematical alphanumeric symbols awkwardly if overused.',
  },
  {
    q: 'What is the maximum character limit for a regular LinkedIn post?',
    a: 'Standard personal and company LinkedIn posts allow up to 3,000 characters, though concise 800 to 1,500 character breakdowns often read more cleanly.',
  },
  {
    q: 'Does this LinkedIn formatter send my draft to a server?',
    a: 'No. Unicode styling, whitespace cleanup, and mobile/desktop preview run 100% locally in your browser with zero account required.',
  },
];

export default function LinkedInPostFormatterPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <JsonLd data={faqSchema(FORMATTER_FAQS)} />
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'LinkedIn Post Formatter', path: '/tools/linkedin-post-formatter' },
        ]}
      />

      <header className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">Free browser utility · No sign-up required</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          LinkedIn Post Formatter &amp; See-More Preview
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Check how your opening lines break before LinkedIn&apos;s &ldquo;see more&rdquo;
          truncation on mobile and desktop, tidy paragraph spacing, and apply clean bold or italic
          formatting without risking messy feed walls.
        </p>
      </header>

      <div className="mt-8">
        <PostFormatterClient />
      </div>

      <article className="mt-14 max-w-4xl space-y-8 text-base leading-relaxed text-slate-700">
        <section>
          <h2 className="text-2xl font-bold text-slate-900">
            How does LinkedIn post truncation work on mobile vs desktop?
          </h2>
          <p className="mt-3">
            LinkedIn collapses feed updates after roughly three lines — around 140 characters on
            typical mobile viewports and ~210 characters on wide desktop cards. If your opening hook
            spills mid-sentence or spends two blank lines warming up with vague context, mobile
            readers see only half a thought and keep scrolling.
          </p>
          <p className="mt-3">
            Using two crisp lines followed by one intentional line break leaves enough breathing room
            for the punchline to sit cleanly right before the truncation point.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-slate-900">
            When should you use bold or italic Unicode text in LinkedIn posts?
          </h2>
          <p className="mt-3">
            LinkedIn&apos;s standard post composer has no Markdown buttons, so writers rely on
            Unicode mathematical bold and italic characters to emphasize short step headers, section
            titles, or list numbers. Treat Unicode formatting like seasoning rather than highlighter
            ink: bold 3-word subheadings or list labels so skimmers navigate quickly, while keeping
            ordinary sentences in plain readable text for accessibility tools and clean search
            indexing.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-slate-900">
            Readable LinkedIn formatting checklist
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>Keep opening hooks under 140–160 characters so they land completely above the mobile fold.</li>
            <li>Limit paragraphs to 1–3 short sentences separated by clean blank lines.</li>
            <li>Use plain numbered lists (1, 2, 3) instead of noisy rows of rocket or fire emojis.</li>
            <li>Place 2 to 5 relevant hashtags naturally at the bottom rather than interrupting body sentences.</li>
            <li>Stay comfortably under the 3,000-character LinkedIn post limit.</li>
          </ul>
          <p className="mt-4">
            Need help writing stronger opening lines first? Generate 10 tailored angles in our{' '}
            <Link
              href="/tools/linkedin-hook-generator"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              free LinkedIn Hook Generator
            </Link>
            , inspect{' '}
            <Link
              href="/blog/linkedin-hook-examples"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              our LinkedIn hook guide
            </Link>
            , or compare workflows on{' '}
            <Link
              href="/compare/postcadence-vs-authoredup"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              {site.name} vs AuthoredUp
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-slate-900">Formatter questions</h2>
          <div className="mt-4 space-y-4">
            {FORMATTER_FAQS.map((item) => (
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
