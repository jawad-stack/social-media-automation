'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  GitBranch,
  Play,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { api } from '@/services/api';

const WEEKDAYS = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

const STATUS_BADGES = {
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
};

export default function PersonalBlogAutopilotPage() {
  const [config, setConfig] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [verifyingRepo, setVerifyingRepo] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [publishingId, setPublishingId] = useState(null);
  const [runningDue, setRunningDue] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Form states
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [topicsInput, setTopicsInput] = useState('');
  const [topicPrompt, setTopicPrompt] = useState('');
  const [editingPost, setEditingPost] = useState(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [cfgRes, postsRes] = await Promise.all([
        api.getBlogAutopilotConfig(),
        api.listPortfolioBlogs(),
      ]);
      setConfig(cfgRes.config);
      setTopicsInput((cfgRes.config?.topics || []).join(', '));
      setPosts(postsRes.items || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load blog autopilot data.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function togglePostingDay(dayNum) {
    if (!config) return;
    const current = config.postingDays || [];
    const exists = current.includes(dayNum);
    const next = exists ? current.filter((d) => d !== dayNum) : [...current, dayNum].sort();
    if (next.length === 0) return;
    setConfig({ ...config, postingDays: next });
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    setFeedback({ type: '', message: '' });
    try {
      const parsedTopics = topicsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        siteName: config.siteName,
        siteUrl: config.siteUrl,
        githubOwner: config.githubOwner,
        githubRepo: config.githubRepo,
        githubBranch: config.githubBranch,
        postsFilePath: config.postsFilePath,
        toneOfVoice: config.toneOfVoice,
        topics: parsedTopics.length > 0 ? parsedTopics : config.topics,
        postsPerWeek: Number(config.postsPerWeek),
        postingDays: config.postingDays,
        postingTime: config.postingTime,
        timezone: config.timezone,
        autoPublish: config.autoPublish,
        isEnabled: config.isEnabled,
        ...(githubTokenInput.trim() ? { githubToken: githubTokenInput.trim() } : {}),
      };

      const res = await api.updateBlogAutopilotConfig(payload);
      setConfig(res.config);
      setGithubTokenInput('');
      setFeedback({ type: 'success', message: 'Personal blog autopilot settings saved.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save configuration.' });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleVerifyRepo() {
    setVerifyingRepo(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await api.verifyBlogAutopilotRepo();
      setFeedback({
        type: res.repo.canPush ? 'success' : 'error',
        message: res.repo.canPush
          ? `Connected to ${res.repo.fullName} (branch ${config?.githubBranch || 'main'}) with write access.`
          : `Read-only access on ${res.repo.fullName}. Ensure your GitHub token has Contents: Read & Write permission.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'GitHub verification failed.' });
    } finally {
      setVerifyingRepo(false);
    }
  }

  async function handleGenerate({ publishNow }) {
    setGenerating(true);
    setFeedback({ type: '', message: '' });
    try {
      const scheduledAt = publishNow ? null : new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const res = await api.generatePortfolioBlog({
        topic: topicPrompt.trim() || undefined,
        scheduledAt,
        publishNow,
      });
      setTopicPrompt('');
      setFeedback({
        type: 'success',
        message: publishNow
          ? `Published "${res.item.title}" to GitHub! Vercel will rebuild ${config?.siteUrl}/blog/${res.item.slug} shortly.`
          : `Generated & scheduled "${res.item.title}".`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Blog generation failed.' });
    } finally {
      setGenerating(false);
    }
  }

  async function handlePublishNow(postId) {
    setPublishingId(postId);
    setFeedback({ type: '', message: '' });
    try {
      const res = await api.publishPortfolioBlogNow(postId);
      setFeedback({
        type: 'success',
        message: `Published "${res.item.title}" to ${config?.githubOwner}/${config?.githubRepo}. Live shortly at ${res.item.externalUrl}.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to push blog post to GitHub.' });
    } finally {
      setPublishingId(null);
    }
  }

  async function handleDeletePost(postId) {
    setFeedback({ type: '', message: '' });
    try {
      await api.deletePortfolioBlog(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setFeedback({ type: 'success', message: 'Blog entry deleted from queue.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete post.' });
    }
  }

  async function handleSavePostEdit(e) {
    e.preventDefault();
    if (!editingPost) return;
    try {
      await api.updatePortfolioBlog(editingPost.id, {
        title: editingPost.title,
        description: editingPost.description,
        bodyMd: editingPost.bodyMd,
        category: editingPost.category,
      });
      setEditingPost(null);
      setFeedback({ type: 'success', message: 'Blog article updated.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not update article.' });
    }
  }

  async function handleRunDueNow() {
    setRunningDue(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await api.runDuePortfolioBlogs();
      setFeedback({
        type: 'success',
        message: `Checked due blog posts: processed ${res.processedCount} item(s).`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Worker check failed.' });
    } finally {
      setRunningDue(false);
    }
  }

  const publishedCount = posts.filter((p) => p.status === 'published').length;
  const scheduledCount = posts.filter((p) => p.status === 'scheduled').length;

  return (
    <DashboardShell
      title="Personal Website Blog Autopilot"
      subtitle="Full autopilot: RSS research + Gemini drafting + auto-commit to jawad-stack/Portfolio-Website on Vercel"
      actions={
        <div className="flex flex-wrap gap-2">
          {config?.siteUrl && (
            <a
              href={`${config.siteUrl.replace(/\/$/, '')}/blog`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              View Live Blog <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            onClick={handleRunDueNow}
            disabled={runningDue}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningDue ? 'Checking...' : 'Run Due Worker'}
          </button>
        </div>
      }
    >
      {feedback.message && (
        <div
          className={`mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Summary Stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Autopilot Status</p>
          <p className="mt-1 text-lg font-semibold text-slate-900">
            {config?.isEnabled ? (config.autoPublish ? 'Full Autopilot' : 'Draft Only') : 'Paused'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">GitHub Target Repo</p>
          <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900">
            <GitBranch className="h-4 w-4 shrink-0 text-[#0a66c2]" />
            {config ? `${config.githubOwner}/${config.githubRepo}` : 'Loading...'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Published Articles</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600">{publishedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Scheduled Queue</p>
          <p className="mt-1 text-2xl font-semibold text-[#0a66c2]">{scheduledCount}</p>
        </div>
      </div>

      {/* Generate Now Box */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Generate Portfolio Blog Article On Demand
            </label>
            <input
              type="text"
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="Optional topic (leave blank to auto-pick from your tech pillars or RSS research)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0a66c2] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleGenerate({ publishNow: false })}
              disabled={generating || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#0a66c2]" />
              {generating ? 'Working...' : 'Generate & Schedule'}
            </button>
            <button
              type="button"
              onClick={() => handleGenerate({ publishNow: true })}
              disabled={generating || loading || !config?.hasGithubToken}
              title={
                !config?.hasGithubToken
                  ? 'Add your GitHub token in settings below first'
                  : 'Generate article and push immediately to Portfolio-Website'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#08529c] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {generating ? 'Working...' : 'Generate & Publish Now'}
            </button>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Settings Column */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-[#0a66c2]" />
            Autopilot &amp; GitHub Connection
          </h2>

          {loading || !config ? (
            <p className="text-sm text-slate-500">Loading settings...</p>
          ) : (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-800">Enable Weekly Blog Cron</p>
                  <p className="text-[11px] text-slate-500">Auto-drafts posts every Sunday</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.isEnabled}
                  onChange={(e) => setConfig({ ...config, isEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#0a66c2]"
                />
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-800">Full Autopilot Auto-Publish</p>
                  <p className="text-[11px] text-slate-500">
                    Automatically pushes scheduled posts to GitHub
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoPublish}
                  onChange={(e) => setConfig({ ...config, autoPublish: e.target.checked })}
                  className="h-4 w-4 accent-[#0a66c2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">GitHub Owner</label>
                  <input
                    type="text"
                    value={config.githubOwner}
                    onChange={(e) => setConfig({ ...config, githubOwner: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">GitHub Repo</label>
                  <input
                    type="text"
                    value={config.githubRepo}
                    onChange={(e) => setConfig({ ...config, githubRepo: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Branch</label>
                  <input
                    type="text"
                    value={config.githubBranch}
                    onChange={(e) => setConfig({ ...config, githubBranch: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Posts / Week</label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={config.postsPerWeek}
                    onChange={(e) => setConfig({ ...config, postsPerWeek: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Site Base URL</label>
                <input
                  type="url"
                  value={config.siteUrl}
                  onChange={(e) => setConfig({ ...config, siteUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Publishing Days ({config.postingTime} {config.timezone})
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map(({ day, label }) => {
                    const active = (config.postingDays || []).includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => togglePostingDay(day)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? 'bg-[#0a66c2] text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  GitHub Token ({config.hasGithubToken ? `Configured via ${config.tokenSource}` : 'Not Configured'})
                </label>
                <input
                  type="password"
                  value={githubTokenInput}
                  onChange={(e) => setGithubTokenInput(e.target.value)}
                  placeholder={
                    config.hasGithubToken
                      ? 'Leave blank to keep existing encrypted token'
                      : 'Paste GitHub Fine-Grained PAT (Contents: Read & Write)'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Engineering Topics (comma-separated)
                </label>
                <textarea
                  rows={2}
                  value={topicsInput}
                  onChange={(e) => setTopicsInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingConfig ? 'Saving...' : 'Save Settings'}
                </button>
                <button
                  type="button"
                  onClick={handleVerifyRepo}
                  disabled={verifyingRepo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${verifyingRepo ? 'animate-spin' : ''}`} />
                  Verify Repo
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Articles Queue Column */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-[#0a66c2]" />
              Portfolio Blog Queue &amp; Archive ({posts.length})
            </h2>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading articles...</p>
          ) : posts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No portfolio blog posts generated yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Click &ldquo;Generate &amp; Publish Now&rdquo; above or wait for Sunday&apos;s weekly cron.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <div
                  key={post.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                            STATUS_BADGES[post.status] || STATUS_BADGES.draft
                          }`}
                        >
                          {post.status}
                        </span>
                        {post.category && (
                          <span className="text-[11px] font-medium text-slate-500">
                            {post.category} · {post.readingTimeMinutes || 5} min
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{post.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{post.description}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="font-mono">/blog/{post.slug}</span>
                        {post.scheduledAt && post.status === 'scheduled' && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            Scheduled: {new Date(post.scheduledAt).toLocaleString()}
                          </span>
                        )}
                        {post.publishedAt && post.status === 'published' && (
                          <span>Published {new Date(post.publishedAt).toLocaleDateString()}</span>
                        )}
                      </div>
                      {post.lastError && (
                        <p className="mt-2 rounded bg-red-50 px-2 py-1 text-[11px] text-red-700">
                          {post.lastError}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {post.status === 'published' && post.externalUrl && (
                        <a
                          href={post.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Live <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {post.status !== 'published' && (
                        <button
                          type="button"
                          onClick={() => handlePublishNow(post.id)}
                          disabled={publishingId === post.id}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0a66c2] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#08529c] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          {publishingId === post.id ? 'Pushing...' : 'Publish'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingPost(post)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                      {post.status !== 'published' && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-red-600"
                          aria-label="Delete article"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Article Editor Modal */}
      {editingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSavePostEdit}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Edit Portfolio Blog Post</h3>
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Title</label>
                <input
                  type="text"
                  value={editingPost.title}
                  onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  SEO Meta Description
                </label>
                <textarea
                  rows={2}
                  value={editingPost.description}
                  onChange={(e) => setEditingPost({ ...editingPost, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Markdown Body
                </label>
                <textarea
                  rows={12}
                  value={editingPost.bodyMd}
                  onChange={(e) => setEditingPost({ ...editingPost, bodyMd: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#08529c]"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
