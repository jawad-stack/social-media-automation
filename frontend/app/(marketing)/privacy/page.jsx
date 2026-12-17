import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { site } from '@/lib/site';

export const metadata = {
  title: 'Privacy Policy',
  description: `How ${site.company.legalName} handles account data, encrypted LinkedIn OAuth tokens, and Google Gemini AI content processing in ${site.name}.`,
  alternates: { canonical: '/privacy' },
  openGraph: {
    url: '/privacy',
    title: `Privacy Policy | ${site.name}`,
    description: `How ${site.company.legalName} handles account data, encrypted LinkedIn OAuth tokens, and Google Gemini AI content processing in ${site.name}.`,
  },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Privacy Policy', path: '/privacy' },
        ]}
      />

      <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">Privacy Policy</h1>
      <p className="mt-4 text-base leading-relaxed text-slate-600">
        {site.company.legalName} (&ldquo;we&rdquo;, &ldquo;our&rdquo;) operates {site.name}. This
        policy explains what data is collected, how OAuth tokens and AI prompts are processed, and
        how you can manage or delete your information. {/* TODO: Have legal counsel review before commercial launch. */}
      </p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-slate-700">
        <section>
          <h2 className="text-xl font-bold text-slate-900">1. Account &amp; Workspace Data</h2>
          <p className="mt-2">
            When you sign in, we store your account email, hashed password credentials, configured
            brand guidelines, drafted posts, scheduling timestamps, and activity logs inside our
            PostgreSQL database to run your workspace.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">2. OAuth Tokens &amp; Social Accounts</h2>
          <p className="mt-2">
            When you connect a LinkedIn or Meta destination via official OAuth 2.0, granted access
            tokens are encrypted server-side before storage and used strictly to validate account
            status or publish posts you schedule. You can disconnect any account anytime inside{' '}
            <Link href="/how-it-works" className="text-[#0a66c2] hover:underline">
              Social Accounts
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">3. Google Gemini AI Processing</h2>
          <p className="mt-2">
            When you request post drafts, topic analyses, or opening hooks (including via the public{' '}
            <Link href="/tools/linkedin-hook-generator" className="text-[#0a66c2] hover:underline">
              Hook Generator
            </Link>
            ), your prompt topic and brand instructions are sent securely from our backend server to
            the Google Gemini API solely to return the requested output. Never submit passwords or
            confidential personal data inside AI topic fields.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">4. Security &amp; Cookies</h2>
          <p className="mt-2">
            Authenticated dashboard sessions use <code className="rounded bg-slate-100 px-1 py-0.5 text-sm">HttpOnly</code>{' '}
            first-party session cookies. Public marketing pages do not require cookies or sign-in.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">5. Contact</h2>
          <p className="mt-2">
            For data inquiries or deletion requests, email{' '}
            <a href={`mailto:${site.company.email}`} className="text-[#0a66c2] hover:underline">
              {site.company.email}
            </a>{' '}
            or use our{' '}
            <Link href="/contact" className="text-[#0a66c2] hover:underline">
              contact page
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
