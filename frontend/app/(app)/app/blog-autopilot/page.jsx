'use client';

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Eye,
  FileText,
  Flame,
  GitBranch,
  Link2,
  Play,
  Radar,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  X,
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

const SOURCE_BADGE_MAP = {
  hackernews: {
    label: 'Hacker News',
    classes: 'border-orange-200 bg-orange-50 text-orange-700',
  },
  devto: {
    label: 'Dev.to',
    classes: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  },
  github: {
    label: 'GitHub Trending',
    classes: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  google_news: {
    label: 'Google News',
    classes: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  rss: {
    label: 'RSS',
    classes: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

function getSourceBadge(trend) {
  const sourceType = trend?.sourceType || 'rss';
  if (SOURCE_BADGE_MAP[sourceType]) {
    return SOURCE_BADGE_MAP[sourceType];
  }
  const srcLower = String(trend?.source || '').toLowerCase();
  if (srcLower.includes('hacker news')) return SOURCE_BADGE_MAP.hackernews;
  if (srcLower.includes('dev.to')) return SOURCE_BADGE_MAP.devto;
  if (srcLower.includes('github')) return SOURCE_BADGE_MAP.github;
  if (srcLower.includes('google news')) return SOURCE_BADGE_MAP.google_news;
  return SOURCE_BADGE_MAP.rss;
}

function toPercent(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const scaled = value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

function formatTrendMetrics(metrics = {}) {
  const pills = [];
  if (typeof metrics.points === 'number') {
    pills.push(`${metrics.points.toLocaleString()} pts`);
  }
  if (typeof metrics.reactions === 'number') {
    pills.push(`${metrics.reactions.toLocaleString()} reactions`);
  }
  if (typeof metrics.starsToday === 'number' && metrics.starsToday > 0) {
    pills.push(`+${metrics.starsToday.toLocaleString()} stars today`);
  } else if (typeof metrics.totalStars === 'number' && metrics.totalStars > 0) {
    pills.push(`${metrics.totalStars.toLocaleString()} stars`);
  }
  if (typeof metrics.comments === 'number') {
    pills.push(`${metrics.comments.toLocaleString()} comments`);
  }
  if (metrics.language) {
    pills.push(metrics.language);
  }
  return pills;
}

function ScoreMicroBar({ label, value, barClass }) {
  const pct = toPercent(value);
  return (
    <div className="min-w-[74px] flex-1">
      <div className="mb-0.5 flex items-center justify-between text-[10px] font-medium text-slate-500">
        <span>{label}</span>
        <span className="tabular-nums text-slate-700">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

const AUDIT_LABELS = {
  canonicalSlug: 'Canonical Slug',
  titleLength: 'Title Length',
  descriptionLength: 'Description Length',
  noH1InBody: 'No Duplicate H1',
  minH2Count: 'H2 Sections',
  hasComparisonTable: 'Comparison Table',
  hasCodeBlock: 'Code Block',
  minFaqCount: 'FAQ Count',
  noBannedCliches: 'Cliché Check',
};

export default function PersonalBlogAutopilotPage() {
  const [config, setConfig] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [verifyingRepo, setVerifyingRepo] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [publishingId, setPublishingId] = useState(null);
  const [runningDue, setRunningDue] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Trending Radar states
  const [trends, setTrends] = useState([]);
  const [trendSourceErrors, setTrendSourceErrors] = useState([]);
  const [discoveredAt, setDiscoveredAt] = useState(null);
  const [scanningTrends, setScanningTrends] = useState(false);
  const [hasScannedTrends, setHasScannedTrends] = useState(false);

  // Preview Modal states
  const [previewData, setPreviewData] = useState(null);
  const [showRawContractJson, setShowRawContractJson] = useState(false);

  // Form states
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [topicsInput, setTopicsInput] = useState('');
  const [topicPrompt, setTopicPrompt] = useState('');
  const [editingPost, setEditingPost] = useState(null);
  const topicInputRef = useRef(null);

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

  useEffect(() => {
    if (!previewData && !editingPost) return undefined;
    function onKeyDown(e) {
      if (e.key !== 'Escape') return;
      if (previewData && !generating) {
        setPreviewData(null);
        return;
      }
      if (editingPost) {
        setEditingPost(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewData, editingPost, generating]);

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

  async function handleDiscoverTrends() {
    setScanningTrends(true);
    setFeedback({ type: '', message: '' });
    try {
      const parsedTopics = topicsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await api.discoverPortfolioTrends({
        topics: parsedTopics.length > 0 ? parsedTopics : config?.topics,
      });
      setTrends(Array.isArray(res?.trends) ? res.trends : []);
      setTrendSourceErrors(Array.isArray(res?.sourceErrors) ? res.sourceErrors : []);
      setDiscoveredAt(res?.discoveredAt || new Date().toISOString());
      setHasScannedTrends(true);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to scan viral trends.' });
    } finally {
      setScanningTrends(false);
    }
  }

  function handleSelectTrendTopic(trend) {
    const selectedTitle = trend?.title || '';
    if (!selectedTitle) return;
    setTopicPrompt(selectedTitle);
    topicInputRef.current?.focus();
    topicInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function handleDryRunPreview() {
    setPreviewing(true);
    setFeedback({ type: '', message: '' });
    setShowRawContractJson(false);
    try {
      const res = await api.generatePortfolioBlog({
        topic: topicPrompt.trim() || undefined,
        dryRun: true,
      });
      setPreviewData(res);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Dry-run preview failed.' });
    } finally {
      setPreviewing(false);
    }
  }

  async function handleGenerate({ publishNow, topicOverride }) {
    setGenerating(true);
    setFeedback({ type: '', message: '' });
    try {
      const scheduledAt = publishNow ? null : new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const resolvedTopic =
        typeof topicOverride === 'string' && topicOverride.trim()
          ? topicOverride.trim()
          : topicPrompt.trim() || undefined;

      const res = await api.generatePortfolioBlog({
        topic: resolvedTopic,
        scheduledAt,
        publishNow,
      });
      setTopicPrompt('');
      setPreviewData(null);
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

  const previewEntry = previewData?.portfolioEntry || previewData?.item || null;
  const previewAudit = previewData?.seoAudit || null;
  const previewTakeaways =
    previewData?.portfolioEntry?.keyTakeaways || previewData?.item?.keyTakeaways || [];
  const previewFaqs = previewData?.portfolioEntry?.faq || previewData?.item?.faq || [];
  const previewCommitTopic = previewData?.item?.title || topicPrompt.trim() || undefined;

  return (
    <DashboardShell
      title="Personal Website Blog Autopilot"
      subtitle="Full autopilot: Live viral trend radar + Gemini SEO/GEO drafting + auto-commit to Portfolio-Website"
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
            type="button"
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
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label
              htmlFor="portfolio-topic-prompt"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Generate Portfolio Blog Article On Demand
            </label>
            <input
              id="portfolio-topic-prompt"
              ref={topicInputRef}
              type="text"
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="Optional topic (leave blank to auto-pick from fresh viral trend discovery)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0a66c2] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDryRunPreview}
              disabled={generating || previewing || loading}
              title="Run full trend discovery + Gemini draft + SEO/GEO audit without saving or pushing"
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              <Eye className={`h-3.5 w-3.5 ${previewing ? 'animate-pulse' : ''}`} />
              {previewing ? 'Previewing...' : 'Dry-Run Preview'}
            </button>
            <button
              type="button"
              onClick={() => handleGenerate({ publishNow: false })}
              disabled={generating || previewing || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#0a66c2]" />
              {generating ? 'Working...' : 'Generate & Schedule'}
            </button>
            <button
              type="button"
              onClick={() => handleGenerate({ publishNow: true })}
              disabled={generating || previewing || loading || !config?.hasGithubToken}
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

      {/* Live Trending Topics Radar Card */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Radar className="h-4 w-4 text-[#0a66c2]" />
              Live Trending Topics Radar
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Scans Hacker News, Dev.to, GitHub Trending, Google News, and engineering RSS feeds, ranked by Viral + GEO + Niche fit.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {discoveredAt && (
              <span className="text-[11px] text-slate-500">
                Scanned {new Date(discoveredAt).toLocaleTimeString()}
              </span>
            )}
            <button
              type="button"
              onClick={handleDiscoverTrends}
              disabled={scanningTrends || loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${scanningTrends ? 'animate-spin' : ''}`} />
              {scanningTrends ? 'Scanning...' : 'Scan Viral Trends'}
            </button>
          </div>
        </div>

        {trendSourceErrors.length > 0 && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Some sources returned partial or degraded results:</span>
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11px]">
              {trendSourceErrors.map((err, idx) => (
                <li key={`${err.source}-${idx}`}>
                  <span className="font-medium">{err.source}:</span> {err.error}
                </li>
              ))}
            </ul>
          </div>
        )}

        {!hasScannedTrends ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
            <p className="text-xs font-medium text-slate-700">
              Click &ldquo;Scan Viral Trends&rdquo; to inspect today&apos;s top engineering discussions before generating or dry-running.
            </p>
          </div>
        ) : trends.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center">
            <p className="text-xs font-medium text-slate-700">
              No fresh non-duplicate trending topics matched right now.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {trends.map((trend, idx) => {
              const badge = getSourceBadge(trend);
              const compositePct = toPercent(
                trend?.scoreBreakdown?.compositeScore ?? trend?.relevanceScore
              );
              const metricsPills = formatTrendMetrics(
                trend?.scoreBreakdown?.metrics || trend?.metrics
              );
              const isSelected = topicPrompt.trim() === trend.title;

              return (
                <article
                  key={`${trend.canonicalUrl || trend.sourceUrl || trend.title}-${idx}`}
                  className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                    isSelected
                      ? 'border-[#0a66c2] bg-blue-50/40'
                      : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                        {trend.corroborationCount > 1 && (
                          <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                            {trend.corroborationCount} sources
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                        <Flame className="h-3 w-3 text-amber-400" />
                        {compositePct}%
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold leading-snug text-slate-900">
                      {trend.title}
                    </h3>

                    {trend.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                        {trend.description}
                      </p>
                    )}

                    {/* Score breakdown micro-bars */}
                    {trend.scoreBreakdown && (
                      <div className="mt-3 flex flex-wrap gap-3 rounded-lg border border-slate-200/80 bg-white px-3 py-2">
                        <ScoreMicroBar
                          label="Viral"
                          value={trend.scoreBreakdown.viralScore}
                          barClass="bg-amber-500"
                        />
                        <ScoreMicroBar
                          label="GEO"
                          value={trend.scoreBreakdown.geoOpportunityScore}
                          barClass="bg-emerald-500"
                        />
                        <ScoreMicroBar
                          label="Niche"
                          value={trend.scoreBreakdown.nicheScore}
                          barClass="bg-[#0a66c2]"
                        />
                      </div>
                    )}

                    {/* Key metrics pills */}
                    {metricsPills.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {metricsPills.map((pill) => (
                          <span
                            key={pill}
                            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {pill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                    {trend.sourceUrl ? (
                      <a
                        href={trend.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#0a66c2]"
                      >
                        Source <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => handleSelectTrendTopic(trend)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isSelected
                          ? 'bg-[#0a66c2] text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:border-[#0a66c2] hover:text-[#0a66c2]'
                      }`}
                    >
                      {isSelected ? 'Selected Topic' : 'Use Topic'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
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
                Use &ldquo;Dry-Run Preview&rdquo; or &ldquo;Generate &amp; Publish Now&rdquo; above, or wait for Sunday&apos;s weekly cron.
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
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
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
                        {post.primaryKeyword && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                            <Tag className="h-2.5 w-2.5" />
                            {post.primaryKeyword}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{post.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{post.description}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="font-mono">/blog/{post.slug}</span>
                        {post.sourceUrl && (
                          <a
                            href={post.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-medium text-slate-600 hover:border-[#0a66c2] hover:text-[#0a66c2]"
                          >
                            <Link2 className="h-3 w-3" />
                            Trend Source
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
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

      {/* Dry-Run Preview Modal */}
      {previewData && previewEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dry-run-preview-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !generating) {
              setPreviewData(null);
            }
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    Dry-Run Preview · Zero Live Writes
                  </span>
                  {previewAudit && (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        previewAudit.passed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {previewAudit.passed ? 'SEO/GEO Audit Passed' : 'SEO/GEO Audit Needs Attention'}
                    </span>
                  )}
                  {previewEntry.category && (
                    <span className="text-xs font-medium text-slate-500">
                      {previewEntry.category} · {previewEntry.readingTimeMinutes || 5} min read
                    </span>
                  )}
                </div>
                <h3
                  id="dry-run-preview-title"
                  className="text-base font-bold text-slate-900 sm:text-lg"
                >
                  {previewEntry.title}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono">/blog/{previewEntry.slug}</span>
                  {previewEntry.primaryKeyword && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      <Tag className="h-3 w-3" />
                      {previewEntry.primaryKeyword}
                    </span>
                  )}
                  {previewData?.research?.sourceUrl && (
                    <a
                      href={previewData.research.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#0a66c2] hover:underline"
                    >
                      Grounded Source <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                disabled={generating}
                aria-label="Close preview modal"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {/* Meta Description & SEO/GEO Audit */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Meta Description ({String(previewEntry.description || '').length} chars)
                </p>
                <p className="mt-1 text-sm text-slate-700">{previewEntry.description}</p>

                {previewAudit && (
                  <div className="mt-4 border-t border-slate-200 pt-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800">
                        SEO / GEO Audit Checklist
                      </p>
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        Word Count: {previewAudit.wordCount ?? 0} words
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(previewAudit.checks || {}).map(([key, check]) => {
                        const isWarn = !check.passed && check.severity === 'warning';
                        const badgeClass = check.passed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : isWarn
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-red-200 bg-red-50 text-red-700';

                        return (
                          <span
                            key={key}
                            title={check.message}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${badgeClass}`}
                          >
                            {check.passed ? (
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                            ) : isWarn ? (
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                            ) : (
                              <XCircle className="h-3 w-3 shrink-0" />
                            )}
                            <span>{AUDIT_LABELS[key] || key}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Key Takeaways */}
              {previewTakeaways.length > 0 && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#0a66c2]">
                    Key Takeaways
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                    {previewTakeaways.map((takeaway, idx) => (
                      <li key={idx}>{takeaway}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Rendered Markdown Preview */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Rendered Markdown Preview
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRawContractJson((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    {showRawContractJson ? 'Hide posts.json Contract' : 'View posts.json Contract'}
                  </button>
                </div>

                {showRawContractJson && (
                  <pre className="mb-4 max-h-72 overflow-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
                    {JSON.stringify(previewData.portfolioEntry || previewEntry, null, 2)}
                  </pre>
                )}

                <div className="space-y-4 text-sm leading-relaxed text-slate-700 [&_a]:font-medium [&_a]:text-[#0a66c2] [&_a]:underline [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:mt-4 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-slate-900 [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:leading-relaxed [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3.5 [&_pre]:text-xs [&_pre]:text-slate-100 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_strong]:text-slate-900 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:rounded-lg [&_table]:border [&_table]:border-slate-200 [&_table]:text-left [&_table]:text-xs [&_td]:border-t [&_td]:border-slate-200 [&_td]:px-3 [&_td]:py-2 [&_th]:bg-slate-50 [&_th]:px-3 [&_th]:py-2 [&_th]:font-semibold [&_th]:text-slate-900 [&_ul]:list-disc [&_ul]:pl-5">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {previewEntry.bodyMd || ''}
                  </ReactMarkdown>
                </div>
              </div>

              {/* FAQ List */}
              {previewFaqs.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    FAQ Schema Preview ({previewFaqs.length})
                  </p>
                  <div className="space-y-3">
                    {previewFaqs.map((faqItem, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 bg-white p-3">
                        <p className="text-xs font-semibold text-slate-900">{faqItem.q}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{faqItem.a}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6">
              <div className="text-[11px] text-slate-500">
                {!config?.hasGithubToken
                  ? 'GitHub token not configured: you can schedule this draft or add a PAT in settings to publish live.'
                  : 'Committing from preview uses the exact previewed topic.'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewData(null)}
                  disabled={generating}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleGenerate({ publishNow: false, topicOverride: previewCommitTopic })
                  }
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Calendar className="h-3.5 w-3.5 text-[#0a66c2]" />
                  {generating ? 'Working...' : 'Schedule'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleGenerate({ publishNow: true, topicOverride: previewCommitTopic })
                  }
                  disabled={generating || !config?.hasGithubToken}
                  title={
                    !config?.hasGithubToken
                      ? 'Add your GitHub token in settings below to enable live publishing'
                      : 'Publish this topic to Portfolio-Website now'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#08529c] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {generating ? 'Publishing...' : 'Proceed to Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Article Editor Modal */}
      {editingPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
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
