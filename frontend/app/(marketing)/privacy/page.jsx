import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { pageMeta } from '@/lib/meta';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/privacy',
  title: 'Privacy Policy & Cookies',
  description: `How ${site.company.legalName} handles account data, encrypted OAuth tokens, Gemini AI prompts, and cookie consent in ${site.name}.`,
});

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
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
        Privacy Policy &amp; Cookie Notice
      </h1>
      <p className="mt-4 text-base leading-relaxed text-slate-600">
        {site.company.legalName} (&ldquo;we&rdquo;, &ldquo;our&rdquo;) operates {site.name}. This
        policy explains what data is collected, how LinkedIn and Meta OAuth tokens and AI prompts are
        processed, what cookies are stored in your browser, and how you can exercise deletion or
        consent rights. {/* TODO (OWNER): Have qualified legal counsel review before paid launch. */}
      </p>

      <div className="mt-8 space-y-8 text-base leading-relaxed text-slate-700">
        <section>
          <h2 className="text-xl font-bold text-slate-900">1. Account &amp; Workspace Data</h2>
          <p className="mt-2">
            When an authorized user signs in to <code className="rounded bg-slate-100 px-1 py-0.5 text-sm">/app</code>,
            we store your login email, salted bcrypt password hash, configured brand guidelines,
            drafted posts, scheduling timestamps, and audit logs in our PostgreSQL database.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">2. OAuth Tokens &amp; Social Accounts</h2>
          <p className="mt-2">
            When you connect a personal profile or page via official OAuth 2.0, access tokens are
            encrypted at rest on our server using AES-256-GCM before storage and are never sent to
            browser JavaScript or third-party brokers. You may disconnect an account anytime from
            Social Accounts inside your workspace or inspect technical scope details on{' '}
            <Link href="/security" className="font-medium text-[#0a66c2] underline">
              Security &amp; Data
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">3. Google Gemini AI Processing</h2>
          <p className="mt-2">
            When you generate drafts or use the public{' '}
            <Link href="/tools/linkedin-hook-generator" className="font-medium text-[#0a66c2] underline">
              LinkedIn Hook Generator
            </Link>
            , your prompt topic and brand instructions are transmitted server-side to the Google
            Gemini API solely to return the requested text output. Do not enter passwords, API
            keys, or confidential customer records into public AI prompts.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">4. Cookies &amp; Consent Choices</h2>
          <p className="mt-2">
            Public marketing pages and the Post Formatter tool run without advertising cookies or
            behavioral ad trackers. We use only the strictly necessary cookies listed below:
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-800">
                  <th className="px-4 py-3 font-semibold">Cookie / Storage Key</th>
                  <th className="px-4 py-3 font-semibold">Purpose</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Lifetime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-3 font-mono text-xs">la_session</td>
                  <td className="px-4 py-3">HttpOnly first-party JWT session for signed-in `/app` users</td>
                  <td className="px-4 py-3">Strictly necessary</td>
                  <td className="px-4 py-3">7 days</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-xs">pc_cookie_consent</td>
                  <td className="px-4 py-3">Stores your banner choice (`essential` or `all`)</td>
                  <td className="px-4 py-3">Preference</td>
                  <td className="px-4 py-3">180 days</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-slate-600">
            You can reopen and change your cookie preference anytime using the &ldquo;Cookie
            preferences&rdquo; button in the site footer.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">5. Data Retention, Deletion &amp; Contact</h2>
          <p className="mt-2">
            You may request deletion of workspace accounts, contact messages, or connected OAuth
            records by emailing{' '}
            <a href={`mailto:${site.company.email}`} className="font-medium text-[#0a66c2] underline">
              {site.company.email}
            </a>{' '}
            or submitting a request on{' '}
            <Link href="/contact" className="font-medium text-[#0a66c2] underline">
              our Contact page
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
