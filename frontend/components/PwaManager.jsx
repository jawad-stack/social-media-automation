'use client';

import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { site } from '@/lib/site';

const DISMISS_KEY = 'pc_pwa_install_dismissed';

function usePwaInstallState() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(true);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator.standalone === true;
    setIsStandalone(Boolean(standalone));

    const ua = window.navigator.userAgent || '';
    setIsIos(/iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua));

    // Reuse captured event if mounted after layout already fired beforeinstallprompt
    if (window.__pcDeferredInstallPrompt) {
      setDeferredPrompt(window.__pcDeferredInstallPrompt);
    }

    const onPromptAvailable = () => {
      setDeferredPrompt(window.__pcDeferredInstallPrompt || null);
    };
    const onInstalled = () => {
      window.__pcDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('pc:pwa-prompt-ready', onPromptAvailable);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('pc:pwa-prompt-ready', onPromptAvailable);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function triggerInstall() {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
    if (outcome === 'accepted') {
      window.__pcDeferredInstallPrompt = null;
      setDeferredPrompt(null);
    }
    return outcome === 'accepted';
  }

  return { deferredPrompt, isStandalone, isIos, triggerInstall };
}

export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (event) => {
      event.preventDefault();
      window.__pcDeferredInstallPrompt = event;
      window.dispatchEvent(new Event('pc:pwa-prompt-ready'));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  return null;
}

export function PwaInstallBanner() {
  const { deferredPrompt, isStandalone, isIos, triggerInstall } = usePwaInstallState();
  const [dismissed, setDismissed] = useState(true);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    try {
      const wasDismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
      setDismissed(wasDismissed);
    } catch {
      setDismissed(false);
    }
  }, []);

  if (isStandalone || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {}
    setDismissed(true);
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs text-slate-800">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0a66c2] text-white">
          <Smartphone className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="font-semibold text-slate-900">Install {site.name} on your device</p>
          {showIosHelp ? (
            <p className="mt-0.5 text-slate-600">
              Tap the <Share className="mx-0.5 inline h-3.5 w-3.5 text-[#0a66c2]" /> Share button
              in Safari, then choose <strong>Add to Home Screen</strong>.
            </p>
          ) : (
            <p className="text-slate-600">
              Get app-like full-screen access to Studio, Queue, and Comment Replies.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {deferredPrompt ? (
          <button
            type="button"
            onClick={triggerInstall}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-1.5 font-semibold text-white hover:bg-[#004182]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Install App
          </button>
        ) : isIos ? (
          <button
            type="button"
            onClick={() => setShowIosHelp((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-1.5 font-semibold text-white hover:bg-[#004182]"
          >
            <Share className="h-3.5 w-3.5" aria-hidden="true" />
            How to Install
          </button>
        ) : null}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install banner"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-100 hover:text-slate-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function PwaSidebarInstallButton() {
  const { deferredPrompt, isStandalone, isIos, triggerInstall } = usePwaInstallState();
  const [showTip, setShowTip] = useState(false);

  if (isStandalone || (!deferredPrompt && !isIos)) return null;

  return (
    <div className="mb-3">
      {deferredPrompt ? (
        <button
          type="button"
          onClick={triggerInstall}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-semibold text-white hover:bg-[#004182]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Install Mobile App
        </button>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => setShowTip((v) => !v)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#0a66c2] hover:bg-blue-100"
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            Add to Home Screen
          </button>
          {showTip && (
            <p className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-600">
              In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
