'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Eraser, Smartphone, Monitor } from 'lucide-react';

const MAX_LINKEDIN_CHARS = 3000;
const MOBILE_FOLD_CHARS = 140;
const DESKTOP_FOLD_CHARS = 210;

function toUnicodeStyle(text, mode) {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (mode === 'bold') {
      if (code >= 65 && code <= 90) out += String.fromCodePoint(0x1d5d4 + (code - 65));
      else if (code >= 97 && code <= 122) out += String.fromCodePoint(0x1d5ee + (code - 97));
      else if (code >= 48 && code <= 57) out += String.fromCodePoint(0x1d7ec + (code - 48));
      else out += ch;
    } else if (mode === 'italic') {
      if (code >= 65 && code <= 90) out += String.fromCodePoint(0x1d608 + (code - 65));
      else if (code >= 97 && code <= 122) out += String.fromCodePoint(0x1d622 + (code - 97));
      else out += ch;
    } else {
      out += ch;
    }
  }
  return out;
}

export function PostFormatterClient() {
  const textareaRef = useRef(null);
  const [text, setText] = useState(
    'Most engineering teams don’t fail at LinkedIn because they lack good stories.\n\nThey fail because they open a blank box at 09:00 with 10 minutes before standup.\n\nA reliable weekly batch fixes both:\n1. Collect real sprint lessons on Friday.\n2. Draft hooks & posts in one focused block.\n3. Schedule with guardrails so nothing double-posts.'
  );
  const [device, setDevice] = useState('mobile');
  const [copied, setCopied] = useState(false);

  const foldLimit = device === 'mobile' ? MOBILE_FOLD_CHARS : DESKTOP_FOLD_CHARS;
  const charCount = text.length;
  const lineCount = text ? text.split(/\r?\n/).length : 0;

  // Approximate LinkedIn feed fold: first 3 lines or foldLimit characters
  const lines = text.split(/\r?\n/);
  const previewSource = lines.slice(0, 3).join('\n');
  const isTruncated = text.length > foldLimit || lines.length > 3;
  const visibleFold =
    previewSource.length > foldLimit
      ? `${previewSource.slice(0, foldLimit).trimEnd()}…`
      : previewSource;

  function applyFormat(mode) {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === end) return;
    const selected = text.slice(start, end);
    const converted = toUnicodeStyle(selected, mode);
    const next = text.slice(0, start) + converted + text.slice(end);
    setText(next);
  }

  function cleanExtraSpaces() {
    setText((prev) =>
      prev
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    );
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="formatter-input" className="text-sm font-semibold text-slate-900">
            Draft your LinkedIn post
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyFormat('bold')}
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
              title="Highlight text first, then click Bold"
            >
              B (Bold)
            </button>
            <button
              type="button"
              onClick={() => applyFormat('italic')}
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm italic text-slate-800 hover:bg-slate-50"
              title="Highlight text first, then click Italic"
            >
              I (Italic)
            </button>
            <button
              type="button"
              onClick={cleanExtraSpaces}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Eraser className="h-3.5 w-3.5" /> Clean spacing
            </button>
          </div>
        </div>

        <textarea
          ref={textareaRef}
          id="formatter-input"
          rows={11}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste or type your LinkedIn draft here..."
          className="w-full rounded-xl border border-slate-300 p-3.5 text-base leading-relaxed text-slate-900 focus:border-[#0a66c2] focus:outline-none focus:ring-2 focus:ring-[#0a66c2]/20"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span
            className={
              charCount > MAX_LINKEDIN_CHARS
                ? 'font-semibold text-rose-600'
                : 'font-medium text-slate-600'
            }
          >
            {charCount} / {MAX_LINKEDIN_CHARS} characters · {lineCount} lines
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#0a66c2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004182]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" /> Copied formatted post
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" /> Copy post
              </>
            )}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Tip: Highlight words inside the box before clicking Bold or Italic. All processing stays
          100% inside your browser.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">See-more fold preview</h2>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${
                device === 'mobile' ? 'bg-[#0a66c2] text-white' : 'text-slate-700'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Mobile (~140c)
            </button>
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${
                device === 'desktop' ? 'bg-[#0a66c2] text-white' : 'text-slate-700'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" /> Desktop (~210c)
            </button>
          </div>
        </div>

        <div
          className={`mx-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xs ${
            device === 'mobile' ? 'max-w-sm' : 'w-full'
          }`}
        >
          <div className="mb-3 flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-full bg-slate-200" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Your LinkedIn Profile</p>
              <p className="text-xs text-slate-500">Just now · 🌐</p>
            </div>
          </div>

          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
            {visibleFold || 'Start typing on the left to check your opening fold…'}
            {isTruncated && (
              <span className="ml-1 font-medium text-slate-500">…see more</span>
            )}
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Want opening hooks to test here?</p>
          <p className="mt-1 text-xs text-slate-600">
            Generate 10 tailored opening lines in seconds, or schedule your finished week in one
            workspace.
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
            <Link
              href="/tools/linkedin-hook-generator"
              className="inline-flex min-h-11 items-center text-[#0a66c2] underline"
            >
              Open Hook Generator →
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center text-slate-800 underline"
            >
              Start free in workspace →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
