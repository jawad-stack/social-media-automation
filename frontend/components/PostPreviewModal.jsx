'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Heart,
  MessageCircle,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
  X,
} from 'lucide-react';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

function getInitials(name = 'JI') {
  return (
    String(name || 'JI')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase() || 'JI'
  );
}

function formatPlatformLabel(platform) {
  if (platform === 'INSTAGRAM') return 'Instagram';
  if (platform === 'FACEBOOK') return 'Facebook Page';
  if (platform === 'TIKTOK') return 'TikTok';
  if (platform === 'YOUTUBE') return 'YouTube Shorts';
  return 'LinkedIn';
}

export default function PostPreviewModal({ item, onClose }) {
  const router = useRouter();
  const [fullItem, setFullItem] = useState(item || null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [activeTab, setActiveTab] = useState('look'); // 'look' | 'details'
  const [slideIdx, setSlideIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [creatingStory, setCreatingStory] = useState(false);

  useEffect(() => {
    setFullItem(item || null);
    setSlideIdx(0);
    setActiveTab('look');
    if (!item?.id) return;

    // Fetch full item details when opened from lightweight lists (e.g. Queue table)
    if (!item.body || (item.contentType !== 'TEXT' && !item.mediaAsset)) {
      setLoadingDetails(true);
      api
        .getContent(item.id)
        .then((res) => {
          if (res?.item) setFullItem(res.item);
        })
        .catch(() => {})
        .finally(() => setLoadingDetails(false));
    }
  }, [item]);

  if (!fullItem) return null;

  const platform = fullItem.socialAccount?.platform || fullItem.targetPlatform || 'LINKEDIN';
  const accountName =
    fullItem.socialAccount?.accountName ||
    (fullItem.brand?.brandType === 'PERSONAL' ? 'Muhammad Jawad Iqbal' : fullItem.brand?.name) ||
    'Jawad Iqbal';
  const authorSubtitle =
    fullItem.brand?.brandType === 'PERSONAL'
      ? 'Senior Full-Stack & AI Engineer'
      : 'Technology & Business Automation';

  const asset = fullItem.mediaAsset || null;
  const isStory = fullItem.contentType === 'STORY';
  const isVideo = fullItem.contentType === 'VIDEO' || asset?.assetType === 'SHORT_VIDEO_MP4';
  const isCarousel = fullItem.contentType === 'CAROUSEL' || asset?.assetType === 'CAROUSEL_PDF';
  const totalCarouselSlides =
    isCarousel && asset?.slideData?.slides ? 1 + asset.slideData.slides.length : 1;

  const isVideoRendering =
    isVideo && (asset?.slideData?.renderStatus === 'RENDERING' || !asset?.sizeBytes);
  const isVideoFailed = isVideo && asset?.slideData?.renderStatus === 'FAILED';

  const hashtags = Array.isArray(fullItem.hashtags) ? fullItem.hashtags : [];
  const fullCopyText = [fullItem.body || '', hashtags.join(' ')].filter(Boolean).join('\n\n');
  const scheduleDisplay = fullItem.scheduledAt
    ? formatDateTime(fullItem.scheduledAt)
    : fullItem.publishedAt
      ? `Published ${formatDateTime(fullItem.publishedAt)}`
      : 'Unscheduled Draft';

  async function handleCopy() {
    await navigator.clipboard.writeText(fullCopyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleShareVideoToIgStory() {
    if (!fullItem?.id || creatingStory) return;
    setCreatingStory(true);
    try {
      const res = await api.generatePromoStoryFromVideo({ videoContentId: fullItem.id });
      if (res?.item?.id) {
        onClose?.();
        router.push(`/app/studio?contentId=${res.item.id}`);
      }
    } finally {
      setCreatingStory(false);
    }
  }

  function renderVisualMedia() {
    if (!asset && !isVideo && !isCarousel && !isStory) {
      return null;
    }

    if (isVideo) {
      if (isVideoRendering) {
        return (
          <div className="flex aspect-[9/16] max-h-[420px] w-full flex-col items-center justify-center rounded-xl bg-slate-950 p-6 text-center text-white">
            <div className="mb-3 h-7 w-7 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
            <p className="text-sm font-semibold text-sky-300">Video Reel Rendering...</p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              GitHub Actions Remotion worker is compiling the 1080×1920 MP4 + voiceover. It will
              appear automatically once complete.
            </p>
          </div>
        );
      }
      if (isVideoFailed) {
        return (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
            Video rendering failed: {asset?.slideData?.renderError || 'Unknown error'}
          </div>
        );
      }
      return (
        <div className="flex justify-center rounded-xl bg-slate-950 p-2">
          <video
            key={fullItem.id}
            controls
            playsInline
            preload="metadata"
            src={api.mediaFileUrl(fullItem.id)}
            className="max-h-[430px] rounded-lg"
          />
        </div>
      );
    }

    if (isCarousel) {
      return (
        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
          <img
            src={api.mediaSlideUrl(fullItem.id, slideIdx)}
            alt={`${fullItem.title} — Slide ${slideIdx + 1}`}
            className="mx-auto max-h-[430px] w-full object-contain"
          />

          {totalCarouselSlides > 1 && (
            <>
              <button
                type="button"
                onClick={() => setSlideIdx((prev) => Math.max(0, prev - 1))}
                disabled={slideIdx === 0}
                aria-label="Previous slide"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-slate-900/80 p-1.5 text-white shadow hover:bg-slate-900 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSlideIdx((prev) => Math.min(totalCarouselSlides - 1, prev + 1))
                }
                disabled={slideIdx >= totalCarouselSlides - 1}
                aria-label="Next slide"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-slate-900/80 p-1.5 text-white shadow hover:bg-slate-900 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <div className="flex items-center justify-between bg-slate-900/95 px-3 py-2 text-[11px] text-slate-200">
                <span>
                  Slide {slideIdx + 1} of {totalCarouselSlides}
                </span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalCarouselSlides }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSlideIdx(i)}
                      aria-label={`Go to slide ${i + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        i === slideIdx ? 'w-4 bg-sky-400' : 'w-1.5 bg-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      );
    }

    // GRAPHIC_CARD_PNG / UPLOADED_IMAGE / STORY PNG
    return (
      <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950/95">
        <img
          src={api.mediaFileUrl(fullItem.id)}
          alt={fullItem.title}
          className="max-h-[430px] w-full object-contain"
        />
      </div>
    );
  }

  function renderPublishedMockup() {
    // 1. Instagram Story mobile 9:16 mockup
    if (platform === 'INSTAGRAM' && isStory) {
      const storyType = asset?.slideData?.storyType || 'QUICK_TIP';
      return (
        <div className="mx-auto max-w-[330px] overflow-hidden rounded-[26px] border-4 border-slate-900 bg-slate-950 shadow-xl">
          <div className="relative">
            {/* Story top progress & header */}
            <div className="absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/75 via-black/35 to-transparent p-3">
              <div className="mb-2.5 flex gap-1">
                <div className="h-0.5 flex-1 rounded-full bg-white" />
                <div className="h-0.5 flex-1 rounded-full bg-white/35" />
                <div className="h-0.5 flex-1 rounded-full bg-white/35" />
              </div>
              <div className="flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 text-[10px] font-bold">
                    {getInitials(accountName)}
                  </div>
                  <div>
                    <p className="text-xs font-semibold leading-none">{accountName}</p>
                    <p className="mt-0.5 text-[10px] text-white/75">{storyType}</p>
                  </div>
                </div>
                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium">
                  Story Preview
                </span>
              </div>
            </div>

            {asset ? (
              <img
                src={api.mediaFileUrl(fullItem.id)}
                alt={fullItem.title}
                className="aspect-[9/16] w-full object-cover"
              />
            ) : (
              <div className="flex aspect-[9/16] items-center justify-center p-6 text-center text-xs text-slate-300">
                {fullItem.body}
              </div>
            )}

            {/* Story bottom reply bar */}
            <div className="absolute inset-x-0 bottom-0 z-10 flex items-center gap-2 bg-gradient-to-t from-black/80 to-transparent p-3">
              <div className="flex-1 rounded-full border border-white/40 px-3 py-1.5 text-[11px] text-white/80">
                Send message...
              </div>
              <Heart className="h-5 w-5 text-white" />
              <Send className="h-5 w-5 text-white" />
            </div>
          </div>
        </div>
      );
    }

    // 2. Instagram Feed / Reel mockup
    if (platform === 'INSTAGRAM') {
      return (
        <div className="mx-auto max-w-[460px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 p-0.5">
                <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                  {getInitials(accountName)}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">{accountName}</p>
                <p className="text-[10px] text-slate-500">
                  {isVideo ? 'Reels' : isCarousel ? 'Carousel' : 'Feed Post'} · {scheduleDisplay}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[10px] font-semibold text-pink-700">
              Instagram
            </span>
          </div>

          <div className="px-2">{renderVisualMedia()}</div>

          <div className="flex items-center justify-between px-3.5 py-2.5 text-slate-700">
            <div className="flex items-center gap-3.5">
              <Heart className="h-5 w-5" />
              <MessageCircle className="h-5 w-5" />
              <Send className="h-5 w-5" />
            </div>
            <Bookmark className="h-5 w-5" />
          </div>

          <div className="px-3.5 pb-4 text-xs leading-relaxed text-slate-800">
            <span className="mr-1.5 font-semibold text-slate-900">{accountName}</span>
            <span className="whitespace-pre-line">{fullItem.body}</span>
            {hashtags.length > 0 && (
              <p className="mt-2 font-medium text-sky-700">{hashtags.join(' ')}</p>
            )}
          </div>
        </div>
      );
    }

    // 3. TikTok 9:16 Video mockup
    if (platform === 'TIKTOK') {
      return (
        <div className="mx-auto max-w-[340px] overflow-hidden rounded-[26px] border-4 border-slate-900 bg-black text-white shadow-xl">
          <div className="relative">
            <div className="flex items-center justify-between px-4 py-2.5 text-[11px] font-semibold text-white/90">
              <span>Following · For You</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px]">TikTok</span>
            </div>

            {asset && !isVideoRendering && !isVideoFailed ? (
              <video
                key={fullItem.id}
                controls
                playsInline
                preload="metadata"
                src={api.mediaFileUrl(fullItem.id)}
                className="aspect-[9/16] w-full bg-black object-contain"
              />
            ) : (
              <div className="p-3">{renderVisualMedia()}</div>
            )}

            <div className="border-t border-white/10 bg-slate-950/90 px-3.5 py-3 text-xs">
              <p className="font-semibold text-white">{accountName}</p>
              <p className="mt-1 line-clamp-3 text-[11px] text-slate-200 whitespace-pre-line">
                {fullItem.body}
              </p>
              {hashtags.length > 0 && (
                <p className="mt-1 text-[11px] font-semibold text-cyan-300">{hashtags.join(' ')}</p>
              )}
            </div>
          </div>
        </div>
      );
    }

    // 3b. YouTube Shorts (9:16) or Long-Form Video (16:9) mockup
    if (platform === 'YOUTUBE') {
      const isLongVideo =
        asset?.slideData?.aspectRatio === '16:9' ||
        Number(asset?.slideData?.estimatedDurationSec || 0) >= 90;

      if (isLongVideo) {
        return (
          <div className="mx-auto max-w-[540px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {asset && !isVideoRendering && !isVideoFailed ? (
              <video
                key={fullItem.id}
                controls
                playsInline
                preload="metadata"
                src={api.mediaFileUrl(fullItem.id)}
                className="aspect-video w-full bg-black object-contain"
              />
            ) : (
              <div className="p-3">{renderVisualMedia()}</div>
            )}
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">
                  {fullItem.title || fullItem.hook || 'YouTube Long-Form Video'}
                </p>
                <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  YouTube 16:9
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-500">
                {accountName} · {scheduleDisplay}
              </p>
              <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                {fullItem.body}
              </p>
            </div>
          </div>
        );
      }

      return (
        <div className="mx-auto max-w-[340px] overflow-hidden rounded-[26px] border-4 border-slate-900 bg-black text-white shadow-xl">
          <div className="relative">
            <div className="flex items-center justify-between px-4 py-2.5 text-[11px] font-semibold text-white/90">
              <span>YouTube Shorts</span>
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold">#Shorts</span>
            </div>

            {asset && !isVideoRendering && !isVideoFailed ? (
              <video
                key={fullItem.id}
                controls
                playsInline
                preload="metadata"
                src={api.mediaFileUrl(fullItem.id)}
                className="aspect-[9/16] w-full bg-black object-contain"
              />
            ) : (
              <div className="p-3">{renderVisualMedia()}</div>
            )}

            <div className="border-t border-white/10 bg-slate-950/90 px-3.5 py-3 text-xs">
              <p className="font-semibold text-white">{accountName}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-100">
                {fullItem.title || fullItem.hook || 'YouTube Short'}
              </p>
              <p className="mt-1 line-clamp-2 text-[11px] text-slate-300 whitespace-pre-line">
                {fullItem.body}
              </p>
            </div>
          </div>
        </div>
      );
    }

    // 4. Facebook Page mockup
    if (platform === 'FACEBOOK') {
      const hasNoUrls = !/https?:\/\/|www\./i.test(fullItem.body || '');
      return (
        <div className="mx-auto max-w-[540px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between px-4 pt-3.5 pb-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-xs font-bold text-white">
                {getInitials(accountName)}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{accountName}</p>
                <p className="flex items-center gap-1 text-[11px] text-slate-500">
                  {scheduleDisplay} · <Globe className="h-3 w-3" /> Public Page
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {hasNoUrls && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Zero-Link Native
                </span>
              )}
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#1877F2]">
                Facebook
              </span>
            </div>
          </div>

          <div className="px-4 pb-3 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
            {fullItem.body}
            {hashtags.length > 0 && (
              <p className="mt-2 text-xs font-medium text-[#1877F2]">{hashtags.join(' ')}</p>
            )}
          </div>

          {(asset || isVideo || isCarousel) && <div className="px-2 pb-2">{renderVisualMedia()}</div>}

          <div className="grid grid-cols-3 border-t border-slate-100 py-2 text-center text-xs font-medium text-slate-600">
            <span className="inline-flex items-center justify-center gap-1.5 py-1">
              <ThumbsUp className="h-4 w-4" /> Like
            </span>
            <span className="inline-flex items-center justify-center gap-1.5 py-1">
              <MessageCircle className="h-4 w-4" /> Comment
            </span>
            <span className="inline-flex items-center justify-center gap-1.5 py-1">
              <Share2 className="h-4 w-4" /> Share
            </span>
          </div>
        </div>
      );
    }

    // 4. Default: LinkedIn Post mockup
    return (
      <div className="mx-auto max-w-[560px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-start justify-between px-4 pt-3.5 pb-2.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white ring-2 ring-emerald-500/40">
              {getInitials(accountName)}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">{accountName}</p>
              <p className="text-[11px] text-slate-500">{authorSubtitle}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                {scheduleDisplay} · <Globe className="h-3 w-3" />
              </p>
            </div>
          </div>
          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#0a66c2]">
            LinkedIn
          </span>
        </div>

        <div className="px-4 pb-3 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
          {fullItem.body}
          {hashtags.length > 0 && (
            <p className="mt-2.5 text-xs font-semibold text-[#0a66c2]">{hashtags.join(' ')}</p>
          )}
        </div>

        {(asset || isVideo || isCarousel) && <div className="px-2 pb-2">{renderVisualMedia()}</div>}

        <div className="grid grid-cols-4 border-t border-slate-100 py-2 text-center text-xs font-medium text-slate-600">
          <span className="inline-flex items-center justify-center gap-1 py-1">
            <ThumbsUp className="h-3.5 w-3.5" /> Like
          </span>
          <span className="inline-flex items-center justify-center gap-1 py-1">
            <MessageCircle className="h-3.5 w-3.5" /> Comment
          </span>
          <span className="inline-flex items-center justify-center gap-1 py-1">
            <Repeat2 className="h-3.5 w-3.5" /> Repost
          </span>
          <span className="inline-flex items-center justify-center gap-1 py-1">
            <Send className="h-3.5 w-3.5" /> Send
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700">
                {formatPlatformLabel(platform)} · {fullItem.contentType}
              </span>
              <StatusBadge status={fullItem.status} />
            </div>
            <h3 className="mt-1 truncate text-sm font-semibold text-slate-900">
              {fullItem.title}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('look')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                  activeTab === 'look' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Eye className="h-3.5 w-3.5" /> Published Look
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('details')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                  activeTab === 'details' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Full Content
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loadingDetails ? (
            <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : activeTab === 'look' ? (
            renderPublishedMockup()
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-slate-500">Destination Account</span>
                  <p className="mt-0.5 text-sm font-medium text-slate-900">
                    {accountName} ({formatPlatformLabel(platform)})
                  </p>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Scheduled Time</span>
                  <p className="mt-0.5 text-sm font-medium text-slate-900">{scheduleDisplay}</p>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Content Pillar</span>
                  <p className="mt-0.5 text-slate-800">{fullItem.contentPillar || '—'}</p>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Format &amp; Brand</span>
                  <p className="mt-0.5 text-slate-800">
                    {fullItem.contentType} · {fullItem.brand?.name || 'Personal'}
                  </p>
                </div>
              </div>

              {fullItem.hook && (
                <div>
                  <span className="font-semibold text-slate-500">Opening Hook</span>
                  <p className="mt-1 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-800">
                    {fullItem.hook}
                  </p>
                </div>
              )}

              <div>
                <span className="font-semibold text-slate-500">
                  {isStory ? 'Story Visual Text / Notes' : 'Complete Post Caption'}
                </span>
                <pre className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-900">
                  {fullCopyText || fullItem.title}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!fullCopyText}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied Caption' : 'Copy Caption'}
            </button>

            {asset && !isVideoRendering && !isVideoFailed && asset.sizeBytes > 0 && (
              <>
                {isVideo && (
                  <button
                    type="button"
                    onClick={handleShareVideoToIgStory}
                    disabled={creatingStory}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-pink-200 bg-pink-50 px-3 py-1.5 text-xs font-medium text-pink-700 hover:bg-pink-100 disabled:opacity-60"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    {creatingStory ? 'Creating IG Story...' : 'Share to IG Story'}
                  </button>
                )}
                <a
                  href={api.mediaFileUrl(fullItem.id, true)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download{' '}
                  {isCarousel ? 'PDF' : isVideo ? 'MP4' : 'Image'}
                </a>
              </>
            )}
          </div>

          <Link
            href={`/app/studio?contentId=${fullItem.id}`}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#004182]"
          >
            Open &amp; Edit in Studio
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
