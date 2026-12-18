import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { ContactForm } from './ContactForm';
import { pageMeta } from '@/lib/meta';
import { fitTitle } from '@/lib/seo-title';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/contact',
  title: fitTitle(`Contact ${site.name}`),
  description: `Contact ${site.company.legalName} about ${site.name} support, billing questions, data deletion requests, partnerships, or security disclosures.`,
});

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Contact', path: '/contact' },
        ]}
      />

      <header>
        <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Contact {site.name} &amp; {site.company.legalName}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Send a message using the form below or email{' '}
          <a href={`mailto:${site.company.email}`} className="font-semibold text-[#0a66c2] hover:underline">
            {site.company.email}
          </a>
          . Every inquiry is logged directly for founder review rather than routed into unmonitored
          ticket queues.
        </p>
      </header>

      <div className="mt-10 grid gap-8 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 md:col-span-2">
          <h2 className="mb-4 text-xl font-bold text-slate-900">Send us a direct message</h2>
          <ContactForm />
          <div className="mt-8 border-t border-slate-100 pt-6 text-sm leading-relaxed text-slate-600">
            <h3 className="text-base font-semibold text-slate-900">
              Helpful details to include for faster support
            </h3>
            <p className="mt-2">
              If you are writing about workspace deployment, OAuth callback redirects, or LinkedIn
              developer app permissions, mention which hosting environment you use (for example
              Vercel, Render, or self-hosted Docker) and whether the question applies to a personal
              profile or a company page workflow. For account or OAuth token deletion requests,
              write from the email address associated with your workspace so we can verify
              ownership cleanly before clearing database records.
            </p>
            <p className="mt-3">
              Please avoid sending plaintext secrets, LinkedIn access tokens, database connection
              strings, or Gemini API keys through email or public forms. Every submission sent via
              the form above is validated server-side with strict schema limits and rate-limited by
              IP address inside PostgreSQL so legitimate support messages never get lost in spam.
              You can also check planned releases inside our{' '}
              <Link href="/changelog" className="font-semibold text-[#0a66c2] underline">
                Changelog
              </Link>{' '}
              or read common questions in the{' '}
              <Link href="/faq" className="font-semibold text-[#0a66c2] underline">
                FAQ
              </Link>{' '}
              while waiting for a reply.
            </p>
          </div>
        </div>

        <aside className="space-y-6 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-700">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Response times</h2>
            <p className="mt-1.5 leading-relaxed text-slate-600">
              {/* TODO (OWNER): Confirm official SLA window */}
              We aim to respond to support, billing, and setup inquiries within 1 to 2 business
              days (Monday–Friday, Asia/Karachi timezone).
            </p>
          </div>

          <div>
            <h2 className="text-base font-semibold text-slate-900">What to contact us about</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-slate-600">
              <li>Workspace onboarding &amp; OAuth setup help</li>
              <li>Team pricing &amp; managed hosting inquiries</li>
              <li>Account data export or deletion requests</li>
              <li>Technical partnerships with {site.company.legalName}</li>
              <li>
                Security disclosures (or email{' '}
                <a href={`mailto:${site.company.securityEmail}`} className="text-[#0a66c2] underline">
                  {site.company.securityEmail}
                </a>
                )
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-base font-semibold text-slate-900">Helpful references</h2>
            <ul className="mt-2 flex flex-col">
              <li>
                <Link href="/security" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
                  Security &amp; Data overview
                </Link>
              </li>
              <li>
                <Link href="/status" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
                  Service status
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
                  Privacy Policy &amp; Cookies
                </Link>
              </li>
              <li>
                <Link href="/faq" className="inline-flex min-h-11 items-center text-[#0a66c2] hover:underline">
                  Frequently asked questions
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
