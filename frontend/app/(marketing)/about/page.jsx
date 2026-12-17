import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { organizationSchema } from '@/lib/schema';
import { site } from '@/lib/site';

export const metadata = {
  title: `About ${site.company.legalName}`,
  description: `Meet ${site.company.legalName}, the engineering team behind ${site.name}: why we built a calm, official-API AI assistant for LinkedIn publishing.`,
  alternates: { canonical: '/about' },
  openGraph: {
    url: '/about',
    title: `About ${site.company.legalName} | ${site.name}`,
    description: `Meet ${site.company.legalName}, the engineering team behind ${site.name}: why we built a calm, official-API AI assistant for LinkedIn publishing.`,
  },
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <JsonLd data={organizationSchema} />
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'About', path: '/about' },
        ]}
      />

      <header>
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          About {site.company.legalName}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          {site.name} is an AI tool by {site.company.legalName} that helps founders, software
          engineers, consultants, and B2B teams plan, write, schedule, and review LinkedIn posts
          without shortcuts or synthetic hype.
        </p>
      </header>

      <div className="mt-10 space-y-8">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Why did {site.company.legalName} build {site.name}?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Busy engineers and founders rarely miss LinkedIn because they have nothing to say —
            they miss weeks because topic ideation, formatting graphic cards, keeping personal and
            company voices separate, and scheduling across timezones eat too much focus. We built{' '}
            {site.name} as a modular, database-backed workspace that respects LinkedIn&apos;s official
            APIs and keeps humans in final control of every post.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">Who leads {site.company.legalName}?</h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            {site.company.legalName} was founded in {site.company.founded} by{' '}
            <strong>{site.company.founder.name}</strong> ({site.company.founder.role}), focused on
            full-stack web software, workflow automation, custom business systems, and practical AI
            engineering. Based in Pakistan ({site.company.country}), we build clean software tools
            and digital systems for growing organizations.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            Connect with{' '}
            <a
              href={site.company.founder.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#0a66c2] hover:underline"
            >
              {site.company.founder.name} on LinkedIn →
            </a>
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">Our engineering principles</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-base text-slate-600">
            <li>Official APIs only — zero scraping, browser extensions, or fake engagement.</li>
            <li>Honest reporting — real published logs and authorized metrics, never fabricated numbers.</li>
            <li>Brand separation — independent prompts, pillars, and calendars per destination.</li>
            <li>Calm reliability — idempotent worker queues built for real-world deployment.</li>
          </ul>
        </section>
      </div>

      <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/features" className="text-[#0a66c2] hover:underline">
          Explore product features →
        </Link>
        <Link href="/linkedin-safety" className="text-[#0a66c2] hover:underline">
          Read LinkedIn safety architecture →
        </Link>
        <Link href="/contact" className="text-[#0a66c2] hover:underline">
          Contact our team →
        </Link>
      </div>
    </div>
  );
}
