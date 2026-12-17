'use client';

import { useEffect, useState } from 'react';
import DashboardShell from '@/components/DashboardShell';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

export default function LogsPage() {
  const [logs, setLogs] = useState([]);
  const [level, setLevel] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadLogs(selectedLevel = level) {
    setLoading(true);
    try {
      const res = await api.listLogs({ level: selectedLevel || undefined, limit: 100 });
      setLogs(res.items || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs('');
  }, []);

  return (
    <DashboardShell
      title="Activity Logs"
      subtitle="Structured audit trail of AI generation, OAuth events, scheduler runs, and publishing outcomes"
      actions={
        <select
          value={level}
          onChange={(e) => {
            setLevel(e.target.value);
            loadLogs(e.target.value);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
        >
          <option value="">All Levels</option>
          <option value="INFO">INFO</option>
          <option value="WARN">WARN</option>
          <option value="ERROR">ERROR</option>
        </select>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        {loading ? (
          <p className="text-sm text-slate-500">Loading activity logs...</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-slate-500">No matching activity logs.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((log) => (
              <div key={log.id} className="py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        log.level === 'ERROR'
                          ? 'bg-rose-50 text-rose-700'
                          : log.level === 'WARN'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {log.level}
                    </span>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <span className="text-slate-500">
                      {log.entityType}
                      {log.entityId ? ` · ${log.entityId}` : ''}
                    </span>
                  </div>
                  <span className="text-slate-400">{formatDateTime(log.createdAt)}</span>
                </div>
                {log.metadata && (
                  <pre className="mt-1.5 overflow-x-auto rounded bg-slate-50 p-2 text-[11px] text-slate-600">
                    {JSON.stringify(log.metadata)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
