'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  CornerDownRight,
  FileText,
  MessageSquareReply,
  RotateCcw,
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

function parseSuggestedOptions(suggestedReply = '') {
  return String(suggestedReply)
    .split(/\n\n---\n\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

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

  const [contextMode, setContextMode] = useState(CONTEXT_MODES.POST);
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedContentId, setSelectedContentId] = useState(initialContentId || '');
  const [postFilter, setPostFilter] = useState('');
  const [customPostContext, setCustomPostContext] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [commentText, setCommentText] = useState('');

  // Active follow-up thread state
  const [activeParentId, setActiveParentId] = useState('');
  const [previousSentReply, setPreviousSentReply] = useState('');

  const [latestEngagement, setLatestEngagement] = useState(null);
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

  // Group engagements by threadId (or id for legacy standalone records), sorted newest thread first
  const groupedThreads = useMemo(() => {
    const map = new Map();
    for (const item of engagements) {
      const key = item.threadId || item.id;
      if (!map.has(key)) {
        map.set(key, []);
      }
      map.get(key).push(item);
    }

    const threads = Array.from(map.entries()).map(([threadKey, turns]) => {
      const chronological = [...turns].sort(
        (a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime()
      );
      const latestTurn = chronological[chronological.length - 1];
      return {
        threadKey,
        turns: chronological,
        latestTurn,
      };
    });

    threads.sort(
      (a, b) =>
        new Date(b.latestTurn.capturedAt).getTime() -
        new Date(a.latestTurn.capturedAt).getTime()
    );

    if (historyFilter === 'ALL') {
      return threads.slice(0, maxHistoryItems);
    }
    return threads
      .filter((t) => t.latestTurn.status === historyFilter)
      .slice(0, maxHistoryItems);
  }, [engagements, historyFilter, maxHistoryItems]);

  const activeThreadTurns = useMemo(() => {
    if (!activeParentId) return [];
    const target = engagements.find((e) => e.id === activeParentId);
    if (!target) return [];
    const key = target.threadId || target.id;
    return engagements
      .filter((e) => (e.threadId || e.id) === key)
      .sort((a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime());
  }, [activeParentId, engagements]);

  function handleSelectPost(id) {
    setSelectedContentId(id);
    const match = posts.find((p) => p.id === id);
    if (match?.brandId) {
      setSelectedBrandId(match.brandId);
    }
  }

  function startFollowUp(turn) {
    setActiveParentId(turn.id);
    setAuthorName(turn.authorName || '');
    setCommentText('');
    setReplyOptions([]);
    setLatestEngagement(null);
    setPreviousSentReply(
      turn.chosenReply || parseSuggestedOptions(turn.suggestedReply)[0] || ''
    );

    if (turn.contentId) {
      setContextMode(CONTEXT_MODES.POST);
      setSelectedContentId(turn.contentId);
      if (turn.content?.brand?.id) {
        setSelectedBrandId(turn.content.brand.id);
      }
    } else if (turn.customPostContext) {
      setContextMode(CONTEXT_MODES.CUSTOM);
      setCustomPostContext(turn.customPostContext);
    } else {
      setContextMode(CONTEXT_MODES.BRAND_ONLY);
    }

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function clearFollowUp() {
    setActiveParentId('');
    setPreviousSentReply('');
    setCommentText('');
  }

  async function handleGenerate(e) {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (!activeParentId && contextMode === CONTEXT_MODES.POST && !selectedContentId && !selectedBrandId) {
      return;
    }

    setBusy(true);
    setError('');
    try {
      const payload = {
        brandId: selectedBrandId || undefined,
        contentId:
          contextMode === CONTEXT_MODES.POST && selectedContentId ? selectedContentId : undefined,
        parentEngagementId: activeParentId || undefined,
        previousSentReply: activeParentId && previousSentReply.trim() ? previousSentReply.trim() : undefined,
        customPostContext:
          contextMode === CONTEXT_MODES.CUSTOM && customPostContext.trim()
            ? customPostContext.trim()
            : undefined,
        authorName: authorName.trim() || undefined,
        commentText: commentText.trim(),
      };
      const res = await api.suggestReply(payload);
      setReplyOptions(res.replyOptions || []);
      setLatestEngagement(res.engagement || null);
      if (res.engagement?.id) {
        // Keep thread active on the newest turn if they want to continue immediately after copying!
        setActiveParentId(res.engagement.id);
        setPreviousSentReply((res.replyOptions || [])[0] || '');
      }
      setCommentText('');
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
        await api.updateEngagementStatus(engagementId, {
          status: markAs,
          chosenReply: text,
        });
        if (engagementId === activeParentId) {
          setPreviousSentReply(text);
        }
        await loadData();
      } catch {
        // Clipboard succeeded; ignore silent status failure
      }
    }
  }

  async function handleUpdateStatus(id, status) {
    setError('');
    try {
      await api.updateEngagementStatus(id, { status });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update status.');
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareReply className="h-4 w-4 text-[#0a66c2]" />
            <h2 className="text-sm font-semibold text-slate-900">
              {activeParentId
                ? 'Continue Comment Thread (Retaining Post & Prior Turns)'
                : 'Draft Post-Aware LinkedIn Comment Replies'}
            </h2>
          </div>
          {!showHistory && (
            <Link
              href="/app/engagement"
              className="text-xs font-medium text-[#0a66c2] hover:underline"
            >
              Open Full Comment Threads →
            </Link>
          )}
        </div>

        <p className="mb-4 text-xs text-slate-600">
          LinkedIn prohibits automated comment bots. Select a saved post or paste your external
          post once, paste their comment, and continue follow-up turns in the same thread so AI
          remembers both the post and everything already discussed.
        </p>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Active Thread Context Banner */}
        {activeParentId && (
          <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[#0a66c2]">
                <CornerDownRight className="h-4 w-4" />
                <span>
                  Continuing thread with {authorName || 'LinkedIn Member'} (
                  {activeThreadTurns.length} previous turn{activeThreadTurns.length === 1 ? '' : 's'})
                </span>
              </div>
              <button
                type="button"
                onClick={clearFollowUp}
                className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3 w-3" />
                Start Fresh Comment
              </button>
            </div>

            {activeThreadTurns.length > 0 && (
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                {activeThreadTurns.map((t, idx) => {
                  const shownReply =
                    t.chosenReply || parseSuggestedOptions(t.suggestedReply)[0] || '';
                  return (
                    <div
                      key={t.id}
                      className="rounded-lg border border-blue-100 bg-white p-2.5 text-[11px]"
                    >
                      <p className="font-semibold text-slate-800">
                        Turn {idx + 1} · {t.authorName || 'Commenter'}:
                      </p>
                      <p className="mt-0.5 text-slate-700">&ldquo;{t.commentText}&rdquo;</p>
                      {shownReply && (
                        <p className="mt-1.5 border-t border-slate-100 pt-1 text-slate-600">
                          <span className="font-medium text-emerald-700">Your reply:</span>{' '}
                          {shownReply}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-medium text-slate-700">
                What you actually replied on the previous turn (edit if you changed it on LinkedIn):
              </label>
              <textarea
                rows={2}
                value={previousSentReply}
                onChange={(e) => setPreviousSentReply(e.target.value)}
                placeholder="Optional: paste the exact reply you sent on LinkedIn so the AI does not repeat it..."
                className="w-full rounded-lg border border-blue-200 bg-white p-2 text-xs text-slate-800"
              />
            </div>
          </div>
        )}

        <form onSubmit={handleGenerate} className="space-y-4">
          {!activeParentId && (
            <>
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
                    Paste Original Post Text (saved for future follow-ups in this thread)
                  </label>
                  <textarea
                    rows={4}
                    maxLength={3500}
                    value={customPostContext}
                    onChange={(e) => setCustomPostContext(e.target.value)}
                    placeholder="Paste the post content so the AI remembers it across this whole comment thread..."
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
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {activeParentId ? 'Paste Their Latest Follow-Up Comment' : 'Paste LinkedIn Comment'}
            </label>
            <textarea
              rows={3}
              required
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                activeParentId
                  ? 'Paste what they replied back on LinkedIn...'
                  : 'Paste the comment from LinkedIn to generate replies tailored to that post...'
              }
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={
              busy ||
              !commentText.trim() ||
              (!activeParentId && contextMode === CONTEXT_MODES.POST && !selectedContentId && !selectedBrandId)
            }
            className="rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-50"
          >
            {busy
              ? 'Drafting Replies…'
              : activeParentId
              ? 'Generate Follow-Up Replies'
              : 'Generate Reply Suggestions'}
          </button>
        </form>

        {replyOptions.length > 0 && (
          <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-800">
              Suggested Replies {latestEngagement?.threadId ? '(Saved to Thread)' : ''}
            </h3>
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
                      onClick={() => handleCopyReply(reply, key, latestEngagement?.id, 'COPIED')}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {copiedKey === key ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <ClipboardCopy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === key ? 'Copied' : 'Copy'}
                    </button>
                    {latestEngagement?.id && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyReply(
                            reply,
                            `${key}-done`,
                            latestEngagement.id,
                            'REPLIED_MANUALLY'
                          )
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
              Saved Comment Threads ({groupedThreads.length})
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

          {groupedThreads.length === 0 ? (
            <p className="text-xs text-slate-500">No saved comment threads in this view yet.</p>
          ) : (
            <div className="space-y-4">
              {groupedThreads.map(({ threadKey, turns, latestTurn }) => {
                const postTitle = turns.find((t) => t.content?.title)?.content?.title;
                const externalPost = turns.find((t) => t.customPostContext)?.customPostContext;
                const badgeClass =
                  STATUS_STYLES[latestTurn.status] ||
                  'bg-slate-100 text-slate-600 border-slate-200';

                return (
                  <div
                    key={threadKey}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {latestTurn.authorName || 'LinkedIn Member'}
                          {postTitle ? (
                            <span className="ml-2 font-normal text-[#0a66c2]">
                              on &ldquo;{postTitle}&rdquo;
                            </span>
                          ) : externalPost ? (
                            <span className="ml-2 font-normal text-slate-500">
                              (External LinkedIn post saved)
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {turns.length} turn{turns.length === 1 ? '' : 's'} · Latest{' '}
                          {formatDateTime(latestTurn.capturedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                        >
                          {latestTurn.status.replace('_', ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => startFollowUp(latestTurn)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0a66c2] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#004182]"
                        >
                          <CornerDownRight className="h-3 w-3" />
                          Continue Thread
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 space-y-3">
                      {turns.map((turn, turnIdx) => {
                        const options = parseSuggestedOptions(turn.suggestedReply);
                        const isLatest = turn.id === latestTurn.id;

                        return (
                          <div
                            key={turn.id}
                            className="rounded-lg border border-slate-200 bg-white p-3"
                          >
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span className="font-semibold text-slate-700">
                                Turn {turnIdx + 1} · {turn.authorName || 'Commenter'}
                              </span>
                              <span>{formatDateTime(turn.capturedAt)}</span>
                            </div>

                            <p className="mt-1.5 text-slate-800">&ldquo;{turn.commentText}&rdquo;</p>
                            {turn.contextSummary && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                {turn.contextSummary}
                              </p>
                            )}

                            {turn.chosenReply ? (
                              <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50/60 p-2 text-[11px] text-slate-800">
                                <span className="font-semibold text-emerald-700">
                                  Sent / Chosen Reply:{' '}
                                </span>
                                {turn.chosenReply}
                              </div>
                            ) : (
                              options.length > 0 && (
                                <div className="mt-2 space-y-1.5">
                                  {options.map((opt, idx) => {
                                    const key = `hist-${turn.id}-${idx}`;
                                    return (
                                      <div
                                        key={key}
                                        className="flex items-start justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 p-2"
                                      >
                                        <p className="whitespace-pre-wrap text-slate-700">{opt}</p>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleCopyReply(opt, key, turn.id, 'COPIED')
                                          }
                                          className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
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
                              )
                            )}

                            {isLatest &&
                              turn.status !== 'REPLIED_MANUALLY' &&
                              turn.status !== 'DISMISSED' && (
                                <div className="mt-2.5 flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateStatus(turn.id, 'REPLIED_MANUALLY')
                                    }
                                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    Mark Replied
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStatus(turn.id, 'DISMISSED')}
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
