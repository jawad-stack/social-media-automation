'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Globe, Lightbulb, PenSquare, Sparkles } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import { api } from '@/services/api';

export default function ResearchPage() {
  const [brands, setBrands] = useState([]);
  const [brandId, setBrandId] = useState('');
  const [ideas, setIdeas] = useState([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  async function loadAll(selectedId = brandId) {
    const [bRes, iRes] = await Promise.all([
      api.listBrands(),
      api.listIdeas({ brandId: selectedId || undefined }),
    ]);
    const list = bRes.brands || [];
    setBrands(list);
    setIdeas(iRes.ideas || []);
    if (!selectedId && list.length > 0) {
      setBrandId(list[0].id);
    }
  }

  useEffect(() => {
    loadAll('').catch(() => {});
  }, []);

  async function handleDiscover() {
    if (!brandId) return;
    setBusy('rss');
    setMessage('');
    try {
      const res = await api.discoverTopics({ brandId, limitPerFeed: 3, useAiAnalysis: true });
      setMessage(
        `Discovered ${res.created?.length || 0} new researched topics (${res.skippedDuplicates || 0} duplicates skipped).`
      );
      await loadAll(brandId);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy('');
    }
  }

  async function handleAiIdeas() {
    if (!brandId) return;
    setBusy('ai');
    setMessage('');
    try {
      const res = await api.generateIdeas({ brandId, count: 4 });
      setMessage(`Generated ${res.ideas?.length || 0} AI angle ideas.`);
      await loadAll(brandId);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <DashboardShell
      title="AI Research"
      subtitle="Topic discovery from permitted official tech blogs & RSS feeds plus AI ideation"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <select
            value={brandId}
            onChange={(e) => {
              setBrandId(e.target.value);
              loadAll(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleDiscover}
            disabled={Boolean(busy) || !brandId}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-50"
          >
            <Globe className="h-3.5 w-3.5" />
            {busy === 'rss' ? 'Fetching RSS...' : 'Discover RSS Topics'}
          </button>
          <button
            onClick={handleAiIdeas}
            disabled={Boolean(busy) || !brandId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {busy === 'ai' ? 'Ideating...' : 'Generate AI Ideas'}
          </button>
        </div>
      </div>

      {message && (
        <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          {message}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {ideas.map((idea) => (
          <div key={idea.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    idea.isFactBased
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-purple-50 text-purple-700'
                  }`}
                >
                  {idea.isFactBased ? <Globe className="h-3 w-3" /> : <Lightbulb className="h-3 w-3" />}
                  {idea.isFactBased ? 'Fact-Based Source' : 'AI Ideation'}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Score: {Math.round((idea.relevanceScore || 0) * 100)}%
                </span>
              </div>

              <h3 className="text-sm font-semibold text-slate-900">{idea.topic}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {idea.researchSummary || idea.description}
              </p>
              <p className="mt-2 text-[11px] text-slate-400">
                {idea.brand?.name} · {idea.source}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              {idea.sourceUrl ? (
                <a
                  href={idea.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0a66c2] hover:underline"
                >
                  Source <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="text-[11px] text-slate-400">No external URL</span>
              )}

              <Link
                href={`/app/studio?brandId=${idea.brandId}&ideaId=${idea.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <PenSquare className="h-3.5 w-3.5" />
                Draft Post
              </Link>
            </div>
          </div>
        ))}
      </div>
    </DashboardShell>
  );
}
