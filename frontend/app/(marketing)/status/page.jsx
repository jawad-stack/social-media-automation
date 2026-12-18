import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { pageMeta } from '@/lib/meta';
import { site } from '@/lib/site';

export const metadata = pageMeta({
  path: '/status',
  title: 'Service Status',
  description: `Operational overview and health verification endpoints for ${site.name} web app, API backend, and scheduled publishing workers.`,
});

export default function StatusPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Service Status', path: '/status' },
        ]}
      />

      <p className="text-xs font-medium text-slate-500">Last updated: {site.lastUpdated}</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
        {site.name} Service Status
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-600">
        Live system architecture overview covering the public web app, Express REST API, PostgreSQL
        database connectivity, and scheduled publishing workers.
      </p>

      {/* TODO (OWNER): Link an external public uptime monitor page (e.g. Better Stack / UptimeRobot) here when created. */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Marketing Site &amp; Free Tools</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Served via Vercel Edge Network &amp; Next.js static/ISR routes.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Workspace API &amp; Queue</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Verified via <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">/api/health</code> and{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">/api/health/db</code> probes.
          </p>
        </div>
      </div>

      <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-700">
        Experiencing an issue? Check our{' '}
        <Link href="/security" className="font-semibold text-[#0a66c2] underline">
          Security &amp; Data page
        </Link>{' '}
        or report an outage on our{' '}
        <Link href="/contact" className="font-semibold text-[#0a66c2] underline">
          Contact page
        </Link>
        .
      </div>
    </div>
  );
}
