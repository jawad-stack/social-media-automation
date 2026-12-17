'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCopy,
  RefreshCw,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

export default function OverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadOverview() {
    setLoading(true);
    setError('');
    try {
      const res = await api.overview();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load overview');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  const kpis = data?.kpis || {};

  return (
    <DashboardShell
      title="Overview"
      subtitle="Autonomous publishing status across Personal LinkedIn & Hawkative Solutions (Asia/Karachi)"
      actions={
        <>
          <button
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            href="/app/studio"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-medium text-white hover:bg-[#004182]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Open Content Studio
          </Link>
        </>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <KpiCard
              label="Connected Accounts"
              value={`${kpis.connectedAccounts ?? 0} / ${kpis.totalAccounts ?? 2}`}
              icon={Users}
              tone="blue"
            />
            <KpiCard
              label="Scheduled This Week"
              value={kpis.scheduledThisWeek ?? 0}
              icon={CalendarClock}
              tone="indigo"
            />
            <KpiCard
              label="Published Posts"
              value={kpis.publishedCount ?? 0}
              icon={CheckCircle2}
              tone="emerald"
            />
            <KpiCard
              label="Pending Manual Publish"
              value={kpis.pendingManualCount ?? 0}
              icon={ClipboardCopy}
              tone="amber"
            />
            <KpiCard
              label="Failed Posts"
              value={kpis.failedCount ?? 0}
              icon={XCircle}
              tone="rose"
            />
            <KpiCard
              label="AI-Generated Posts"
              value={kpis.aiGeneratedCount ?? 0}
              icon={Sparkles}
              tone="slate"
            />
          </div>

          {/* Unread Alerts */}
          {data?.unreadNotifications?.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4" />
                  Actionable Alerts ({data.unreadNotifications.length})
                </div>
                <Link href="/app/settings" className="text-xs font-medium text-amber-900 underline">
                  Manage Alerts
                </Link>
              </div>
              <ul className="space-y-1.5 text-xs text-amber-800">
                {data.unreadNotifications.slice(0, 4).map((note) => (
                  <li key={note.id}>
                    <span className="font-medium">{note.title}:</span> {note.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Accounts + Upcoming Schedule */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">LinkedIn Destinations</h2>
                <Link href="/app/accounts" className="text-xs font-medium text-[#0a66c2] hover:underline">
                  Manage Accounts
                </Link>
              </div>
              <div className="space-y-3">
                {data?.accounts?.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{acc.accountName}</p>
                      <p className="text-xs text-slate-500">
                        {acc.accountType} ·{' '}
                        {acc.publishingEnabled ? 'Auto-Publish Ready' : 'Manual Workflow Mode'}
                      </p>
                    </div>
                    <StatusBadge status={acc.connectionStatus} />
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Upcoming Schedule</h2>
                <Link href="/app/calendar" className="text-xs font-medium text-[#0a66c2] hover:underline">
                  View Calendar
                </Link>
              </div>
              {data?.upcomingPosts?.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No scheduled posts yet. Generate and schedule posts in Content Studio.
                </p>
              ) : (
                <div className="space-y-3">
                  {data?.upcomingPosts?.slice(0, 5).map((post) => (
                    <div
                      key={post.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{post.title}</p>
                        <p className="text-xs text-slate-500">
                          {post.brand?.name} · {formatDateTime(post.scheduledAt)}
                        </p>
                      </div>
                      <StatusBadge status={post.status} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Recent Activity */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
              <Link href="/app/logs" className="text-xs font-medium text-[#0a66c2] hover:underline">
                View All Logs
              </Link>
            </div>
            {data?.recentLogs?.length === 0 ? (
              <p className="text-sm text-slate-500">No activity recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data?.recentLogs?.slice(0, 6).map((log) => (
                  <div key={log.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <span className="font-semibold text-slate-800">{log.action}</span>{' '}
                      <span className="text-slate-500">({log.entityType})</span>
                    </div>
                    <span className="text-slate-400">{formatDateTime(log.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardShell>
  );
}

function KpiCard({ label, value, icon: Icon, tone }) {
  const toneMap = {
    blue: 'bg-blue-50 text-[#0a66c2]',
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-600',
    slate: 'bg-slate-100 text-slate-700',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <div className={`rounded-lg p-2 ${toneMap[tone]}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-3 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}
