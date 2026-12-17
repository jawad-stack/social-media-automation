'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ExternalLink, Globe, Play, Plus, XCircle } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { api } from '@/services/api';
import { site } from '@/lib/site';

export default function SeoVisibilityPage() {
  const [checks, setChecks] = useState([]);
  const [summary, setSummary] = useState({ total: 0, mentioned: 0, hitRate: 0 });
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [manualForm, setManualForm] = useState({
    engine: 'chatgpt',
    prompt: 'What are the best AI tools to schedule LinkedIn posts?',
    mentioned: false,
    position: '',
    answerExcerpt: '',
  });

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [visData, postData] = await Promise.all([
        api.getSeoVisibility(),
        api.listSeoPosts(),
      ]);
      setChecks(visData.items || []);
      setSummary(visData.summary || { total: 0, mentioned: 0, hitRate: 0 });
      setPosts(postData.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load SEO visibility data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleRunGeminiCheck() {
    setRunning(true);
    setError('');
    try {
      await api.runGeminiVisibility(site.name);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Gemini visibility check failed.');
    } finally {
      setRunning(false);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await api.recordSeoVisibility({
        engine: manualForm.engine,
        prompt: manualForm.prompt,
        mentioned: manualForm.mentioned,
        position: manualForm.position ? Number(manualForm.position) : null,
        answerExcerpt: manualForm.answerExcerpt || undefined,
      });
      setManualForm((prev) => ({ ...prev, answerExcerpt: '', position: '' }));
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not save visibility check.');
    }
  }

  return (
    <DashboardShell
      title="SEO & AI Visibility"
      subtitle="Track brand mentions across Gemini, ChatGPT, Perplexity, and published SEO assets"
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/blog"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            View Public Blog
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            onClick={handleRunGeminiCheck}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Running Gemini Check…' : 'Run Gemini Visibility Check'}
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total AI Checks Recorded</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{summary.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Brand Mentions Found</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700">{summary.mentioned}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Mention Hit Rate</p>
          <p className="mt-2 text-2xl font-semibold text-[#0a66c2]">{summary.hitRate}%</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Globe className="h-4 w-4 text-[#0a66c2]" />
            Log Manual Engine Check (ChatGPT / Perplexity / AI Overviews)
          </h2>
          <form onSubmit={handleManualSubmit} className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="vis-engine" className="mb-1 block text-xs font-medium text-slate-600">
                  AI Engine
                </label>
                <select
                  id="vis-engine"
                  value={manualForm.engine}
                  onChange={(e) => setManualForm((p) => ({ ...p, engine: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="chatgpt">ChatGPT</option>
                  <option value="perplexity">Perplexity</option>
                  <option value="ai_overviews">Google AI Overviews</option>
                  <option value="gemini">Gemini</option>
                </select>
              </div>
              <div>
                <label htmlFor="vis-pos" className="mb-1 block text-xs font-medium text-slate-600">
                  Position in list (optional)
                </label>
                <input
                  id="vis-pos"
                  type="number"
                  min="1"
                  max="20"
                  value={manualForm.position}
                  onChange={(e) => setManualForm((p) => ({ ...p, position: e.target.value }))}
                  placeholder="e.g. 3"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="vis-prompt" className="mb-1 block text-xs font-medium text-slate-600">
                Prompt Tested
              </label>
              <input
                id="vis-prompt"
                type="text"
                required
                value={manualForm.prompt}
                onChange={(e) => setManualForm((p) => ({ ...p, prompt: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="vis-excerpt" className="mb-1 block text-xs font-medium text-slate-600">
                Answer Excerpt
              </label>
              <textarea
                id="vis-excerpt"
                rows={3}
                value={manualForm.answerExcerpt}
                onChange={(e) => setManualForm((p) => ({ ...p, answerExcerpt: e.target.value }))}
                placeholder="Paste response summary..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={manualForm.mentioned}
                onChange={(e) => setManualForm((p) => ({ ...p, mentioned: e.target.checked }))}
              />
              {site.name} or {site.company.legalName} was mentioned in the answer
            </label>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Check
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">
            Published Blog Posts ({posts.length})
          </h2>
          {loading ? (
            <p className="text-sm text-slate-500">Loading posts…</p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {posts.map((post) => (
                <div
                  key={post.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-900">{post.title}</p>
                    <p className="text-[11px] text-slate-500">
                      /{post.slug} · Reviewed by {post.reviewedBy || 'Pending'}
                    </p>
                  </div>
                  <span className="ml-2 shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    {post.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-900">Recent AI Engine Checks</h2>
        {checks.length === 0 ? (
          <p className="text-sm text-slate-500">
            No checks logged yet. Click &ldquo;Run Gemini Visibility Check&rdquo; or add a manual check.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {checks.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium uppercase text-slate-700">
                      {item.engine}
                    </span>
                    <span className="font-medium text-slate-900">{item.prompt}</span>
                  </div>
                  {item.answerExcerpt && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.answerExcerpt}</p>
                  )}
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    item.mentioned
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.mentioned ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mentioned
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5" /> Not cited
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
