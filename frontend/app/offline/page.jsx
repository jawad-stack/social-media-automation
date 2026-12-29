'use client';

import { WifiOff, RefreshCw } from 'lucide-react';
import { site } from '@/lib/site';

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#0a66c2]">
          <WifiOff className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">You&apos;re currently offline</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {site.name} needs an active connection to load drafts, generate AI replies, or sync your
          queue. Any previously scheduled LinkedIn jobs continue running reliably on the server.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0a66c2] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004182]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry connection
        </button>
      </div>
    </main>
  );
}
