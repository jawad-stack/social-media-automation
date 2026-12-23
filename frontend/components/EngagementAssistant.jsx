'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  MessageSquareReply,
  XCircle,
} from 'lucide-react';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

const STATUS_STYLES = {
  PENDING_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  COPIED: 'bg-blue-50 text-[#0a66c2] border-blue-200',
  REPLIED_MANUALLY: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DISMISSED: 'bg-slate-100 text-slate-600 border-slate-200',
};

const CONTEXT_MODES = {
  POST: 'POST',
  CUSTOM: 'CUSTOM',
  BRAND_ONLY: 'BRAND_ONLY',
};

export default function EngagementAssistant({
  initialContentId = '',
  showHistory = true,
  maxHistoryItems = 30,
}) {
  const [brands, setBrands] = useState([]);
  const [posts, setPosts] = useState([]);
  const [engagements, setEngagements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [contextMode, setContextMode] = useState(
    initialContentId ? CONTEXT_MODES.POST : CONTEXT_MODES.POST
  );
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedContentId, setSelectedContentId] = useState(initialContentId || '');
  const [postFilter, setPostFilter] = useState('');
  const [customPostContext, setCustomPostContext] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [commentText, setCommentText] = useState('');

  const [latestEngagementId, setLatestEngagementId] = useState('');
  const [replyOptions, setReplyOptions] = useState([]);
  const [copiedKey, setCopiedKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('ALL');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [brandRes, contentRes, engRes] = await Promise.all([
        api.listBrands(),
        api.listContent({ limit: 100 }),
        api.listEngagements(),
      ]);
      const loadedBrands = brandRes.brands || [];
      const loadedPosts = contentRes.items || [];

      setBrands(loadedBrands);
      setPosts(loadedPosts);
      setEngagements(engRes.items || []);

      if (initialContentId) {
        const matched = loadedPosts.find((p) => p.id === initialContentId);
        if (matched) {
          setSelectedContentId(matched.id);
          setSelectedBrandId(matched.brandId);
        }
      } else if (!selectedBrandId && loadedBrands.length > 0) {
        setSelectedBrandId(loadedBrands[0].id);
      }
    } catch (err) {
      setError(err.message || 'Failed to load engagement assistant data.');
    } finally {
      setLoading(false);
    }
  }, [initialContentId, selectedBrandId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sortedPosts = useMemo(() => {
    const rank = {
      PUBLISHED: 0,
      SCHEDULED: 1,
      PENDING_MANUAL: 2,
      DRAFT: 3,
    };
    const q = postFilter.trim().toLowerCase();
    return [...posts]
      .filter((p) => {
        if (!q) return true;
        return (
          p.title?.toLowerCase().includes(q) ||
          p.body?.toLowerCase().includes(q) ||
          p.brand?.name?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
  }, [posts, postFilter]);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedContentId) || null,
    [posts, selectedContentId]
  );

  function handleSelectPost(id) {
    setSelectedContentId(id);
    const match = posts.find((p) => p.id === id);
    if (match?.brandId) {
      setSelectedBrandId(match.brandId);
    }
  }

  async function handleGenerate(e) {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (contextMode === CONTEXT_MODES.POST && !selectedContentId && !selectedBrandId) return;

    setBusy(true);
    setError('');
    try {
      const payload = {
        brandId: selectedBrandId || undefined,
        contentId: contextMode === CONTEXT_MODES.POST && selectedContentId ? selectedContentId : undefined,
        customPostContext:
          contextMode === CONTEXT_MODES.CUSTOM && customPostContext.trim()
            ? customPostContext.trim()
            : undefined,
        authorName: authorName.trim() || undefined,
        commentText: commentText.trim(),
      };
      const res = await api.suggestReply(payload);
      setReplyOptions(res.replyOptions || []);
      setLatestEngagementId(res.engagement?.id || '');
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not draft comment replies.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyReply(text, key, engagementId, markAs = 'COPIED') {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
    if (engagementId && markAs) {
      try {
        await api.updateEngagementStatus(engagementId, markAs);
        await loadData();
      } catch {
        // Clipboard succeeded; ignore silent status failure
      }
    }
  }

  async function handleUpdateStatus(id, status) {
    setError('');
    try {
      await api.updateEngagementStatus(id, status);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update status.');
    }
  }

  const filteredHistory = useMemo(() => {
    const items =
      historyFilter === 'ALL'
        ? engagements
        : engagements.filter((item) => item.status === historyFilter);
    return items.slice(0, maxHistoryItems);
  }, [engagements, historyFilter, maxHistoryItems]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareReply className="h-4 w-4 text-[#0a66c2]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Draft Post-Aware LinkedIn Comment Replies
            </h2>
          </div>
          {!showHistory && (
            <Link
              href="/app/engagement"
              className="text-xs font-medium text-[#0a66c2] hover:underline"
            >
              Open Full Engagement Workspace →
            </Link>
          )}
        </div>

        <p className="mb-4 text-xs text-slate-600">
          LinkedIn prohibits automated comment bots. Paste any comment below and attach the
          relevant post so Gemini drafts two grounded, brand-aligned replies ready to copy.
        </p>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleGenerate} className="space-y-4">
          {/* Context Mode Selector */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700">Post Context</span>
            <div className="inline-flex flex-wrap gap-2">
              {[
                { id: CONTEXT_MODES.POST, label: 'Select Saved Post' },
                { id: CONTEXT_MODES.CUSTOM, label: 'Paste External Post Text' },
                { id: CONTEXT_MODES.BRAND_ONLY, label: 'Brand Voice Only' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setContextMode(tab.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    contextMode === tab.id
                      ? 'border-[#0a66c2] bg-blue-50 text-[#0a66c2]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {contextMode === CONTEXT_MODES.POST && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={postFilter}
                  onChange={(e) => setPostFilter(e.target.value)}
                  placeholder="Filter posts by title or topic..."
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <select
                  value={selectedContentId}
                  onChange={(e) => handleSelectPost(e.target.value)}
                  disabled={loading}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                >
                  <option value="">-- Choose a specific post ({sortedPosts.length}) --</option>
                  {sortedPosts.map((post) => (
                    <option key={post.id} value={post.id}>
                      [{post.status}] {post.brand?.name ? `${post.brand.name} — ` : ''}
                      {post.title}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPost && (
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
                  <div className="mb-1 flex items-center justify-between gap-2 font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[#0a66c2]" />
                      {selectedPost.title}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                      {selectedPost.status}
                    </span>
                  </div>
                  <p className="line-clamp-3 whitespace-pre-wrap text-slate-600">
                    {selectedPost.hook ? `${selectedPost.hook}\n` : ''}
                    {selectedPost.body}
                  </p>
                </div>
              )}
            </div>
          )}

          {contextMode === CONTEXT_MODES.CUSTOM && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Paste Original Post Text (for posts written directly on LinkedIn)
              </label>
              <textarea
                rows={4}
                maxLength={3500}
                value={customPostContext}
                onChange={(e) => setCustomPostContext(e.target.value)}
                placeholder="Paste the post content so the AI understands what the commenter is responding to..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
              />
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Brand Voice</label>
              <select
                value={selectedBrandId}
                onChange={(e) => setSelectedBrandId(e.target.value)}
                disabled={contextMode === CONTEXT_MODES.POST && Boolean(selectedPost)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100"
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
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Paste LinkedIn Comment
            </label>
            <textarea
              rows={3}
              required
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Paste the comment from LinkedIn to generate replies tailored to that post..."
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={
              busy ||
              !commentText.trim() ||
              (contextMode === CONTEXT_MODES.POST && !selectedContentId && !selectedBrandId)
            }
            className="rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-50"
          >
            {busy ? 'Drafting Replies…' : 'Generate Reply Suggestions'}
          </button>
        </form>

        {replyOptions.length > 0 && (
          <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-800">Suggested Replies</h3>
            {replyOptions.map((reply, idx) => {
              const key = `new-${idx}`;
              return (
                <div
                  key={key}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:flex-row sm:items-start"
                >
                  <p className="whitespace-pre-wrap text-slate-800">{reply}</p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyReply(reply, key, latestEngagementId, 'COPIED')}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {copiedKey === key ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <ClipboardCopy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === key ? 'Copied' : 'Copy'}
                    </button>
                    {latestEngagementId && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyReply(reply, `${key}-done`, latestEngagementId, 'REPLIED_MANUALLY')
                        }
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Copy &amp; Mark Replied
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {showHistory && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Saved Comment &amp; Reply History ({filteredHistory.length})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'ALL', label: 'All' },
                { id: 'PENDING_REVIEW', label: 'Pending' },
                { id: 'COPIED', label: 'Copied' },
                { id: 'REPLIED_MANUALLY', label: 'Replied' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryFilter(f.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    historyFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <p className="text-xs text-slate-500">No saved comment replies in this view yet.</p>
          ) : (
            <div className="space-y-3">
              {filteredHistory.map((item) => {
                const options = (item.suggestedReply || '')
                  .split(/\n\n---\n\n/)
                  .map((s) => s.trim())
                  .filter(Boolean);
                const badgeClass =
                  STATUS_STYLES[item.status] || 'bg-slate-100 text-slate-600 border-slate-200';

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {item.authorName || 'LinkedIn Member'}
                          {item.content?.title && (
                            <span className="ml-2 font-normal text-[#0a66c2]">
                              on &ldquo;{item.content.title}&rdquo;
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatDateTime(item.capturedAt)}
                        </p>
                      </div>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}>
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5 text-slate-800">
                      &ldquo;{item.commentText}&rdquo;
                    </p>
                    {item.contextSummary && (
                      <p className="mt-1.5 text-[11px] text-slate-500">{item.contextSummary}</p>
                    )}

                    {options.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {options.map((opt, idx) => {
                          const key = `hist-${item.id}-${idx}`;
                          return (
                            <div
                              key={key}
                              className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
                            >
                              <p className="whitespace-pre-wrap text-slate-700">{opt}</p>
                              <button
                                type="button"
                                onClick={() => handleCopyReply(opt, key, item.id, 'COPIED')}
                                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {copiedKey === key ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <ClipboardCopy className="h-3 w-3" />
                                )}
                                Copy
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {item.status !== 'REPLIED_MANUALLY' && item.status !== 'DISMISSED' && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(item.id, 'REPLIED_MANUALLY')}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Mark Replied
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(item.id, 'DISMISSED')}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                        >
                          <XCircle className="h-3 w-3" />
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
