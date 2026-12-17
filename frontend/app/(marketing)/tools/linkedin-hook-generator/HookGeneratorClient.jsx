'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Sparkles } from 'lucide-react';

export function HookGeneratorClient() {
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('Software engineers, founders, and B2B teams');
  const [tone, setTone] = useState('Practical, conversational, zero hype');
  const [hooks, setHooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedIndex, setCopiedIndex] = useState(null);

  async function handleGenerate(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/public/tools/hooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, audience, tone }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.error?.message || 'Could not generate hooks right now.');
      }
      setHooks(payload?.data?.hooks || []);
    } catch (err) {
      setError(err.message || 'Generation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function copyHook(text, idx) {
    await navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 1800);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <form onSubmit={handleGenerate} className="space-y-4">
        <div>
          <label htmlFor="hook-topic" className="mb-1.5 block text-sm font-medium text-slate-800">
            What is your LinkedIn post about? (max 200 characters)
          </label>
          <input
            id="hook-topic"
            name="topic"
            type="text"
            required
            maxLength={200}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Why database row locks prevent duplicate scheduled social posts"
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0a66c2] focus:outline-none focus:ring-2 focus:ring-[#0a66c2]/20"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="hook-audience" className="mb-1.5 block text-sm font-medium text-slate-800">
              Target audience
            </label>
            <input
              id="hook-audience"
              name="audience"
              type="text"
              maxLength={120}
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0a66c2] focus:outline-none focus:ring-2 focus:ring-[#0a66c2]/20"
            />
          </div>
          <div>
            <label htmlFor="hook-tone" className="mb-1.5 block text-sm font-medium text-slate-800">
              Voice &amp; style
            </label>
            <select
              id="hook-tone"
              name="tone"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0a66c2] focus:outline-none focus:ring-2 focus:ring-[#0a66c2]/20"
            >
              <option value="Practical, conversational, zero hype">Practical &amp; conversational</option>
              <option value="Candid senior engineer sharing real production lessons">Technical &amp; candid</option>
              <option value="Clear, customer-focused B2B advisor">Customer-focused B2B</option>
              <option value="Sharp contrarian observation">Contrarian takeaway</option>
            </select>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#0a66c2] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#004182] disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {loading ? 'Generating 10 hooks…' : 'Generate 10 LinkedIn hooks'}
        </button>
      </form>

      {hooks.length > 0 && (
        <div className="mt-8 space-y-3 border-t border-slate-200 pt-6">
          <h2 className="text-lg font-bold text-slate-900">Your 10 opening hooks</h2>
          <ol className="space-y-2.5">
            {hooks.map((hook, idx) => (
              <li
                key={`${idx}-${hook.slice(0, 16)}`}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <p className="text-sm leading-relaxed text-slate-900">
                  <span className="mr-2 font-semibold text-[#0a66c2]">{idx + 1}.</span>
                  {hook}
                </p>
                <button
                  type="button"
                  onClick={() => copyHook(hook, idx)}
                  aria-label={`Copy hook ${idx + 1}`}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {copiedIndex === idx ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </li>
            ))}
          </ol>

          <div className="mt-6 rounded-xl bg-blue-50 p-5 text-sm text-slate-800">
            <p className="font-semibold text-slate-900">
              Turn these into scheduled posts — start free
            </p>
            <p className="mt-1 text-slate-600">
              Draft complete LinkedIn posts, build graphic cards or carousels, and schedule your
              week cleanly via official APIs.
            </p>
            <Link
              href="/login"
              className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-[#0a66c2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004182]"
            >
              Open workspace →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
