'use client';

import { useEffect, useState } from 'react';
import { Bell, HeartPulse } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import EngagementAssistant from '@/components/EngagementAssistant';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

export default function SettingsPage() {
  const [health, setHealth] = useState(null);
  const [dbHealth, setDbHealth] = useState(null);
  const [notifications, setNotifications] = useState([]);

  async function loadSettingsData() {
    const [h, db, n] = await Promise.all([
      api.health(),
      api.healthDb().catch(() => ({ status: 'degraded' })),
      api.listNotifications(),
    ]);
    setHealth(h);
    setDbHealth(db);
    setNotifications(n.items || []);
  }

  useEffect(() => {
    loadSettingsData().catch(() => {});
  }, []);

  return (
    <DashboardShell
      title="Settings, Health & Engagement Assistant"
      subtitle="System diagnostics, alerts, and quick post-aware comment reply drafting"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* System Health */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center gap-2">
            <HeartPulse className="h-4 w-4 text-[#0a66c2]" />
            <h2 className="text-sm font-semibold text-slate-900">Backend & Neon Status</h2>
          </div>
          <dl className="space-y-2 text-xs text-slate-600">
            <div className="flex justify-between">
              <dt>API Service</dt>
              <dd className="font-semibold text-emerald-700">{health?.status || '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Neon PostgreSQL</dt>
              <dd className="font-semibold text-slate-900">
                {dbHealth?.status || '—'}{' '}
                {dbHealth?.database?.latencyMs !== undefined
                  ? `(${dbHealth.database.latencyMs}ms)`
                  : ''}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Gemini Configured</dt>
              <dd>{health?.capabilities?.geminiConfigured ? 'Yes' : 'No'}</dd>
            </div>
            <div className="flex justify-between">
              <dt>LinkedIn OAuth Configured</dt>
              <dd>{health?.capabilities?.linkedInConfigured ? 'Yes' : 'No'}</dd>
            </div>
          </dl>
        </section>

        {/* Notifications */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#0a66c2]" />
              <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
            </div>
            <button
              onClick={async () => {
                await api.markAllNotificationsRead();
                loadSettingsData();
              }}
              className="text-xs font-medium text-[#0a66c2] hover:underline"
            >
              Mark all read
            </button>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500">No notifications.</p>
          ) : (
            <div className="max-h-56 space-y-2 overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    n.isRead ? 'border-slate-100 bg-slate-50' : 'border-amber-200 bg-amber-50'
                  }`}
                >
                  <p className="font-semibold text-slate-900">{n.title}</p>
                  <p className="mt-0.5 text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Comment & Engagement Assistant */}
        <div className="lg:col-span-2">
          <EngagementAssistant showHistory={false} />
        </div>
      </div>
    </DashboardShell>
  );
}
