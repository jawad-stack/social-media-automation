'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const STORAGE_KEY = 'pc_cookie_consent';
const COOKIE_NAME = 'pc_cookie_consent';

function persistConsent(choice) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ choice, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota / private mode restrictions
  }
  const maxAge = 180 * 24 * 60 * 60;
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(choice)}; Max-Age=${maxAge}; Path=/; SameSite=Lax`;
}

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }

    const reopen = () => setVisible(true);
    window.addEventListener('pc:open-cookie-consent', reopen);
    return () => window.removeEventListener('pc:open-cookie-consent', reopen);
  }, []);

  if (!visible) return null;

  function handleChoice(choice) {
    persistConsent(choice);
    setVisible(false);
  }

  return (
    <aside
      aria-label="Cookie consent"
      role="dialog"
      aria-modal="false"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur sm:px-6"
    >
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="max-w-2xl text-sm leading-relaxed text-slate-700">
          <p className="font-semibold text-slate-900">Cookie preferences</p>
          <p className="mt-0.5">
            We use essential first-party cookies for authentication when you sign in to{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">/app</code>, plus your
            saved consent choice. We do not run advertising trackers on public pages. Read our{' '}
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center font-semibold text-[#0a66c2] underline"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleChoice('essential')}
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={() => handleChoice('all')}
            className="inline-flex min-h-11 items-center rounded-lg bg-[#0a66c2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004182]"
          >
            Accept cookies
          </button>
        </div>
      </div>
    </aside>
  );
}

export function CookiePreferencesTrigger() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event('pc:open-cookie-consent'))}
      className="inline-flex min-h-11 items-center text-xs text-slate-600 underline hover:text-[#0a66c2]"
    >
      Cookie preferences
    </button>
  );
}
