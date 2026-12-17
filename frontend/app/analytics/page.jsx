'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Eye, Heart, Info, MessageSquare, Share2 } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { formatDateShort } from '@/lib/formatters';
import { api } from '@/services/api';

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .analytics(days)
      .then(setData)
      .finally(() => setLoading(false));
  }, [days]);

  const metrics = data?.metrics || {};
  const contentStats = data?.contentStats || {};

  return (
    <DashboardShell
      title="Analytics"
      subtitle="Authorized performance metrics and publishing volume"
      actions={
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      }
    >
      {data && !data.apiSyncAvailable && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Limited LinkedIn Analytics API Access</p>
            <p className="mt-0.5">{data.apiSyncNote}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <MetricBox label="Posts Published" value={contentStats.published ?? 0} icon={BarChart3} />
            <MetricBox label="Impressions" value={metrics.impressions ?? 0} icon={Eye} />
            <MetricBox label="Reactions" value={metrics.reactions ?? 0} icon={Heart} />
            <MetricBox label="Comments" value={metrics.comments ?? 0} icon={MessageSquare} />
            <MetricBox label="Shares" value={metrics.shares ?? 0} icon={Share2} />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Engagement Trends</h2>
            {!data?.trends?.length ? (
              <p className="text-sm text-slate-500">
                No authorized analytics snapshots captured yet. Metrics will appear here once
                LinkedIn analytics API scopes are granted and snapshots are synced.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-4 font-medium">Date</th>
                      <th className="py-2 pr-4 font-medium">Account</th>
                      <th className="py-2 pr-4 font-medium">Post</th>
                      <th className="py-2 pr-4 font-medium">Impressions</th>
                      <th className="py-2 pr-4 font-medium">Reactions</th>
                      <th className="py-2 pr-4 font-medium">Comments</th>
                      <th className="py-2 font-medium">Shares</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.trends.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {formatDateShort(row.capturedAt)}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-900">
                          {row.socialAccount?.accountName}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">{row.content?.title || 'Account'}</td>
                        <td className="py-2.5 pr-4">{row.impressions}</td>
                        <td className="py-2.5 pr-4">{row.reactions}</td>
                        <td className="py-2.5 pr-4">{row.comments}</td>
                        <td className="py-2.5">{row.shares}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardShell>
  );
}

function MetricBox({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{label}</span>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}
