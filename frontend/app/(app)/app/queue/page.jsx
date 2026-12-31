'use client';

import { useEffect, useState } from 'react';
import { Check, ClipboardCopy, Download, Eye, Play, RotateCcw, XCircle } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import PostPreviewModal from '@/components/PostPreviewModal';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

export default function QueuePage() {
  const [jobs, setJobs] = useState([]);
  const [manualItems, setManualItems] = useState([]);
  const [postUrls, setPostUrls] = useState({});
  const [copiedId, setCopiedId] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);

  async function loadQueue() {
    const [qRes, mRes] = await Promise.all([api.listQueue(), api.manualQueue()]);
    setJobs(qRes.jobs || []);
    setManualItems(mRes.items || []);
  }

  useEffect(() => {
    loadQueue().catch(() => {});
  }, []);

  async function handleRunNow() {
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await api.runQueueNow();
      setStatusMsg(`Worker executed: processed ${res.processedCount} due job(s).`);
      await loadQueue();
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(item) {
    await navigator.clipboard.writeText(item.copyReadyText || item.body);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(''), 2000);
  }

  async function handleMarkPublished(contentId) {
    try {
      await api.markPublished(contentId, {
        externalPostUrl: postUrls[contentId] || '',
      });
      setStatusMsg('Marked post as manually published.');
      await loadQueue();
    } catch (err) {
      setStatusMsg(err.message);
    }
  }

  return (
    <DashboardShell
      title="Publishing Queue"
      subtitle="Automated worker jobs and manual copy-ready queue for Hawkative Solutions"
      actions={
        <button
          onClick={handleRunNow}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" />
          {busy ? 'Running Worker...' : 'Run Due Jobs Now'}
        </button>
      }
    >
      {statusMsg && (
        <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          {statusMsg}
        </div>
      )}

      {/* Manual Publishing Queue */}
      <section className="mb-6 rounded-xl border border-amber-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">
          Pending Manual Publishing ({manualItems.length})
        </h2>
        {manualItems.length === 0 ? (
          <p className="text-sm text-slate-500">
            No posts awaiting manual publishing right now.
          </p>
        ) : (
          <div className="space-y-4">
            {manualItems.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {item.brand?.name} · Due {formatDateTime(item.scheduledAt)}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 font-sans text-xs text-slate-800">
                  {item.copyReadyText}
                </pre>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setPreviewItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0a66c2] hover:bg-blue-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview Look
                  </button>

                  <button
                    onClick={() => handleCopy(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                  >
                    {copiedId === item.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === item.id ? 'Copied' : 'Copy Ready Post'}
                  </button>

                  {item.mediaAsset && (
                    <a
                      href={api.mediaFileUrl(item.id, true)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download {item.mediaAsset.assetType === 'CAROUSEL_PDF' ? 'PDF Carousel' : 'Image'}
                    </a>
                  )}

                  <input
                    value={postUrls[item.id] || ''}
                    onChange={(e) =>
                      setPostUrls((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Optional LinkedIn post URL after posting"
                    className="min-w-[240px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />

                  <button
                    onClick={() => handleMarkPublished(item.id)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    Mark as Published
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Automated Job Queue */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">All Publishing Jobs</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Post</th>
                <th className="py-2 pr-4 font-medium">Brand</th>
                <th className="py-2 pr-4 font-medium">Scheduled</th>
                <th className="py-2 pr-4 font-medium">Attempts</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {job.content?.title}
                    {job.lastError && (
                      <p className="mt-0.5 text-[11px] font-normal text-rose-600">
                        {job.lastError}
                      </p>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">
                    {job.content?.brand?.name} ·{' '}
                    <span className="font-medium text-slate-800">
                      {job.socialAccount?.platform || job.content?.targetPlatform || 'LINKEDIN'}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{formatDateTime(job.scheduledAt)}</td>
                  <td className="py-3 pr-4 text-slate-600">
                    {job.attempts} / {job.maxAttempts}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={job.status} />
                  </td>
                  <td className="py-3">
                    <div className="flex items-center gap-2">
                      {job.content?.id && (
                        <button
                          onClick={() =>
                            setPreviewItem({
                              ...job.content,
                              socialAccount: job.socialAccount || job.content.socialAccount,
                              scheduledAt: job.scheduledAt,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[#0a66c2] hover:bg-blue-50"
                        >
                          <Eye className="h-3 w-3" /> Preview
                        </button>
                      )}
                      {(job.status === 'FAILED' || job.status === 'MANUAL_REQUIRED') && (
                        <button
                          onClick={async () => {
                            await api.retryJob(job.id);
                            loadQueue();
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3 w-3" /> Retry
                        </button>
                      )}
                      {job.status === 'PENDING' && (
                        <button
                          onClick={async () => {
                            await api.cancelJob(job.id);
                            loadQueue();
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-rose-600 hover:bg-rose-50"
                        >
                          <XCircle className="h-3 w-3" /> Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {previewItem && (
        <PostPreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
      )}
    </DashboardShell>
  );
}
