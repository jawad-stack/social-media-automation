'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CalendarPlus,
  Check,
  Copy,
  RefreshCw,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

function StudioInner() {
  const searchParams = useSearchParams();
  const initialIdeaId = searchParams.get('ideaId') || '';
  const initialBrandId = searchParams.get('brandId') || '';

  const [brands, setBrands] = useState([]);
  const [contents, setContents] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState(initialBrandId);
  const [pillar, setPillar] = useState('');
  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState('EN');
  const [ideaId, setIdeaId] = useState(initialIdeaId);

  const [activePost, setActivePost] = useState(null);
  const [title, setTitle] = useState('');
  const [hook, setHook] = useState('');
  const [body, setBody] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [rewriteInstruction, setRewriteInstruction] = useState('');

  const [busy, setBusy] = useState('');
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [copied, setCopied] = useState(false);

  async function loadStudio() {
    const [bData, cData] = await Promise.all([api.listBrands(), api.listContent({ limit: 40 })]);
    const loadedBrands = bData.brands || [];
    setBrands(loadedBrands);
    setContents(cData.items || []);
    if (!selectedBrandId && loadedBrands.length > 0) {
      setSelectedBrandId(loadedBrands[0].id);
    }
  }

  useEffect(() => {
    loadStudio().catch((err) => setBanner({ type: 'error', text: err.message }));
  }, []);

  const selectedBrand = brands.find((b) => b.id === selectedBrandId);

  function loadPostIntoEditor(post) {
    setActivePost(post);
    setSelectedBrandId(post.brandId);
    setTitle(post.title || '');
    setHook(post.hook || '');
    setBody(post.body || '');
    setHashtagsText((post.hashtags || []).join(' '));
    setPillar(post.contentPillar || '');
    setLanguage(post.language || 'EN');
  }

  async function handleGenerate() {
    if (!selectedBrandId) return;
    setBusy('generate');
    setBanner({ type: '', text: '' });
    try {
      const res = await api.generateContent({
        brandId: selectedBrandId,
        pillar: pillar || undefined,
        topic: topic || undefined,
        ideaId: ideaId || undefined,
        language,
      });
      loadPostIntoEditor(res.item);
      setIdeaId('');
      await loadStudio();
      setBanner({ type: 'success', text: 'Generated fresh AI draft and saved to workspace.' });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  async function handleSaveDraft() {
    setBusy('save');
    setBanner({ type: '', text: '' });
    const hashtags = hashtagsText
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    try {
      if (activePost) {
        const res = await api.updateContent(activePost.id, {
          title,
          hook,
          body,
          hashtags,
          contentPillar: pillar || undefined,
          language,
        });
        loadPostIntoEditor(res.item);
        setBanner({ type: 'success', text: 'Draft updated.' });
      } else {
        const res = await api.createContent({
          brandId: selectedBrandId,
          title,
          hook,
          body,
          hashtags,
          contentPillar: pillar || undefined,
          language,
        });
        loadPostIntoEditor(res.item);
        setBanner({ type: 'success', text: 'Manual draft created.' });
      }
      await loadStudio();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  async function handleRegenerate() {
    if (!activePost) return;
    setBusy('regen');
    setBanner({ type: '', text: '' });
    try {
      const res = await api.regenerateContent(activePost.id, {
        instruction: rewriteInstruction || undefined,
        language,
      });
      loadPostIntoEditor(res.item);
      await loadStudio();
      setBanner({ type: 'success', text: 'Draft rewritten in brand voice.' });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  async function handleSchedule() {
    if (!activePost) return;
    setBusy('schedule');
    setBanner({ type: '', text: '' });
    try {
      const payload = { contentId: activePost.id };
      if (scheduledAt) {
        payload.scheduledAt = new Date(scheduledAt).toISOString();
      }
      const res = await api.scheduleContent(payload);
      loadPostIntoEditor(res.content);
      await loadStudio();
      setBanner({
        type: 'success',
        text: `Scheduled for ${formatDateTime(res.content.scheduledAt)}.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  async function handlePublishNow() {
    if (!activePost) return;
    setBusy('publish');
    setBanner({ type: '', text: '' });
    try {
      const res = await api.publishNow(activePost.id);
      loadPostIntoEditor(res.item);
      await loadStudio();
      setBanner({ type: 'success', text: 'Published directly to LinkedIn!' });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  async function handleCopy() {
    const text = hashtagsText.trim() ? `${body.trim()}\n\n${hashtagsText.trim()}` : body.trim();
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <DashboardShell
      title="Content Studio"
      subtitle="Generate, refine, copy, and schedule LinkedIn posts for Personal & Hawkative Solutions"
    >
      {banner.text && (
        <div
          className={`mb-4 rounded-xl border p-3 text-sm ${
            banner.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: AI Generator + Editor */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">1. AI Generation Controls</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Brand</label>
                <select
                  value={selectedBrandId}
                  onChange={(e) => setSelectedBrandId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  Content Pillar
                </label>
                <select
                  value={pillar}
                  onChange={(e) => setPillar(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Auto-select Pillar</option>
                  {(selectedBrand?.contentPillars || []).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Topic / Angle (optional)
                </label>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Designing idempotent job workers"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="EN">English</option>
                  <option value="UR">Urdu</option>
                  <option value="BILINGUAL">Bilingual (EN + UR)</option>
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                onClick={handleGenerate}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {busy === 'generate' ? 'Generating with Gemini...' : 'Generate Post'}
              </button>
              <button
                onClick={() => {
                  setActivePost(null);
                  setTitle('');
                  setHook('');
                  setBody('');
                  setHashtagsText('');
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear Editor
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">2. Draft Editor</h2>
              {activePost && <StatusBadge status={activePost.status} />}
            </div>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Internal post title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium"
            />
            <input
              value={hook}
              onChange={(e) => setHook(e.target.value)}
              placeholder="Opening hook"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write or generate LinkedIn post content..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed"
            />
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{body.length} / 3000 characters</span>
            </div>
            <input
              value={hashtagsText}
              onChange={(e) => setHashtagsText(e.target.value)}
              placeholder="#SoftwareEngineering #NextJS #GenerativeAI"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            {activePost && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  value={rewriteInstruction}
                  onChange={(e) => setRewriteInstruction(e.target.value)}
                  placeholder="Optional rewrite instruction (e.g., make hook sharper)"
                  className="min-w-[240px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  onClick={handleRegenerate}
                  disabled={Boolean(busy)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {busy === 'regen' ? 'Rewriting...' : 'Regenerate'}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <button
                onClick={handleSaveDraft}
                disabled={Boolean(busy) || !body}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Save Draft
              </button>

              <button
                onClick={handleCopy}
                disabled={!body}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Post'}
              </button>

              {activePost && activePost.status !== 'PUBLISHED' && (
                <>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    onClick={handleSchedule}
                    disabled={Boolean(busy)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    {scheduledAt ? 'Schedule Selected Time' : 'Auto-Schedule Next Slot'}
                  </button>
                  <button
                    onClick={handlePublishNow}
                    disabled={Boolean(busy)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Publish Now
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Recent Drafts List */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Saved & Recent Posts</h2>
          <div className="space-y-2.5 max-h-[700px] overflow-y-auto pr-1">
            {contents.map((item) => (
              <button
                key={item.id}
                onClick={() => loadPostIntoEditor(item)}
                className={`w-full rounded-lg border p-3 text-left transition ${
                  activePost?.id === item.id
                    ? 'border-[#0a66c2] bg-blue-50/40'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-1 text-xs font-semibold text-slate-900">{item.title}</p>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {item.brand?.name} · {item.contentPillar || 'General'}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading studio...</div>}>
      <StudioInner />
    </Suspense>
  );
}
