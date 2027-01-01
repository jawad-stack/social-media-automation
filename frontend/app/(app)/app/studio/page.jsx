'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Layers,
  MessageSquareReply,
  RefreshCw,
  Save,
  Send,
  Share2,
  Sparkles,
  Upload,
  Video,
} from 'lucide-react';
import AgentPipelinePanel from '@/components/AgentPipelinePanel';
import DashboardShell from '@/components/DashboardShell';
import PostPreviewModal from '@/components/PostPreviewModal';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime } from '@/lib/formatters';
import { api } from '@/services/api';

function StudioInner() {
  const searchParams = useSearchParams();
  const initialIdeaId = searchParams.get('ideaId') || '';
  const initialBrandId = searchParams.get('brandId') || '';
  const initialContentId = searchParams.get('contentId') || '';

  const [brands, setBrands] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [contents, setContents] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState(initialBrandId);
  const [selectedAccountIds, setSelectedAccountIds] = useState([]);
  const [formatMode, setFormatMode] = useState('TEXT');
  const [slideCount, setSlideCount] = useState(5);
  const [targetDurationSec, setTargetDurationSec] = useState(45);
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [enableTts, setEnableTts] = useState(true);
  const [videoEngine, setVideoEngine] = useState('AUTO_AGENTIC');
  const [kaagazCountry, setKaagazCountry] = useState('Pakistan');
  const [kaagazLang, setKaagazLang] = useState('Roman Urdu');
  const [kaagazVoiceMode, setKaagazVoiceMode] = useState('MULTI');
  const [kaagazIdeas, setKaagazIdeas] = useState([]);
  const [loadingKaagazIdeas, setLoadingKaagazIdeas] = useState(false);
  const [useAgenticFunnel, setUseAgenticFunnel] = useState(true);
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
  const [mediaVersion, setMediaVersion] = useState(0);

  const [busy, setBusy] = useState('');
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [copied, setCopied] = useState(false);
  const [showPublishedPreview, setShowPublishedPreview] = useState(false);
  const [renderElapsedSec, setRenderElapsedSec] = useState(0);

  async function loadStudio() {
    const [bData, cData, aData] = await Promise.all([
      api.listBrands(),
      api.listContent({ limit: 100, sort: 'recent' }),
      api.listAccounts(),
    ]);
    const loadedBrands = bData.brands || [];
    setBrands(loadedBrands);
    setContents(cData.items || []);
    setAccounts(aData.accounts || []);
    if (!selectedBrandId && loadedBrands.length > 0) {
      setSelectedBrandId(loadedBrands[0].id);
    }
  }

  useEffect(() => {
    loadStudio()
      .then(async () => {
        if (initialContentId) {
          const detail = await api.getContent(initialContentId);
          if (detail?.item) loadPostIntoEditor(detail.item);
        }
      })
      .catch((err) => setBanner({ type: 'error', text: err.message }));
  }, [initialContentId]);

  const isVideoRendering =
    activePost?.mediaAsset?.assetType === 'SHORT_VIDEO_MP4' &&
    activePost?.mediaAsset?.slideData?.renderStatus === 'RENDERING';
  const isAgentPipelineRunning = activePost?.agentTrace?.status === 'RUNNING';
  const isGeneratingOrRendering =
    isVideoRendering ||
    isAgentPipelineRunning ||
    Boolean(activePost?.mediaAsset?.slideData?.generating);

  async function checkActiveVideoStatus() {
    if (!activePost?.id) return;
    try {
      const res = await api.getContent(activePost.id);
      if (!res?.item) return;
      const item = res.item;
      const traceStatus = item.agentTrace?.status;
      const status = item.mediaAsset?.slideData?.renderStatus;
      loadPostIntoEditor(item);
      if (traceStatus === 'FAILED') {
        setBanner({
          type: 'error',
          text: item.agentTrace?.error || 'Agentic generation failed. Try re-running the failed step.',
        });
      } else if (item.contentType === 'VIDEO' && status === 'READY') {
        setBanner({
          type: 'success',
          text: 'Your unique Agentic HD Video (MP4 + voiceover) is ready!',
        });
        loadStudio().catch(() => {});
      } else if (item.contentType === 'VIDEO' && status === 'FAILED') {
        setBanner({
          type: 'error',
          text:
            item.mediaAsset?.slideData?.renderError ||
            'Video rendering failed. Please try generating again.',
        });
      } else if (item.contentType !== 'VIDEO' && traceStatus === 'DONE') {
        setBanner({
          type: 'success',
          text: 'Agentic pipeline completed with custom assets & QA verification!',
        });
        loadStudio().catch(() => {});
      }
    } catch {
      // ignore transient poll hiccup
    }
  }

  useEffect(() => {
    if (!isGeneratingOrRendering || !activePost?.id) {
      setRenderElapsedSec(0);
      return undefined;
    }
    let cancelled = false;
    let attempts = 0;
    const startedAt = Date.now();
    setRenderElapsedSec(0);

    const timer = setInterval(async () => {
      attempts += 1;
      if (!cancelled) {
        setRenderElapsedSec(Math.round((Date.now() - startedAt) / 1000));
      }
      try {
        const res = await api.getContent(activePost.id);
        if (cancelled || !res?.item) return;
        const item = res.item;
        const traceStatus = item.agentTrace?.status;
        const status = item.mediaAsset?.slideData?.renderStatus;
        loadPostIntoEditor(item);

        if (traceStatus === 'FAILED') {
          clearInterval(timer);
          setBanner({
            type: 'error',
            text: item.agentTrace?.error || 'Agentic generation failed.',
          });
        } else if (item.contentType === 'VIDEO') {
          if (status === 'READY') {
            clearInterval(timer);
            setBanner({
              type: 'success',
              text: 'Your free AI Motion Video (MP4 + voiceover) is ready!',
            });
            loadStudio().catch(() => {});
          } else if (status === 'FAILED') {
            clearInterval(timer);
            setBanner({
              type: 'error',
              text:
                item.mediaAsset?.slideData?.renderError ||
                'Video rendering failed. Please try generating again.',
            });
          }
        } else if (traceStatus === 'DONE' && !item.mediaAsset?.slideData?.generating) {
          clearInterval(timer);
          setBanner({
            type: 'success',
            text: 'Agentic pipeline completed across all specialists & QA critic!',
          });
          loadStudio().catch(() => {});
        } else if (attempts >= 260) {
          clearInterval(timer);
          setBanner({
            type: 'error',
            text: 'Generation took longer than expected. Click "Refresh Status" in a few seconds.',
          });
        }
      } catch {
        // Keep polling briefly on transient network hiccups
      }
    }, 2500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isGeneratingOrRendering, activePost?.id]);

  const selectedBrand = brands.find((b) => b.id === selectedBrandId);
  const primaryAccountId = selectedAccountIds[0] || '';
  const selectedAccounts = accounts.filter((a) => selectedAccountIds.includes(a.id));
  const selectedAccount = accounts.find((a) => a.id === primaryAccountId);
  const effectivePlatform = selectedAccount?.platform || activePost?.targetPlatform || 'LINKEDIN';
  const isInstagramSelected =
    selectedAccounts.some((a) => a.platform === 'INSTAGRAM') ||
    (selectedAccountIds.length === 0 && activePost?.targetPlatform === 'INSTAGRAM');
  const isTikTokSelected =
    selectedAccounts.some((a) => a.platform === 'TIKTOK') ||
    (selectedAccountIds.length === 0 && activePost?.targetPlatform === 'TIKTOK');
  const isYouTubeSelected =
    selectedAccounts.some((a) => a.platform === 'YOUTUBE') ||
    (selectedAccountIds.length === 0 && activePost?.targetPlatform === 'YOUTUBE');

  const KAAGAZ_PLATFORMS = new Set(['FACEBOOK', 'INSTAGRAM', 'YOUTUBE']);
  const visibleAccounts =
    formatMode === 'VIDEO' && videoEngine === 'KAAGAZ_3D'
      ? accounts.filter((a) => KAAGAZ_PLATFORMS.has(a.platform))
      : accounts;

  function handleEngineChange(nextEngine) {
    setVideoEngine(nextEngine);
    if (nextEngine === 'KAAGAZ_3D') {
      const eligible = accounts.filter((a) => KAAGAZ_PLATFORMS.has(a.platform));
      const tagged = eligible.filter(
        (a) => a.effectiveScheduleConfig?.videoKitEnabled || a.scheduleConfig?.videoKitEnabled
      );
      const preselect = (tagged.length ? tagged : eligible).map((a) => a.id);
      setSelectedAccountIds(preselect);
      if (language === 'EN' && kaagazLang === 'Roman Urdu') {
        setLanguage('UR');
      }
    }
  }

  async function handleSuggestKaagazIdeas() {
    setLoadingKaagazIdeas(true);
    setBanner({ type: '', text: '' });
    try {
      const res = await api.suggestKaagazIdeas({
        brandId: selectedBrandId || undefined,
        country: kaagazCountry,
        kaagazLang,
      });
      setKaagazIdeas(res?.ideas || []);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoadingKaagazIdeas(false);
    }
  }

  function toggleAccountSelection(accountId) {
    setSelectedAccountIds((prev) => {
      const exists = prev.includes(accountId);
      const next = exists ? prev.filter((id) => id !== accountId) : [...prev, accountId];
      const hasShortVideoPlatform = accounts.some(
        (a) => next.includes(a.id) && (a.platform === 'TIKTOK' || a.platform === 'YOUTUBE')
      );
      const hasIg = accounts.some((a) => next.includes(a.id) && a.platform === 'INSTAGRAM');
      if (hasShortVideoPlatform && formatMode !== 'VIDEO') {
        setFormatMode('VIDEO');
      } else if (hasIg && formatMode === 'TEXT') {
        setFormatMode('GRAPHIC');
      }
      return next;
    });
  }

  function selectAllConnectedAccounts() {
    const pool = visibleAccounts;
    const connectedIds = pool
      .filter((a) => a.connectionStatus === 'CONNECTED' && a.publishingEnabled !== false)
      .map((a) => a.id);
    const targetIds = connectedIds.length > 0 ? connectedIds : pool.map((a) => a.id);
    setSelectedAccountIds(targetIds);
    const hasShortVideoPlatform = accounts.some(
      (a) => targetIds.includes(a.id) && (a.platform === 'TIKTOK' || a.platform === 'YOUTUBE')
    );
    const hasIg = accounts.some((a) => targetIds.includes(a.id) && a.platform === 'INSTAGRAM');
    if (hasShortVideoPlatform && formatMode !== 'VIDEO') {
      setFormatMode('VIDEO');
    } else if (hasIg && formatMode === 'TEXT') {
      setFormatMode('GRAPHIC');
    }
  }

  function loadPostIntoEditor(post) {
    setActivePost(post);
    setSelectedBrandId(post.brandId);
    setSelectedAccountIds((prev) => {
      if (post.socialAccountId) {
        return prev.length > 1 && prev.includes(post.socialAccountId) ? prev : [post.socialAccountId];
      }
      return [];
    });
    setTitle(post.title || '');
    setHook(post.hook || '');
    setBody(post.body || '');
    setHashtagsText((post.hashtags || []).join(' '));
    setPillar(post.contentPillar || '');
    setLanguage(post.language || 'EN');
    setMediaVersion((v) => v + 1);
  }

  async function handleGenerate() {
    if (!selectedBrandId) return;
    setBusy('generate');
    setBanner({ type: '', text: '' });
    try {
      if (formatMode === 'CAROUSEL') {
        const res = await api.generateCarousel({
          brandId: selectedBrandId,
          pillar: pillar || undefined,
          topic: topic || undefined,
          slideCount: Number(slideCount) || 5,
          language,
          socialAccountId: primaryAccountId || undefined,
          agentic: useAgenticFunnel,
          async: useAgenticFunnel,
        });
        loadPostIntoEditor(res.item);
        setBanner({
          type: 'success',
          text: res.generating
            ? 'Manager launched multi-agent Carousel pipeline (Scout -> Concept -> Art Director -> Custom SVG)...'
            : 'Generated AI PDF Carousel & accompanying post caption.',
        });
      } else if (formatMode === 'GRAPHIC') {
        const res = await api.generateGraphicCard({
          brandId: selectedBrandId,
          pillar: pillar || undefined,
          topic: topic || undefined,
          language,
          socialAccountId: primaryAccountId || undefined,
          agentic: useAgenticFunnel,
          async: useAgenticFunnel,
        });
        loadPostIntoEditor(res.item);
        setBanner({
          type: 'success',
          text: res.generating
            ? 'Manager launched multi-agent Graphic Card pipeline (Scout -> Concept -> Art Director -> Custom SVG)...'
            : 'Generated Branded Graphic Card PNG & accompanying caption.',
        });
      } else if (formatMode === 'VIDEO') {
        if (videoEngine === 'KAAGAZ_3D') {
          const invalidSelected = selectedAccounts.filter((a) => !KAAGAZ_PLATFORMS.has(a.platform));
          if (invalidSelected.length > 0) {
            throw new Error(
              'Kaagaz 3D Video Kit is only for your Facebook Page, Instagram, and YouTube accounts. Deselect LinkedIn/TikTok first.'
            );
          }
        }
        const selectedEngine = useAgenticFunnel && videoEngine === 'STORY_EXPLAINER' ? 'AUTO_AGENTIC' : videoEngine;
        const res = await api.generateVideo({
          brandId: selectedBrandId,
          pillar: pillar || undefined,
          topic: topic || undefined,
          targetDurationSec: Number(targetDurationSec) || 45,
          aspectRatio,
          language,
          socialAccountId: primaryAccountId || undefined,
          socialAccountIds: selectedAccountIds.length ? selectedAccountIds : undefined,
          enableTts,
          renderEngine: selectedEngine,
          ...(videoEngine === 'KAAGAZ_3D'
            ? {
                kaagazConfig: {
                  country: kaagazCountry,
                  kaagazLang,
                  voiceMode: kaagazVoiceMode,
                },
              }
            : {}),
          async: true,
        });
        loadPostIntoEditor(res.item);
        setBanner({
          type: 'success',
          text:
            res.renderEngine === 'KAAGAZ_3D_GH_ACTIONS'
              ? 'Kaagaz 3D Story script & cast locked! Rendering real 3D MP4 via Kaagaz Lab 3D Engine on GitHub Actions (~2–4 min)...'
              : res.generating
                ? 'Manager launched multi-agent Video pipeline (Scout -> Analogy -> Script -> Art Director -> Custom SVG -> HD Render)...'
                : res.rendering
                  ? res.renderEngine === 'STORY_EXPLAINER_GH_ACTIONS'
                    ? 'Storyboard ready! Rendering Editorial Storyteller Video (Analogy Hook + Diagrams + VS Split + Highlighter Proof) via GitHub Actions (~1–3 min)...'
                    : res.renderEngine === 'CARTOON_3D_GH_ACTIONS'
                      ? 'Storyboard ready! Rendering Cartoon 3D Diorama (Three.js 3D world + paper-cutout characters) via GitHub Actions (~1–3 min)...'
                      : res.renderEngine === 'BANG_MOTION_GH_ACTIONS'
                        ? 'Storyboard ready! Rendering Bang Motion GSAP Video via GitHub Actions (~1–3 min depending on length)...'
                        : res.renderEngine === 'REMOTION_GH_ACTIONS'
                          ? 'Storyboard ready! Rendering studio-grade Remotion Video via GitHub Actions (~1–3 min depending on length)...'
                          : 'AI storyboard ready! Rendering kinetic MP4 + voiceover in background...'
                  : 'Generated 100% Free AI Video (MP4 + voiceover) and accompanying caption.',
        });
      } else {
        const res = await api.generateContent({
          brandId: selectedBrandId,
          pillar: pillar || undefined,
          topic: topic || undefined,
          ideaId: ideaId || undefined,
          language,
          socialAccountId: primaryAccountId || undefined,
          agentic: useAgenticFunnel,
          async: useAgenticFunnel,
        });
        loadPostIntoEditor(res.item);
        setIdeaId('');
        setBanner({
          type: 'success',
          text: res.generating
            ? 'Manager launched multi-agent Text pipeline (Scout -> Analogy -> Copywriter -> QA Critic)...'
            : 'Generated fresh AI draft and saved to workspace.',
        });
      }
      await loadStudio();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  async function handleRerunAgentStep(stepId, instruction = '') {
    if (!activePost?.id) return;
    setBusy(`rerun:${stepId}`);
    setBanner({ type: '', text: '' });
    try {
      const res = await api.rerunAgentStep(activePost.id, {
        stepId,
        instruction,
        language,
        async: true,
      });
      if (res?.item) {
        loadPostIntoEditor(res.item);
      }
      setBanner({
        type: 'success',
        text: `Re-running pipeline cleanly from step "${stepId}" using language "${language}"...`,
      });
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
          socialAccountId: primaryAccountId || undefined,
        });
        loadPostIntoEditor({ ...activePost, ...res.item });
        setBanner({ type: 'success', text: 'Draft updated.' });
      } else if (formatMode === 'VIDEO') {
        const res = await api.generateVideo({
          brandId: selectedBrandId,
          pillar: pillar || undefined,
          topic: topic || undefined,
          targetDurationSec: Number(targetDurationSec) || 45,
          aspectRatio,
          language,
          socialAccountId: primaryAccountId || undefined,
          enableTts,
          renderEngine: videoEngine,
          async: true,
        });
        loadPostIntoEditor(res.item);
        setBanner({
          type: 'success',
          text: res.rendering
            ? res.renderEngine === 'STORY_EXPLAINER_GH_ACTIONS'
              ? 'Storyboard ready! Rendering Editorial Storyteller Video (Analogy Hook + Diagrams + VS Split + Highlighter Proof) via GitHub Actions (~1–3 min)...'
              : res.renderEngine === 'CARTOON_3D_GH_ACTIONS'
                ? 'Storyboard ready! Rendering Cartoon 3D Diorama (Three.js 3D world + paper-cutout characters) via GitHub Actions (~1–3 min)...'
                : res.renderEngine === 'BANG_MOTION_GH_ACTIONS'
                  ? 'Storyboard ready! Rendering Bang Motion GSAP Video via GitHub Actions (~1–3 min depending on length)...'
                  : res.renderEngine === 'REMOTION_GH_ACTIONS'
                    ? 'Storyboard ready! Rendering studio-grade Remotion Video via GitHub Actions (~1–3 min depending on length)...'
                    : 'AI storyboard ready! Rendering kinetic MP4 + voiceover in background...'
            : 'Generated 100% Free AI Video (MP4 + voiceover) and accompanying caption.',
        });
      } else {
        const res = await api.createContent({
          brandId: selectedBrandId,
          title: title || 'LinkedIn Post Draft',
          hook,
          body,
          hashtags,
          contentPillar: pillar || undefined,
          language,
          socialAccountId: primaryAccountId || undefined,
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

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      setBanner({ type: 'error', text: 'Image must be 2.5 MB or smaller.' });
      return;
    }

    setBusy('upload');
    setBanner({ type: '', text: '' });
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });

      let targetId = activePost?.id;
      if (!targetId) {
        const created = await api.createContent({
          brandId: selectedBrandId,
          socialAccountId: primaryAccountId || undefined,
          title: title || file.name.replace(/\.[^.]+$/, ''),
          hook: hook || undefined,
          body: body || 'Sharing a visual update with the network.',
          hashtags: [],
          contentType: 'IMAGE',
          language,
        });
        targetId = created.item.id;
      }

      const res = await api.uploadImage({
        contentId: targetId,
        dataUrl,
        fileName: file.name,
        title: title || file.name,
      });

      const refreshed = await api.getContent(targetId);
      loadPostIntoEditor({ ...refreshed.item, mediaAsset: res.mediaAsset });
      await loadStudio();
      setBanner({ type: 'success', text: `Attached image "${file.name}" to draft.` });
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
      loadPostIntoEditor({ ...activePost, ...res.item });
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
    const payload = {
      contentId: activePost.id,
      ...(selectedAccountIds.length > 0 ? { socialAccountIds: selectedAccountIds } : {}),
    };
    if (scheduledAt) {
      payload.scheduledAt = new Date(scheduledAt).toISOString();
    }

    try {
      let res;
      try {
        res = await api.scheduleContent(payload);
      } catch (err) {
        if (err.code === 'SAME_DAY_CONFLICT' && window.confirm(err.message)) {
          res = await api.scheduleContent({ ...payload, confirmSameDay: true });
        } else {
          throw err;
        }
      }
      loadPostIntoEditor({ ...activePost, ...res.content });
      await loadStudio();
      const count = Array.isArray(res.results) ? res.results.length : 1;
      setBanner({
        type: 'success',
        text:
          count > 1
            ? `Scheduled simultaneously across ${count} accounts (${formatDateTime(res.content.scheduledAt)}).`
            : `Scheduled for ${formatDateTime(res.content.scheduledAt)}.`,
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
      const payload =
        selectedAccountIds.length > 0 ? { socialAccountIds: selectedAccountIds } : {};
      const res = await api.publishNow(activePost.id, payload);
      loadPostIntoEditor({ ...activePost, ...res.item });
      await loadStudio();
      if (Array.isArray(res.results) && res.results.length > 1) {
        const succeeded = res.results.filter((r) => r.ok);
        const failed = res.results.filter((r) => !r.ok);
        const okLabels = succeeded.map((r) => `${r.platform} (${r.accountName})`).join(', ');
        if (failed.length === 0) {
          setBanner({
            type: 'success',
            text: `Published simultaneously to ${okLabels}!`,
          });
        } else {
          const failLabels = failed.map((r) => `${r.platform}: ${r.error}`).join(' | ');
          setBanner({
            type: succeeded.length > 0 ? 'success' : 'error',
            text: `Published to ${okLabels || 'none'}. Failed -> ${failLabels}`,
          });
        }
      } else {
        const target = res.item?.targetPlatform || effectivePlatform || 'LinkedIn';
        const label =
          target === 'FACEBOOK' ? 'Facebook Page' : target === 'INSTAGRAM' ? 'Instagram' : 'LinkedIn';
        setBanner({ type: 'success', text: `Published directly to ${label}!` });
      }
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

  async function handleCreatePromoStory() {
    if (!activePost?.id) return;
    setBusy('promoStory');
    setBanner({ type: '', text: '' });
    try {
      const res = await api.generatePromoStoryFromVideo({ videoContentId: activePost.id });
      loadPostIntoEditor(res.item);
      await loadStudio();
      setBanner({
        type: 'success',
        text: 'Created Instagram Promo Story card! Choose your Instagram account below and click Publish Now or Schedule.',
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  const asset = activePost?.mediaAsset;

  return (
    <DashboardShell
      title="Content Studio"
      subtitle="Create AI text posts, swipeable PDF carousels, branded graphic cards, or upload custom images"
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
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">1. Format & AI Generation</h2>

            <div className="mb-4 flex flex-wrap gap-2">
              {[
                { id: 'TEXT', label: 'Text Post', icon: FileText },
                { id: 'CAROUSEL', label: 'PDF Carousel', icon: Layers },
                { id: 'GRAPHIC', label: 'Graphic Card PNG', icon: ImageIcon },
                { id: 'VIDEO', label: 'Short Video Reel (Free MP4)', icon: Video },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = formatMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFormatMode(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-[#0a66c2] bg-blue-50 text-[#0a66c2]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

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

              <div className="sm:col-span-2">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-600">
                    Destination Accounts (Multi-Select: LinkedIn, Facebook, Instagram, TikTok, YouTube Shorts)
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={selectAllConnectedAccounts}
                      className="font-medium text-[#0a66c2] hover:underline"
                    >
                      Select All Connected
                    </button>
                    {selectedAccountIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedAccountIds([])}
                        className="text-slate-500 hover:underline"
                      >
                        Reset to Default
                      </button>
                    )}
                  </div>
                </div>
                {accounts.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500">
                    Default Brand Account (no extra social accounts connected yet).
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {visibleAccounts.map((acc) => {
                      const checked = selectedAccountIds.includes(acc.id);
                      const isConnected = acc.connectionStatus === 'CONNECTED';
                      const isKitTagged =
                        acc.effectiveScheduleConfig?.videoKitEnabled || acc.scheduleConfig?.videoKitEnabled;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => toggleAccountSelection(acc.id)}
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                            checked
                              ? 'border-[#0a66c2] bg-blue-50/70 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                              checked
                                ? 'border-[#0a66c2] bg-[#0a66c2] text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 truncate font-semibold">
                              <span className="truncate">{acc.accountName}</span>
                              {isKitTagged && (
                                <span className="shrink-0 rounded bg-indigo-100 px-1 py-0.2 text-[9px] font-bold text-indigo-800">
                                  3D KIT
                                </span>
                              )}
                            </span>
                            <span className="flex items-center gap-1.5 text-[10px] text-slate-500">
                              <span className="font-semibold uppercase">{acc.platform}</span>
                              <span>·</span>
                              <span className={isConnected ? 'text-emerald-700' : 'text-amber-600'}>
                                {acc.connectionStatus}
                              </span>
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  {selectedAccountIds.length === 0
                    ? 'Using Default Brand Account. Check multiple accounts above to publish or schedule simultaneously.'
                    : `Selected ${selectedAccountIds.length} destination${selectedAccountIds.length > 1 ? 's' : ''}: ${selectedAccounts.map((a) => `${a.platform} (${a.accountName})`).join(', ')}`}
                </p>
                {isInstagramSelected && (
                  <p className="mt-0.5 text-[11px] text-amber-700">
                    Instagram requires visual media (Graphic Card PNG, PDF Carousel, Short Video, or uploaded image).
                  </p>
                )}
                {isTikTokSelected && (
                  <p className="mt-0.5 text-[11px] text-slate-700">
                    TikTok requires Short Video Reel (MP4) format.
                  </p>
                )}
                {isYouTubeSelected && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    YouTube Shorts requires Short Video Reel (MP4) format (#Shorts auto-tagged).
                  </p>
                )}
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
                  placeholder="e.g., 5 mistakes in Node.js job queues"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-medium text-slate-600">Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="EN">English</option>
                    <option value="UR">Roman Urdu</option>
                    <option value="BILINGUAL">Bilingual (EN + Roman Urdu)</option>
                  </select>
                </div>

                {formatMode === 'CAROUSEL' && (
                  <div className="w-28">
                    <label className="mb-1 block text-xs font-medium text-slate-600">Slides</label>
                    <input
                      type="number"
                      min={3}
                      max={8}
                      value={slideCount}
                      onChange={(e) => setSlideCount(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {formatMode === 'VIDEO' && (
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="w-56">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Video Engine
                      </label>
                      <select
                        value={videoEngine}
                        onChange={(e) => handleEngineChange(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="KAAGAZ_3D">Kaagaz 3D Story Studio (Manual FB / IG / YT Only)</option>
                        <option value="AUTO_AGENTIC">Auto (Agentic Director — Unique Every Video)</option>
                        <option value="STORY_EXPLAINER">Editorial Storyteller (Analogy + Diagrams + VS)</option>
                        <option value="REMOTION">Remotion (Karaoke Reel)</option>
                        <option value="BANG_MOTION">Bang Motion (Cinematic GSAP)</option>
                        <option value="CARTOON_3D">Cartoon 3D Diorama (3D World + Characters)</option>
                      </select>
                    </div>
                    <div className="w-44">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Aspect Ratio
                      </label>
                      <select
                        value={aspectRatio}
                        onChange={(e) => {
                          const nextRatio = e.target.value;
                          setAspectRatio(nextRatio);
                          if (nextRatio === '16:9' && targetDurationSec < 90) {
                            setTargetDurationSec(150);
                          } else if (nextRatio === '9:16' && targetDurationSec >= 90) {
                            setTargetDurationSec(45);
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="9:16">9:16 Vertical (Shorts / Reels)</option>
                        <option value="16:9">16:9 Widescreen (YouTube Long)</option>
                      </select>
                    </div>
                    <div className="w-52">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Estimated Length
                      </label>
                      <select
                        value={targetDurationSec}
                        onChange={(e) => {
                          const nextDur = Number(e.target.value);
                          setTargetDurationSec(nextDur);
                          if (nextDur >= 90) {
                            setAspectRatio('16:9');
                          } else {
                            setAspectRatio('9:16');
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value={25}>20–30 sec (Quick Short)</option>
                        <option value={45}>35–55 sec (Default Short)</option>
                        <option value={58}>50–65 sec (Deep Short)</option>
                        <option value={150}>2–3 min (YouTube 16:9 Explainer)</option>
                        <option value={240}>3–4.5 min (YouTube 16:9 Deep Dive)</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={enableTts}
                        onChange={(e) => setEnableTts(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#0a66c2]"
                      />
                      Free Voiceover
                    </label>
                  </div>
                )}
              </div>

              {formatMode === 'VIDEO' && videoEngine === 'KAAGAZ_3D' && (
                <div className="sm:col-span-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-indigo-950">
                        Kaagaz Lab 3D Video Studio Kit (Manual Creation · FB Page, Instagram &amp; YouTube Only)
                      </p>
                      <p className="text-[11px] text-indigo-800">
                        Uses the imported Kaagaz 3D CPU Toon Engine + Multi-Voice Google Studio / Free South-Asian TTS.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSuggestKaagazIdeas}
                      disabled={loadingKaagazIdeas}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3" />
                      {loadingKaagazIdeas ? 'Brainstorming 10 Crises...' : 'Suggest 10 Viral Ideas'}
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-700">Country Setting</label>
                      <select
                        value={kaagazCountry}
                        onChange={(e) => setKaagazCountry(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="Pakistan">Pakistan (15 / 1122)</option>
                        <option value="India">India (112)</option>
                        <option value="UAE">UAE (999)</option>
                        <option value="USA">USA (911)</option>
                        <option value="UK">UK (999)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-700">Story Dialogue Language</label>
                      <select
                        value={kaagazLang}
                        onChange={(e) => {
                          const v = e.target.value;
                          setKaagazLang(v);
                          if (/english/i.test(v)) setLanguage('EN');
                          else setLanguage('UR');
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="Roman Urdu">Roman Urdu</option>
                        <option value="Hindi">Hindi / Hinglish</option>
                        <option value="English">English</option>
                        <option value="Punjabi">Punjabi</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-700">Voice Cast Mode</label>
                      <select
                        value={kaagazVoiceMode}
                        onChange={(e) => setKaagazVoiceMode(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="MULTI">Multi-Character Male/Female Voices</option>
                        <option value="SINGLE">Single Narrator Voice</option>
                      </select>
                    </div>
                  </div>
                  {kaagazIdeas.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-semibold text-indigo-900">
                        Click an idea to load it into Topic:
                      </p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {kaagazIdeas.map((idea, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setTopic(`${idea.title}: ${idea.hookQuestion} (${idea.breakdown})`)}
                            className="rounded-lg border border-indigo-200 bg-white p-2 text-left text-[11px] hover:border-indigo-500 hover:bg-indigo-50"
                          >
                            <span className="font-bold text-slate-900">
                              {idea.recommended ? '⭐ ' : ''}{idea.title}
                            </span>
                            <span className="mt-0.5 block text-indigo-700">{idea.hookQuestion}</span>
                            <span className="mt-0.5 block text-slate-500 line-clamp-1">{idea.breakdown}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(formatMode !== 'VIDEO' || videoEngine !== 'KAAGAZ_3D') && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={useAgenticFunnel}
                    onChange={(e) => setUseAgenticFunnel(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0a66c2]"
                  />
                  <span>
                    <strong>Multi-Agent Director Funnel</strong> (Anti-Repeat Manager + Custom Visuals + QA Critic across all formats)
                  </span>
                </label>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                onClick={handleGenerate}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-4 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {busy === 'generate'
                  ? formatMode === 'VIDEO'
                    ? 'Rendering Free MP4 Video...'
                    : 'Generating...'
                  : formatMode === 'CAROUSEL'
                    ? 'Generate PDF Carousel'
                    : formatMode === 'GRAPHIC'
                      ? 'Generate Graphic Card'
                      : formatMode === 'VIDEO'
                        ? 'Generate Free Short Video (MP4)'
                        : 'Generate Post'}
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                {busy === 'upload' ? 'Uploading...' : 'Attach Image (PNG/JPG)'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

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

          {activePost?.agentTrace && (
            <AgentPipelinePanel
              agentTrace={activePost.agentTrace}
              onRerunStep={handleRerunAgentStep}
              busy={busy}
            />
          )}

          {asset && (
            <div className="rounded-xl border border-blue-200 bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Attached Media: {asset.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {asset.assetType} · {Math.round((asset.sizeBytes || 0) / 1024)} KB ·{' '}
                    {asset.externalUrn ? 'Uploaded to LinkedIn' : 'Will upload automatically on publish'}
                  </p>
                </div>
                {asset.slideData?.renderStatus !== 'RENDERING' && asset.sizeBytes > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {asset.assetType === 'SHORT_VIDEO_MP4' && (
                      <button
                        type="button"
                        onClick={handleCreatePromoStory}
                        disabled={Boolean(busy)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-pink-200 bg-pink-50 px-3 py-1.5 text-xs font-medium text-pink-700 hover:bg-pink-100 disabled:opacity-60"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        {busy === 'promoStory' ? 'Creating Story...' : 'Create IG Promo Story'}
                      </button>
                    )}
                    <a
                      href={api.mediaFileUrl(activePost.id, true)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download{' '}
                      {asset.assetType === 'CAROUSEL_PDF'
                        ? 'PDF'
                        : asset.assetType === 'SHORT_VIDEO_MP4'
                          ? 'MP4 Video'
                          : 'Image'}
                    </a>
                  </div>
                )}
              </div>

              {asset.assetType === 'SHORT_VIDEO_MP4' ? (
                <div className="space-y-4">
                  {asset.slideData?.renderStatus === 'CLEANED' ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                      <p className="font-semibold text-slate-900">
                        Video MP4 Cleaned After 7 Days (Cloud Storage Saved)
                      </p>
                      <p className="mt-1 text-slate-600">
                        This video was already published and automatically cleared from database storage
                        {asset.slideData?.cleanedBytes
                          ? ` (${(asset.slideData.cleanedBytes / (1024 * 1024)).toFixed(2)} MB freed)`
                          : ''}
                        . Your post caption, thumbnail, link, and analytics remain preserved.
                      </p>
                    </div>
                  ) : asset.slideData?.renderStatus === 'FAILED' ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                      <p className="font-semibold">Video Rendering Failed</p>
                      <p className="mt-1">
                        {asset.slideData.renderError || 'Unable to render MP4 video. Please regenerate.'}
                      </p>
                    </div>
                  ) : asset.slideData?.renderStatus === 'RENDERING' || !asset.sizeBytes ? (
                    <div className="flex flex-col items-center justify-center rounded-lg border border-blue-200 bg-slate-950 px-6 py-12 text-center text-white">
                      <div className="mb-3 h-7 w-7 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
                      <p className="text-sm font-semibold text-sky-300">
                        {asset.slideData?.renderEngine === 'KAAGAZ_3D_GH_ACTIONS'
                          ? 'Rendering Kaagaz Lab 3D Animated Video (Python CPU Toon + Multi-Voice + SFX)...'
                          : asset.slideData?.renderEngine === 'STORY_EXPLAINER_GH_ACTIONS'
                            ? 'Rendering Editorial Storyteller HD Video (Analogy + Blueprint Diagrams + VS)...'
                            : asset.slideData?.renderEngine === 'CARTOON_3D_GH_ACTIONS'
                              ? 'Rendering Cartoon 3D Diorama (Three.js 3D World + 2D Cutouts)...'
                              : asset.slideData?.renderEngine === 'BANG_MOTION_GH_ACTIONS'
                                ? 'Rendering Bang Motion GSAP Reel (GitHub Actions 7 GB Runner)...'
                                : asset.slideData?.renderEngine === 'REMOTION_GH_ACTIONS'
                                  ? 'Rendering Remotion HD Reel (GitHub Actions 7 GB Runner)...'
                                  : 'Rendering Motion AI Video + Voiceover...'}
                      </p>
                      <p className="mt-1 max-w-md text-xs text-slate-400">
                        {asset.slideData?.renderEngine === 'KAAGAZ_3D_GH_ACTIONS'
                          ? 'Building 3D cast models, lip-sync, camera shots, HUD crisis cards, and sound effects via kaagaz-lab engine. Takes ~2–4 minutes.'
                          : asset.slideData?.renderEngine === 'STORY_EXPLAINER_GH_ACTIONS'
                            ? 'Directing cream graph-paper analogy hook, dark #0D1117 system diagrams, split-screen VS comparison, highlighter proof card & interactive debate outro with synced captions.'
                            : asset.slideData?.renderEngine === 'CARTOON_3D_GH_ACTIONS'
                              ? 'Building sunlit 3D Three.js diorama courtyard, expressive paper-cutout characters, 3D hero props & synced captions.'
                              : asset.slideData?.renderEngine === 'BANG_MOTION_GH_ACTIONS'
                                ? 'Choreographing continuous camera rig, 3D glass perspective cards, SVG blur entrances, word-synced captions & beat. Short reels take ~1 min; 2–4 min videos take ~3–7 min.'
                                : asset.slideData?.renderEngine === 'REMOTION_GH_ACTIONS'
                                  ? 'Compiling animated 3D UI scenes, millisecond-synced karaoke captions, electronic beat, and SFX cleanly. Short reels take ~1 min; 2–4 min videos take ~3–7 min.'
                                  : 'Building animated camera zoom, code/architecture stage graphics, and AI voiceover cleanly in the background. Preview will load automatically.'}
                      </p>
                      <div className="mt-3 flex items-center gap-3">
                        <span className="text-[11px] font-medium text-slate-400">
                          Elapsed: {Math.floor(renderElapsedSec / 60)}m {renderElapsedSec % 60}s
                        </span>
                        <button
                          type="button"
                          onClick={checkActiveVideoStatus}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-800"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Refresh Status
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950 p-2">
                      <video
                        key={`${activePost.id}-${mediaVersion}`}
                        controls
                        playsInline
                        preload="metadata"
                        src={`${api.mediaFileUrl(activePost.id)}?v=${mediaVersion}`}
                        className="mx-auto max-h-[420px] rounded-lg"
                      />
                    </div>
                  )}
                  {asset.slideData && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
                      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-semibold text-[#0a66c2]">
                        Estimated Length:{' '}
                        {asset.slideData.estimatedDurationSec || asset.slideData.targetDurationSec || 45}s
                      </span>
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-semibold text-slate-700">
                        {asset.slideData.aspectRatio || '9:16'} · 1080p HD
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                        {asset.slideData?.renderEngine === 'KAAGAZ_3D_GH_ACTIONS' ||
                        asset.slideData?.preferredEngine === 'KAAGAZ_3D'
                          ? 'Kaagaz 3D Story Studio'
                          : asset.slideData?.renderEngine === 'STORY_EXPLAINER_GH_ACTIONS' ||
                              asset.slideData?.preferredEngine === 'STORY_EXPLAINER'
                            ? 'Editorial Storyteller'
                            : asset.slideData?.renderEngine === 'CARTOON_3D_GH_ACTIONS' ||
                                asset.slideData?.preferredEngine === 'CARTOON_3D'
                              ? 'Cartoon 3D Diorama'
                              : asset.slideData?.renderEngine === 'BANG_MOTION_GH_ACTIONS' ||
                                  asset.slideData?.preferredEngine === 'BANG_MOTION'
                                ? 'Bang Motion GSAP'
                                : asset.slideData?.renderEngine === 'REMOTION_GH_ACTIONS' ||
                                    asset.slideData?.preferredEngine === 'REMOTION'
                                  ? 'Remotion Reel'
                                  : 'Animated Storytelling Mode'}
                      </span>
                      <span className="text-slate-500">
                        Includes kinetic animations, word-synced captions, synth beat &amp; SFX.
                      </span>
                    </div>
                  )}

                  {activePost?.id && !asset.slideData?.generating && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            Clickbait Cover Thumbnail ({asset.slideData?.aspectRatio === '16:9' ? '1280×720' : '1080×1350'})
                          </p>
                          <p className="text-[11px] text-slate-600">
                            Auto-used on Video Frame 0 (Reels/TikTok/LinkedIn) &amp; YouTube custom thumbnail upload.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {activePost?.agentTrace && (
                            <button
                              type="button"
                              disabled={Boolean(busy) || isGeneratingOrRendering}
                              onClick={() => handleRerunAgentStep('thumbnail_designer', '')}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Regenerate Cover
                            </button>
                          )}
                          <a
                            href={api.mediaThumbnailUrl(activePost.id, true)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                          >
                            <Download className="h-3 w-3" />
                            Download PNG
                          </a>
                        </div>
                      </div>
                      <img
                        src={`${api.mediaThumbnailUrl(activePost.id)}?v=${mediaVersion}-${asset.slideData?.thumbnailSpec?.stylePreset || 'cov'}`}
                        alt="Video Clickbait Thumbnail"
                        className="mx-auto max-h-64 rounded-lg border border-slate-200 shadow-sm object-contain"
                      />
                    </div>
                  )}
                </div>
              ) : asset.slideData?.generating || !asset.sizeBytes ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-blue-200 bg-slate-50 px-6 py-10 text-center">
                  <div className="mb-2 h-6 w-6 animate-spin rounded-full border-2 border-[#0a66c2] border-t-transparent" />
                  <p className="text-xs font-semibold text-slate-800">
                    Agents designing your custom themed {asset.assetType === 'CAROUSEL_PDF' ? 'PDF Carousel' : 'Graphic Card'}...
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Watch each agent complete in the live pipeline panel above. Elapsed: {renderElapsedSec}s
                  </p>
                </div>
              ) : asset.assetType === 'CAROUSEL_PDF' && asset.slideData?.slides ? (
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  <div className="rounded-lg bg-[#0F172A] p-3 text-white">
                    <span className="text-[10px] font-semibold uppercase text-sky-400">Cover</span>
                    <p className="mt-1 text-xs font-bold leading-snug">
                      {asset.slideData.carouselTitle}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-300">{asset.slideData.subtitle}</p>
                  </div>
                  {asset.slideData.slides.map((slide, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <span className="text-[10px] font-semibold uppercase text-[#0a66c2]">
                        {slide.badge || `Slide ${idx + 2}`}
                      </span>
                      <p className="mt-1 text-xs font-semibold text-slate-900">{slide.headline}</p>
                      <p className="mt-1 line-clamp-3 text-[11px] text-slate-600">{slide.body}</p>
                      <p className="mt-1.5 text-[10px] font-medium text-emerald-700">
                        Takeaway: {slide.takeaway}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950/5 p-2">
                  <img
                    src={`${api.mediaFileUrl(activePost.id)}?v=${mediaVersion}`}
                    alt={asset.title}
                    className="mx-auto max-h-96 rounded-lg object-contain"
                  />
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">2. Post Caption &amp; Publishing</h2>
              <div className="flex items-center gap-2">
                {activePost && (
                  <button
                    type="button"
                    onClick={() => setShowPublishedPreview(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#0a66c2] hover:bg-blue-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview Published Look
                  </button>
                )}
                {activePost && <StatusBadge status={activePost.status} />}
              </div>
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
              rows={9}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write or generate LinkedIn post caption..."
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

              {activePost && (
                <Link
                  href={`/app/engagement?contentId=${activePost.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0a66c2] hover:bg-blue-50"
                >
                  <MessageSquareReply className="h-3.5 w-3.5" />
                  Reply to Comment
                </Link>
              )}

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
                    {busy === 'publish'
                      ? 'Publishing...'
                      : selectedAccountIds.length > 1
                        ? `Publish to ${selectedAccountIds.length} Platforms`
                        : 'Publish Now'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Saved & Recent Posts</h2>
            <button
              type="button"
              onClick={() => loadStudio().catch(() => {})}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>
          <div className="max-h-[760px] space-y-2.5 overflow-y-auto pr-1">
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
                  {item.brand?.name} · {item.targetPlatform || 'LINKEDIN'} · {item.contentType}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
      {showPublishedPreview && activePost && (
        <PostPreviewModal
          item={{
            ...activePost,
            title,
            hook,
            body,
            hashtags: hashtagsText
              .split(/[\s,]+/)
              .map((t) => t.trim())
              .filter(Boolean),
            socialAccount: selectedAccount || activePost.socialAccount,
            targetPlatform: effectivePlatform,
          }}
          onClose={() => setShowPublishedPreview(false)}
        />
      )}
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
