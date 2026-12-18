import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { pageMeta } from '@/lib/meta';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/terms',
  title: 'Terms of Service',
  description: `Terms governing use of ${site.name}, operated by ${site.company.legalName}, including acceptable use, API dependencies, and liability limits.`,
});

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Terms of Service', path: '/terms' },
        ]}
      />

      <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">Terms of Service</h1>
      <p className="mt-4 text-base leading-relaxed text-slate-600">
        These Terms govern access to and use of {site.name}, operated by {site.company.legalName}.
        By accessing public tools or signing into a workspace, you agree to comply with the terms
        outlined below. {/* TODO (OWNER): Have qualified legal counsel review before paid launch. */}
      </p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-slate-700">
        <section>
          <h2 className="text-xl font-bold text-slate-900">1. Eligibility &amp; Account Security</h2>
          <p className="mt-2">
            You are responsible for safeguarding your workspace credentials and only connecting
            social profiles or pages you are legally authorized to manage. Do not share session
            cookies or attempt unauthorized access to another user&apos;s workspace or API secrets.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">2. Acceptable Use &amp; LinkedIn Policy Compliance</h2>
          <p className="mt-2">
            {site.name} is an independent software product designed strictly around official OAuth
            2.0 publishing APIs; we are not affiliated with, endorsed by, or sponsored by LinkedIn
            Corporation. You agree not to use {site.name} or any connected automation to send spam,
            scrape third-party user data, publish unlawful or deceptive material, or violate
            LinkedIn&apos;s User Agreement or Developer Terms.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">3. Content Ownership &amp; AI Review Responsibility</h2>
          <p className="mt-2">
            You retain ownership of all prompts, drafts, visual media, and scheduled posts you
            create. Because AI language models can make factual errors or phrasing mistakes, you are
            solely responsible for reviewing, verifying, and approving every post before it publishes.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">4. Third-Party API Dependency</h2>
          <p className="mt-2">
            Automated publishing depends on official platform APIs (including LinkedIn and Google
            Gemini) and their scope approvals, rate limits, and uptime. When a platform restricts or
            revokes an organization scope, {site.name} preserves manual copy-ready workflows rather
            than attempting unofficial workarounds.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">5. Account Suspension &amp; Termination</h2>
          <p className="mt-2">
            We reserve the right to suspend or terminate workspaces that abuse public endpoints,
            circumvent rate limits, or distribute abusive content. You may stop using the service
            and disconnect OAuth integrations at any time.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">6. Disclaimer &amp; Limitation of Liability</h2>
          <p className="mt-2">
            {site.name} and its free public tools (including the Hook Generator and Post Formatter)
            are provided &ldquo;as is&rdquo; without warranties of uninterrupted availability or
            specific social engagement outcomes. To the fullest extent permitted by applicable law,{' '}
            {site.company.legalName} shall not be liable for indirect, incidental, or consequential
            damages arising from third-party API outages, missed schedules, or user-published
            content.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">7. Contact &amp; Related Policies</h2>
          <p className="mt-2">
            Questions about these Terms may be directed to{' '}
            <a href={`mailto:${site.company.email}`} className="font-medium text-[#0a66c2] underline">
              {site.company.email}
            </a>{' '}
            or via our{' '}
            <Link href="/contact" className="font-medium text-[#0a66c2] underline">
              Contact page
            </Link>
            . Please also review our{' '}
            <Link href="/privacy" className="font-medium text-[#0a66c2] underline">
              Privacy Policy &amp; Cookie Notice
            </Link>{' '}
            and{' '}
            <Link href="/security" className="font-medium text-[#0a66c2] underline">
              Security &amp; Data practices
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
