'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Eye, Plus } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import PostPreviewModal from '@/components/PostPreviewModal';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime, getDateKeyInZone } from '@/lib/formatters';
import { api } from '@/services/api';

const PLATFORM_PILL = {
  LINKEDIN: 'bg-sky-50 text-[#0a66c2]',
  INSTAGRAM: 'bg-pink-50 text-pink-700',
  FACEBOOK: 'bg-blue-50 text-[#1877F2]',
  TIKTOK: 'bg-slate-900 text-white',
  YOUTUBE: 'bg-red-50 text-red-700',
};

export default function CalendarPage() {
  const [items, setItems] = useState([]);
  const [brands, setBrands] = useState([]);
  const [brandFilter, setBrandFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [viewMode, setViewMode] = useState('weekly');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState(null);

  useEffect(() => {
    Promise.all([api.listContent({ limit: 200 }), api.listBrands()])
      .then(([contentData, brandData]) => {
        setItems(contentData.items || []);
        setBrands(brandData.brands || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (item.status === 'DRAFT' || item.status === 'CANCELLED') return false;
      if (!item.scheduledAt && !item.publishedAt) return false;
      if (brandFilter && item.brandId !== brandFilter) return false;
      const plat = item.socialAccount?.platform || item.targetPlatform || 'LINKEDIN';
      if (platformFilter && plat !== platformFilter) return false;
      return true;
    });
  }, [items, brandFilter, platformFilter]);

  const itemsByDateKey = useMemo(() => {
    const map = new Map();
    for (const item of filteredItems) {
      const target = item.scheduledAt || item.publishedAt || item.createdAt;
      const key = getDateKeyInZone(target);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return map;
  }, [filteredItems]);

  const calendarDays = useMemo(() => {
    if (viewMode === 'weekly') {
      const start = new Date(cursorDate);
      const day = start.getDay();
      const diff = day === 0 ? -6 : 1 - day; // Monday start
      start.setDate(start.getDate() + diff);
      return Array.from({ length: 7 }).map((_, idx) => {
        const d = new Date(start);
        d.setDate(start.getDate() + idx);
        return d;
      });
    }

    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay() === 0 ? 6 : first.getDay() - 1;
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 35 }).map((_, idx) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + idx);
      return d;
    });
  }, [cursorDate, viewMode]);

  function shiftPeriod(direction) {
    const next = new Date(cursorDate);
    if (viewMode === 'weekly') {
      next.setDate(next.getDate() + direction * 7);
    } else {
      next.setMonth(next.getMonth() + direction);
    }
    setCursorDate(next);
  }

  return (
    <DashboardShell
      title="Content Calendar"
      subtitle="Scheduled, in-progress, and published posts across your accounts (Asia/Karachi — drafts hidden)"
      actions={
        <Link
          href="/app/studio"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-medium text-white hover:bg-[#004182]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Post
        </Link>
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => shiftPeriod(-1)}
            className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"
            aria-label="Previous period"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => setCursorDate(new Date())}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
          >
            Today
          </button>
          <button
            onClick={() => shiftPeriod(1)}
            className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"
            aria-label="Next period"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-2 text-sm font-semibold text-slate-900">
            {cursorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="">All Platforms</option>
            <option value="LINKEDIN">LinkedIn</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="FACEBOOK">Facebook</option>
            <option value="TIKTOK">TikTok</option>
            <option value="YOUTUBE">YouTube (Shorts &amp; Long-Form)</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
            {['weekly', 'monthly'].map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize ${
                  viewMode === mode ? 'bg-[#0a66c2] text-white' : 'text-slate-600'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {calendarDays.map((dayDate) => {
            const key = getDateKeyInZone(dayDate);
            const dayPosts = itemsByDateKey.get(key) || [];
            const isCurrentMonth = dayDate.getMonth() === cursorDate.getMonth();

            return (
              <div
                key={key}
                className={`min-h-[150px] rounded-xl border p-3 ${
                  isCurrentMonth || viewMode === 'weekly'
                    ? 'border-slate-200 bg-white'
                    : 'border-slate-100 bg-slate-50/70'
                }`}
              >
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    {dayDate.toLocaleDateString('en-US', { weekday: 'short' })}
                  </span>
                  <span className="text-slate-500">{dayDate.getDate()}</span>
                </div>

                <div className="space-y-2">
                  {dayPosts.map((post) => {
                    const plat = post.socialAccount?.platform || post.targetPlatform || 'LINKEDIN';
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setPreviewItem(post)}
                        className="group w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-left text-xs transition hover:border-[#0a66c2] hover:bg-white hover:shadow-xs"
                      >
                        <div className="mb-1 flex items-center justify-between gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              PLATFORM_PILL[plat] || 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {plat} ·{' '}
                            {plat === 'YOUTUBE' &&
                            (post.mediaAsset?.slideData?.aspectRatio === '16:9' ||
                              Number(post.mediaAsset?.slideData?.estimatedDurationSec || 0) >= 90)
                              ? 'LONG 16:9'
                              : post.contentType === 'STORY' &&
                                  post.mediaAsset?.slideData?.storyType === 'YOUTUBE_PROMO'
                                ? 'YT PROMO'
                                : post.contentType}
                          </span>
                          <Eye className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-[#0a66c2]" />
                        </div>
                        <p className="line-clamp-2 font-medium text-slate-900">{post.title}</p>
                        <p className="mt-0.5 truncate text-[10px] text-slate-500">
                          {post.socialAccount?.accountName || post.brand?.name}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-1">
                          <StatusBadge status={post.status} />
                        </div>
                        {post.scheduledAt && (
                          <p className="mt-1 text-[10px] text-slate-400">
                            {formatDateTime(post.scheduledAt)}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewItem && (
        <PostPreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
      )}
    </DashboardShell>
  );
}
