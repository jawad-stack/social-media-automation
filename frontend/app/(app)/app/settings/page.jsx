'use client';

import { useEffect, useState } from 'react';
import { Bell, Check, ClipboardCopy, HeartPulse, MessageSquareReply } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

export default function SettingsPage() {
  const [health, setHealth] = useState(null);
  const [dbHealth, setDbHealth] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [brands, setBrands] = useState([]);
  const [engagements, setEngagements] = useState([]);

  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [commentText, setCommentText] = useState('');
  const [replyOptions, setReplyOptions] = useState([]);
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const [busy, setBusy] = useState(false);

  async function loadSettingsData() {
    const [h, db, n, b, eng] = await Promise.all([
      api.health(),
      api.healthDb().catch(() => ({ status: 'degraded' })),
      api.listNotifications(),
      api.listBrands(),
      api.listEngagements(),
    ]);
    setHealth(h);
    setDbHealth(db);
    setNotifications(n.items || []);
    setBrands(b.brands || []);
    setEngagements(eng.items || []);
    if (!selectedBrandId && b.brands?.length) {
      setSelectedBrandId(b.brands[0].id);
    }
  }

  useEffect(() => {
    loadSettingsData().catch(() => {});
  }, []);

  async function handleSuggestReply(e) {
    e.preventDefault();
    if (!commentText.trim() || !selectedBrandId) return;
    setBusy(true);
    try {
      const res = await api.suggestReply({
        brandId: selectedBrandId,
        authorName: authorName || undefined,
        commentText,
      });
      setReplyOptions(res.replyOptions || []);
      await loadSettingsData();
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardShell
      title="Settings, Health & Engagement Assistant"
      subtitle="System diagnostics, alerts, and policy-compliant manual comment reply assistant"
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
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <MessageSquareReply className="h-4 w-4 text-[#0a66c2]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Comment & Engagement Assistant (Manual Copy Workflow)
            </h2>
          </div>

          <form onSubmit={handleSuggestReply} className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Brand Voice</label>
              <select
                value={selectedBrandId}
                onChange={(e) => setSelectedBrandId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Commenter Name (optional)
              </label>
              <input
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g., Sarah Khan"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Paste LinkedIn Comment
              </label>
              <textarea
                rows={3}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Paste the comment from LinkedIn to draft brand-appropriate reply suggestions..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={busy || !commentText.trim()}
                className="rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-50"
              >
                {busy ? 'Drafting Replies...' : 'Generate Reply Suggestions'}
              </button>
            </div>
          </form>

          {replyOptions.length > 0 && (
            <div className="mt-4 space-y-2">
              {replyOptions.map((reply, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <p className="text-slate-800">{reply}</p>
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(reply);
                      setCopiedIdx(idx);
                      setTimeout(() => setCopiedIdx(-1), 2000);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100"
                  >
                    {copiedIdx === idx ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              ))}
            </div>
          )}

          {engagements.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="mb-2 text-xs font-semibold text-slate-700">Saved Reply History</h3>
              <div className="space-y-2">
                {engagements.slice(0, 5).map((item) => (
                  <div key={item.id} className="rounded-lg border border-slate-100 p-2.5 text-xs">
                    <p className="font-medium text-slate-800">
                      {item.authorName || 'LinkedIn Member'}: &ldquo;{item.commentText}&rdquo;
                    </p>
                    <p className="mt-1 text-slate-500">{item.contextSummary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
