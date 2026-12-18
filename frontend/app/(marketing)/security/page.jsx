import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { pageMeta } from '@/lib/meta';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/security',
  title: 'Security & Data Protection',
  description: `How ${site.name} encrypts LinkedIn OAuth tokens at rest, handles scopes, retains data, and works with verified sub-processors.`,
});

export default function SecurityPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Security & Data', path: '/security' },
        ]}
      />

      <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
        Security &amp; Data Architecture
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-600">
        {site.name} protects workspace credentials and OAuth tokens using server-side encryption at
        rest, strict scope validation, and first-party session cookies. Here is how data flows
        through the platform.
      </p>

      <div className="mt-10 space-y-8 text-base leading-relaxed text-slate-700">
        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            How are LinkedIn OAuth tokens stored and protected?
          </h2>
          <p className="mt-3">
            Every access and refresh token received during OAuth 2.0 callback is encrypted in
            Node.js using authenticated AES-256-GCM encryption with a dedicated server-side key
            before writing to PostgreSQL. Plaintext OAuth tokens are never serialized to logs, API
            error responses, or browser JavaScript.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Which OAuth scopes are requested and why?
          </h2>
          <p className="mt-3">
            We request only the minimum official permissions granted to your application — typically{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">openid</code>,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">profile</code>, and{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">w_member_social</code> for
            personal LinkedIn publishing. When organization publishing scopes are absent,{' '}
            {site.name} automatically disables direct organization API calls and preserves a manual
            copy-ready queue.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Which sub-processors operate the platform?
          </h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-800">
                  <th className="px-4 py-3 font-semibold">Provider</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Data Handled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">Vercel</td>
                  <td className="px-4 py-3">Frontend hosting &amp; Edge middleware</td>
                  <td className="px-4 py-3">HTTP requests, SSR HTML, `/api` proxy pass-through</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">Render</td>
                  <td className="px-4 py-3">Backend API &amp; worker execution</td>
                  <td className="px-4 py-3">Authenticated API calls, OAuth callbacks, scheduled jobs</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">Neon PostgreSQL</td>
                  <td className="px-4 py-3">Managed database storage</td>
                  <td className="px-4 py-3">Brands, drafts, jobs, encrypted OAuth tokens, logs</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">Google Gemini API</td>
                  <td className="px-4 py-3">Server-side AI text generation</td>
                  <td className="px-4 py-3">Requested topic prompts and brand voice rules</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-7">
          <h2 className="text-2xl font-bold text-slate-900">
            Data retention, session security &amp; vulnerability disclosure
          </h2>
          <p className="mt-3">
            Authenticated dashboard sessions use first-party <code className="rounded bg-slate-100 px-1 py-0.5 text-sm">HttpOnly</code>,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-sm">SameSite=Lax</code> JWT cookies
            validated strictly in Express on every private API request. Public marketing pages,
            blog guides, and free utilities run without requiring session cookies or hidden third-party
            advertising trackers.
          </p>
          <p className="mt-3">
            Backend API responses automatically include <code className="rounded bg-slate-100 px-1 py-0.5 text-sm">X-Robots-Tag: noindex, nofollow</code>,
            strict CORS origin allowlists, request rate limiting across authentication and public
            endpoints, and structured log redaction so secrets, OAuth tokens, and passwords never
            write to diagnostic logs.
          </p>
          <p className="mt-3">
            We also apply strict architectural separation between public content and authenticated
            operator endpoints. Public Next.js marketing pages never load user session cookies or
            call authenticated workspace routes, while `/app/*` is protected both on the edge by
            instant server middleware redirects and on the backend by cryptographic JWT signature
            verification on every request. Scheduled worker routes require a dedicated timing-safe
            shared secret header (`x-worker-secret`) separate from user logins, and public forms use
            IP rate limiting alongside strict Zod payload bounds to prevent database abuse. Security
            headers including Content Security Policy, `X-Frame-Options: DENY`,
            `X-Content-Type-Options: nosniff`, and strict referrer policies ship across public and
            workspace responses.
          </p>
          <p className="mt-3">
            In addition to token encryption, all background job execution endpoints validate a
            dedicated shared worker secret header using constant-time comparison so unauthenticated
            callers cannot trigger queue processing. Database connections run exclusively over
            encrypted TLS channels on managed Neon PostgreSQL with strict least-privilege schema
            access scoped only to backend API processes. You can disconnect connected social accounts
            immediately inside your workspace to clear stored OAuth tokens, or inspect recent platform
            updates in the{' '}
            <Link href="/changelog" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              Changelog
            </Link>{' '}
            and operational health details under{' '}
            <Link href="/status" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              Service Status
            </Link>
            . To report a security issue or request full account data erasure, email{' '}
            <a
              href={`mailto:${site.company.securityEmail}`}
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              {site.company.securityEmail}
            </a>{' '}
            or reach us via{' '}
            <Link href="/contact" className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline">
              the Contact page
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
