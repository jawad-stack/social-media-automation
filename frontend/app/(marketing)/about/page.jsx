import Image from 'next/image';
import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { organizationSchema, personSchema } from '@/lib/schema';
import { founder, site } from '@/lib/site';
import { pageMeta } from '@/lib/meta';
import { fitTitle } from '@/lib/seo-title';

export const metadata = pageMeta({
  path: '/about',
  title: fitTitle(`About ${site.name} & ${site.company.legalName}`),
  description: `Meet ${founder.name} and ${site.company.legalName}, the engineers behind ${site.name}, our official-API publishing principles, and how to reach us.`,
});

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <JsonLd data={[organizationSchema, personSchema]} />
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'About', path: '/about' },
        ]}
      />

      <header>
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          About {site.name} and {site.company.legalName}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          {site.name} is an AI tool for LinkedIn built by {site.company.legalName} that helps
          founders, senior engineers, consultants, and B2B teams plan, write, review, and schedule
          posts through official APIs without shortcuts or synthetic hype.
        </p>
      </header>

      <div className="mt-10 space-y-8 text-base leading-relaxed text-slate-700">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">Who builds {site.name}?</h2>
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
            <Image
              src={founder.photo}
              alt={`${founder.name}, ${founder.role} at ${site.company.legalName}`}
              width={96}
              height={96}
              className="h-24 w-24 shrink-0 rounded-2xl border border-slate-200 object-cover"
            />
            <div>
              <h3 className="text-lg font-bold text-slate-900">{founder.name}</h3>
              <p className="text-sm font-medium text-[#0a66c2]">{founder.role}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{founder.bio}</p>
              <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
                {founder.sameAs.map((profileUrl) => (
                  <a
                    key={profileUrl}
                    href={profileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline"
                  >
                    Founder profile on LinkedIn →
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">Why does {site.name} exist?</h2>
          <p className="mt-3">
            Busy engineers and technical founders rarely stop writing because they lack practical
            experience. They stop posting consistently because topic ideation, adapting updates for
            two different brand voices (personal profile versus company page), rendering clean
            visual cards, and converting sprint notes into scheduled posts steals hours from deep
            engineering work.
          </p>
          <p className="mt-3">
            We built {site.name} first for our own daily workflows at {site.company.legalName}: a
            single database-backed system that gathers updates from public RSS technology feeds,
            drafts structured posts in distinct brand voices, builds matching graphic cards or PDF
            carousels, and keeps human approval directly in front of every scheduled job.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How does it publish safely on LinkedIn?
          </h2>
          <p className="mt-3">
            Every connection uses LinkedIn&apos;s official OAuth 2.0 developer authorization with CSRF
            state validation and granted scope checks (such as{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">w_member_social</code>).
            Access tokens remain encrypted at rest with AES-256-GCM on our Express backend. When
            organization API permissions are unavailable, we disable automatic company posting and
            provide a complete copy-ready manual queue rather than risking account restrictions.
          </p>
          <p className="mt-3">
            Read the complete technical model on our{' '}
            <Link href="/linkedin-safety" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              LinkedIn safety page
            </Link>{' '}
            and{' '}
            <Link href="/security" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              Security &amp; Data overview
            </Link>
            .
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">What will we never build?</h2>
          <p className="mt-3">
            We refuse to ship Chrome session-cookie hijackers, headless scraping bots, automated
            connection-request spammers, fake engagement pods, or synthetic review widgets.{' '}
            {site.name} is an independent software tool and is not endorsed by or affiliated with
            LinkedIn Corporation. Every feature is designed around long-term professional
            credibility.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Where is {site.company.legalName} based and how can you reach us?
          </h2>
          <p className="mt-3">
            {site.company.legalName} was founded in {site.company.founded} and operates out of
            Pakistan ({site.company.country}), building full-stack web applications, custom
            business automation software, school administration systems, and AI-assisted
            productivity workflows for growing organizations globally. Our focus is building tools
            we actively rely on in production rather than shipping synthetic demos.
          </p>
          <p className="mt-3">
            You can reach us directly at{' '}
            <a
              href={`mailto:${site.company.email}`}
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              {site.company.email}
            </a>{' '}
            or submit an inquiry on our{' '}
            <Link href="/contact" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              Contact page
            </Link>
            .
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How do we verify quality across articles and releases?
          </h2>
          <p className="mt-3">
            Every engineering guide and comparison published on this site is reviewed against
            live implementation code and linked primary sources before publication, carrying a visible
            reviewer attribution and update date. Competitors mentioned in our comparison pages are
            evaluated fairly with explicit sources linking back to their public pricing and feature
            documentation, alongside a clear &ldquo;checked on&rdquo; verification date and honest
            scenarios where their tool is the better fit. Product updates are logged transparently
            inside our{' '}
            <Link href="/changelog" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              Changelog
            </Link>{' '}
            and operational health notes sit openly under{' '}
            <Link href="/status" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              Service Status
            </Link>
            . Explore how our drafting, scheduling, and visual card tools work firsthand in{' '}
            <Link href="/features" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              Features
            </Link>{' '}
            or try the{' '}
            <Link href="/tools/linkedin-hook-generator" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              free LinkedIn Hook Generator
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
