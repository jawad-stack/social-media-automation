'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Building2,
  CalendarPlus,
  Film,
  Link2,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  User,
} from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime, WEEKDAY_NAMES } from '@/lib/formatters';
import { api } from '@/services/api';

function AccountsInner() {
  const searchParams = useSearchParams();
  const oauthStatus = searchParams.get('oauth');
  const oauthReason = searchParams.get('reason');
  const oauthPlatform = searchParams.get('platform');

  const [accounts, setAccounts] = useState([]);
  const [metaStatus, setMetaStatus] = useState(null);
  const [tiktokStatus, setTiktokStatus] = useState(null);
  const [youtubeStatus, setYoutubeStatus] = useState(null);
  const [scheduleForms, setScheduleForms] = useState({});
  const [savingScheduleId, setSavingScheduleId] = useState('');
  const [schedulingNow, setSchedulingNow] = useState('');
  const [connectAsManualVideoKit, setConnectAsManualVideoKit] = useState(true);
  const [editingNameId, setEditingNameId] = useState('');
  const [editingNameValue, setEditingNameValue] = useState('');
  const [message, setMessage] = useState('');

  async function loadAccounts() {
    const [accRes, mRes, tRes, yRes] = await Promise.all([
      api.listAccounts(),
      api.getMetaStatus().catch(() => null),
      api.getTikTokStatus().catch(() => null),
      api.getYouTubeStatus().catch(() => null),
    ]);
    const list = accRes.accounts || [];
    setAccounts(list);
    const cfgMap = {};
    for (const acc of list) {
      cfgMap[acc.id] = { ...(acc.effectiveScheduleConfig || acc.scheduleConfig || {}) };
    }
    setScheduleForms(cfgMap);
    if (mRes) setMetaStatus(mRes);
    if (tRes) setTiktokStatus(tRes);
    if (yRes) setYoutubeStatus(yRes);
  }

  function updateScheduleField(accountId, key, value) {
    setScheduleForms((prev) => ({
      ...prev,
      [accountId]: { ...(prev[accountId] || {}), [key]: value },
    }));
  }

  function toggleScheduleDay(accountId, key, dayIdx) {
    const current = scheduleForms[accountId]?.[key] || [];
    const next = current.includes(dayIdx)
      ? current.filter((d) => d !== dayIdx)
      : [...current, dayIdx].sort((a, b) => a - b);
    if (next.length > 0) {
      updateScheduleField(accountId, key, next);
    }
  }

  async function handleSaveScheduleConfig(acc) {
    const cfg = scheduleForms[acc.id];
    if (!cfg) return;
    setSavingScheduleId(acc.id);
    setMessage('');
    try {
      const payload =
        acc.platform === 'YOUTUBE'
          ? {
              minGapHours: Math.max(6, Number(cfg.minGapHours) || 6),
              shortsEnabled: cfg.shortsEnabled !== false,
              shortsPostsPerWeek: Number(cfg.shortsPostsPerWeek) || 6,
              shortsPostingDays: cfg.shortsPostingDays || [1, 2, 3, 4, 5, 6],
              shortsPostingTime: cfg.shortsPostingTime || '11:00',
              longFormEnabled: cfg.longFormEnabled !== false,
              longFormPostsPerWeek: Number(cfg.longFormPostsPerWeek) || 2,
              longFormDays: cfg.longFormDays || [3, 0],
              longFormTime: cfg.longFormTime || '19:00',
              longFormDurationSec: Number(cfg.longFormDurationSec) || 150,
              longFormRenderEngine: cfg.longFormRenderEngine || 'STORY_EXPLAINER',
              shareLongFormToIgStory: cfg.shareLongFormToIgStory !== false,
            }
          : {
              minGapHours: Math.max(6, Number(cfg.minGapHours) || 6),
              shortsPostsPerWeek: Number(cfg.shortsPostsPerWeek) || 6,
              shortsPostingDays: cfg.shortsPostingDays || [1, 2, 3, 4, 5, 6],
              shortsPostingTime: cfg.shortsPostingTime || '15:00',
            };
      await api.setAccountScheduleConfig(acc.id, payload);
      await loadAccounts();
      setMessage(
        `Saved ${acc.platform} cadence settings (>=${payload.minGapHours}h same-platform upload gap enforced).`
      );
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSavingScheduleId('');
    }
  }

  async function handleRunWeekSchedule(mode) {
    setSchedulingNow(mode);
    setMessage('');
    try {
      const body =
        mode === 'TT_YT'
          ? { platforms: ['TIKTOK', 'YOUTUBE', 'INSTAGRAM_STORIES'], ignorePause: true }
          : { ignorePause: true };
      const res = await api.generateWeekSchedule(body);
      const parts = [];
      for (const m of res?.metaAccounts || []) {
        const longCount = m.longForm?.scheduled ? ` + ${m.longForm.scheduled} Long-Form` : '';
        const storyCount = m.stories?.scheduled ? ` + ${m.stories.scheduled} IG Stories` : '';
        if (m.scheduled || m.longForm?.scheduled || m.stories?.scheduled) {
          parts.push(
            `${m.platform}: ${m.scheduled || 0} scheduled${m.reused ? ` (${m.reused} reused)` : ''}${longCount}${storyCount}`
          );
        }
      }
      setMessage(
        parts.length
          ? `Autopilot scheduled -> ${parts.join(' | ')}`
          : 'Weekly schedule check completed (all active slots already filled).'
      );
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSchedulingNow('');
    }
  }

  useEffect(() => {
    loadAccounts().catch((err) => setMessage(err.message));
  }, []);

  async function handleConnect(accountType, opts = {}) {
    setMessage('');
    try {
      const res = await api.connectLinkedIn(accountType, opts);
      window.location.href = res.authUrl;
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleConnectMeta(opts = {}) {
    setMessage('');
    try {
      const res = await api.connectMeta(opts);
      window.location.href = res.authUrl;
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleConnectTikTok(opts = {}) {
    setMessage('');
    try {
      const res = await api.connectTikTok(opts);
      window.location.href = res.authUrl;
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleConnectYouTube(opts = {}) {
    setMessage('');
    try {
      const res = await api.connectYouTube(opts);
      window.location.href = res.authUrl;
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleRenameAccount(accountId) {
    const trimmed = editingNameValue.trim();
    if (!trimmed) return;
    try {
      await api.updateAccount(accountId, { accountName: trimmed });
      setEditingNameId('');
      setEditingNameValue('');
      await loadAccounts();
      setMessage(`Renamed account label to "${trimmed}".`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleToggleVideoKit(acc) {
    const current = Boolean(acc.effectiveScheduleConfig?.videoKitEnabled ?? acc.scheduleConfig?.videoKitEnabled);
    try {
      await api.updateAccount(acc.id, {
        videoKitEnabled: !current,
      });
      await loadAccounts();
      setMessage(
        !current
          ? `${acc.accountName} assigned to Kaagaz 3D Video Kit (toggle Weekly Auto-Schedule to auto-create & auto-publish Kaagaz 3D videos).`
          : `${acc.accountName} switched back to standard video engine.`
      );
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleDeleteAccount(acc) {
    if (!window.confirm(`Remove "${acc.accountName}" (${acc.platform}) from connected accounts?`)) {
      return;
    }
    try {
      await api.deleteAccount(acc.id);
      await loadAccounts();
      setMessage(`Removed account "${acc.accountName}".`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleValidate(id) {
    try {
      await api.validateAccount(id);
      await loadAccounts();
      setMessage('Account connection and permissions re-validated.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleDisconnect(id) {
    try {
      await api.disconnectAccount(id);
      await loadAccounts();
      setMessage('Social account disconnected and tokens cleared.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <DashboardShell
      title="Social Accounts"
      subtitle="Manage OAuth connections, token expiry, and publishing permissions separately for Personal & Organization"
    >
      {oauthStatus === 'success' && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {oauthPlatform === 'META'
            ? 'Facebook Page & Instagram Business OAuth connection completed.'
            : oauthPlatform === 'TIKTOK'
              ? 'TikTok creator OAuth connection completed and verified.'
              : oauthPlatform === 'YOUTUBE'
                ? 'YouTube channel OAuth connection completed and verified.'
                : 'LinkedIn OAuth connection completed and verified.'}
        </div>
      )}
      {oauthStatus === 'error' && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          OAuth error: {oauthReason || 'Authorization failed'}.
        </div>
      )}
      {message && (
        <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          {message}
        </div>
      )}

      {/* Weekly Cross-Platform Cadence Actions */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Cross-Platform Autopilot Cadence (6h Min Platform Gap)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Short-Form Reels/Shorts/TikToks reuse the shared weekly video &amp; topic pool (5–7/wk,
              min 6h between same-platform uploads). YouTube Long-Form publishes on configurable fixed
              days &amp; auto-creates Instagram Promo Stories.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleRunWeekSchedule('TT_YT')}
              disabled={Boolean(schedulingNow)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#004182] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {schedulingNow === 'TT_YT'
                ? 'Scheduling TikTok & YouTube...'
                : 'Schedule TikTok & YouTube Now'}
            </button>
            <button
              type="button"
              onClick={() => handleRunWeekSchedule('ALL')}
              disabled={Boolean(schedulingNow)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              {schedulingNow === 'ALL' ? 'Filling All...' : 'Fill Full Week (All Platforms)'}
            </button>
          </div>
        </div>
      </div>

      {/* Attach Multiple Accounts Per Platform */}
      <div className="mb-6 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Film className="h-4 w-4 text-indigo-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Attach Multiple Accounts Per Platform (2+ Accounts Supported)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Connect additional Facebook Pages, Instagram accounts, YouTube channels, TikTok accounts,
              or LinkedIn profiles without overwriting existing ones. Use the toggle below when onboarding
              new accounts solely for manual <strong>Kaagaz 3D Video Studio Kit</strong> creation.
            </p>
            <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-950">
              <input
                type="checkbox"
                checked={connectAsManualVideoKit}
                onChange={(e) => setConnectAsManualVideoKit(e.target.checked)}
                className="h-3.5 w-3.5 accent-indigo-600"
              />
              Attach new FB Page / Instagram / YouTube as{' '}
              <strong>Manual-Only Video Studio Kit</strong> (Weekly Autopilot OFF)
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                handleConnectMeta({
                  addAccount: true,
                  manualOnly: connectAsManualVideoKit,
                  videoKit: connectAsManualVideoKit,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              + Add FB Page &amp; IG
            </button>
            <button
              type="button"
              onClick={() =>
                handleConnectMeta({
                  addAccount: true,
                  reauth: true,
                  manualOnly: connectAsManualVideoKit,
                  videoKit: connectAsManualVideoKit,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="Prompt Facebook password / switch FB login session"
            >
              Switch FB Account
            </button>
            <button
              type="button"
              onClick={() =>
                handleConnectYouTube({
                  addAccount: true,
                  manualOnly: connectAsManualVideoKit,
                  videoKit: connectAsManualVideoKit,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
            >
              <Plus className="h-3.5 w-3.5" />
              + Add YouTube Channel
            </button>
            <button
              type="button"
              onClick={() =>
                handleConnectTikTok({
                  addAccount: true,
                  manualOnly: connectAsManualVideoKit,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              + Add TikTok
            </button>
            <button
              type="button"
              onClick={() =>
                handleConnect('PERSONAL', {
                  addAccount: true,
                  manualOnly: connectAsManualVideoKit,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-[#0a66c2] hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" />
              + Add LinkedIn Personal
            </button>
            <button
              type="button"
              onClick={() =>
                handleConnect('ORGANIZATION', {
                  addAccount: true,
                  manualOnly: connectAsManualVideoKit,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-[#0a66c2] hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" />
              + Add LinkedIn Page
            </button>
          </div>
        </div>
      </div>

      {/* Meta (Facebook Pages & Instagram Business) Connect Banner */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Meta Graph API — Facebook Pages & Instagram Business
              </h2>
              {metaStatus && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    metaStatus.configured
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {metaStatus.configured ? 'Credentials Configured' : 'Needs Meta App Keys'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              One OAuth connection links your managed Facebook Pages and any connected Instagram
              Business/Creator account for automated PNG card and carousel publishing.
            </p>
          </div>
          <button
            onClick={handleConnectMeta}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Link2 className="h-3.5 w-3.5" />
            Connect Facebook & Instagram
          </button>
        </div>

        {metaStatus && (!metaStatus.configured || !metaStatus.isPublicMediaReady) && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-1">
            {!metaStatus.configured && (
              <p>
                <strong>Missing on backend:</strong> Set{' '}
                <code>{metaStatus.missingVars?.join(', ') || 'META_APP_ID, META_APP_SECRET'}</code>{' '}
                and add Valid OAuth Redirect URI{' '}
                <code className="break-all">{metaStatus.redirectUri}</code> in your Meta Business App.
              </p>
            )}
            {!metaStatus.isPublicMediaReady && (
              <p>
                <strong>Instagram Image URL check:</strong>{' '}
                <code>PUBLIC_API_BASE_URL</code> is currently{' '}
                <code>{metaStatus.publicApiBaseUrl}</code>. Set it to your live HTTPS backend URL on
                Render so Instagram can fetch rendered PNG slides.
              </p>
            )}
          </div>
        )}
      </div>

      {/* TikTok Connect Banner */}
      {(() => {
        const tiktokAccounts = accounts.filter((a) => a.platform === 'TIKTOK');
        const activeTikTok =
          tiktokAccounts.find((a) => a.connectionStatus === 'CONNECTED') || tiktokAccounts[0] || null;
        const isTikTokConnected = activeTikTok?.connectionStatus === 'CONNECTED';
        return (
          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    TikTok Login Kit &amp; Content Posting API v2
                  </h2>
                  {tiktokStatus && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        tiktokStatus.configured
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {tiktokStatus.configured ? 'Credentials Configured' : 'Needs TikTok Keys'}
                    </span>
                  )}
                  {activeTikTok && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isTikTokConnected
                          ? 'bg-slate-950 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isTikTokConnected
                        ? `Connected: ${activeTikTok.accountName}`
                        : `${activeTikTok.accountName} (${activeTikTok.connectionStatus})`}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {isTikTokConnected
                    ? `Authorized scopes: ${activeTikTok.permissions?.join(', ') || 'user.info.basic'}. ${activeTikTok.capabilityReason || ''}`
                    : 'Connect your TikTok creator account to auto-publish or send your 3 shared Bang Motion Reels/week directly to TikTok.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleConnectTikTok}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {isTikTokConnected ? 'Reconnect TikTok' : 'Connect TikTok'}
                </button>
                {activeTikTok && activeTikTok.connectionStatus !== 'DISCONNECTED' && (
                  <>
                    <button
                      onClick={() => handleValidate(activeTikTok.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Validate
                    </button>
                    <button
                      onClick={() => handleDisconnect(activeTikTok.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </>
                )}
              </div>
            </div>

            {tiktokStatus && !tiktokStatus.configured && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <strong>Missing on backend:</strong> Set{' '}
                <code>{tiktokStatus.missingVars?.join(', ') || 'TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET'}</code>{' '}
                and add Redirect URI <code className="break-all">{tiktokStatus.redirectUri}</code> in TikTok Developers.
              </div>
            )}
          </div>
        );
      })()}

      {/* YouTube Shorts Connect Banner */}
      {(() => {
        const youtubeAccounts = accounts.filter((a) => a.platform === 'YOUTUBE');
        const activeYouTube =
          youtubeAccounts.find((a) => a.connectionStatus === 'CONNECTED') ||
          youtubeAccounts[0] ||
          null;
        const isYouTubeConnected = activeYouTube?.connectionStatus === 'CONNECTED';
        return (
          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    YouTube Data API v3 — YouTube Shorts
                  </h2>
                  {youtubeStatus && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        youtubeStatus.configured
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {youtubeStatus.configured
                        ? 'Credentials Configured'
                        : 'Needs Google OAuth Keys'}
                    </span>
                  )}
                  {activeYouTube && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isYouTubeConnected
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isYouTubeConnected
                        ? `Connected: ${activeYouTube.accountName}`
                        : `${activeYouTube.accountName} (${activeYouTube.connectionStatus})`}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {isYouTubeConnected
                    ? `${activeYouTube.capabilityReason || 'YouTube upload ready.'}`
                    : 'Connect your YouTube channel to auto-publish 5–7 YouTube Shorts/wk + 2 configurable Long-Form (16:9) videos/wk.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleConnectYouTube}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {isYouTubeConnected ? 'Reconnect YouTube' : 'Connect YouTube'}
                </button>
                {activeYouTube && activeYouTube.connectionStatus !== 'DISCONNECTED' && (
                  <>
                    <button
                      onClick={() => handleValidate(activeYouTube.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Validate
                    </button>
                    <button
                      onClick={() => handleDisconnect(activeYouTube.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </>
                )}
              </div>
            </div>

            {youtubeStatus && !youtubeStatus.configured && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <strong>Missing on backend:</strong> Set{' '}
                <code>
                  {youtubeStatus.missingVars?.join(', ') ||
                    'YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET'}
                </code>{' '}
                and add Authorized Redirect URI{' '}
                <code className="break-all">{youtubeStatus.redirectUri}</code> in Google Cloud
                Console.
              </div>
            )}
          </div>
        );
      })()}

      <div className="grid gap-6 md:grid-cols-2">
        {accounts.map((acc) => {
          const isPersonal = acc.accountType === 'PERSONAL';
          const isMeta = acc.platform === 'FACEBOOK' || acc.platform === 'INSTAGRAM';
          const isTikTok = acc.platform === 'TIKTOK';
          const isYouTube = acc.platform === 'YOUTUBE';
          return (
            <div key={acc.id} className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                      isTikTok
                        ? 'bg-slate-950 text-white'
                        : isYouTube
                          ? 'bg-red-600 text-white'
                          : 'bg-blue-50 text-[#0a66c2]'
                    }`}
                  >
                    {isTikTok ? (
                      <span className="text-xs font-bold tracking-tight">TT</span>
                    ) : isYouTube ? (
                      <span className="text-xs font-bold tracking-tight">YT</span>
                    ) : isPersonal ? (
                      <User className="h-5 w-5" />
                    ) : (
                      <Building2 className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {editingNameId === acc.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            value={editingNameValue}
                            onChange={(e) => setEditingNameValue(e.target.value)}
                            className="rounded border border-slate-300 px-2 py-0.5 text-sm font-semibold text-slate-900"
                            placeholder="Account label"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameAccount(acc.id)}
                            className="rounded bg-[#0a66c2] px-2 py-0.5 text-[11px] font-medium text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNameId('')}
                            className="text-[11px] text-slate-500"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <h2 className="text-base font-semibold text-slate-900">{acc.accountName}</h2>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNameId(acc.id);
                              setEditingNameValue(acc.accountName);
                            }}
                            title="Rename account label"
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          isTikTok
                            ? 'bg-slate-950 text-white'
                            : isYouTube
                              ? 'bg-red-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {acc.platform}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {isMeta
                        ? acc.platform === 'INSTAGRAM'
                          ? 'Instagram Business'
                          : 'Facebook Page'
                        : isTikTok
                          ? 'TikTok Creator'
                          : isYouTube
                            ? 'YouTube Channel'
                            : isPersonal
                              ? 'Personal Profile'
                              : 'Organization / Company Page'}
                    </p>
                  </div>
                </div>
                <StatusBadge status={acc.connectionStatus} />
              </div>

              <dl className="space-y-2 text-xs text-slate-600">
                <div className="flex justify-between">
                  <dt className="font-medium text-slate-500">Direct API Publishing</dt>
                  <dd className="font-semibold text-slate-900">
                    {acc.publishingEnabled ? 'Enabled' : 'Disabled (Manual Queue)'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="font-medium text-slate-500">Weekly Auto-Schedule</dt>
                  <dd>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.setAccountAutoSchedule(acc.id, !acc.autoScheduleEnabled);
                          await loadAccounts();
                          setMessage(
                            `${acc.accountName} weekly autopilot ${!acc.autoScheduleEnabled ? 'enabled' : 'paused'}.`
                          );
                        } catch (err) {
                          setMessage(err.message);
                        }
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        acc.autoScheduleEnabled !== false
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {acc.autoScheduleEnabled !== false ? 'Enabled (Click to Pause)' : 'Paused (Manual Only)'}
                    </button>
                  </dd>
                </div>
                {(isMeta || isYouTube) && (
                  <div className="flex justify-between">
                    <dt className="font-medium text-slate-500">Kaagaz 3D Video Kit</dt>
                    <dd>
                      <button
                        type="button"
                        onClick={() => handleToggleVideoKit(acc)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          acc.effectiveScheduleConfig?.videoKitEnabled || acc.scheduleConfig?.videoKitEnabled
                            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {acc.effectiveScheduleConfig?.videoKitEnabled || acc.scheduleConfig?.videoKitEnabled
                          ? acc.autoScheduleEnabled !== false
                            ? 'Kaagaz 3D (Auto-Publish)'
                            : 'Kaagaz 3D (Manual Only)'
                          : 'Not Assigned (Click to Assign)'}
                      </button>
                    </dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="font-medium text-slate-500">Token Expiry</dt>
                  <dd>
                    {acc.tokenExpiresAt
                      ? `${formatDateTime(acc.tokenExpiresAt)} (${acc.expiresInDays}d)`
                      : isMeta && acc.connectionStatus === 'CONNECTED'
                        ? 'Long-lived Page Token'
                        : 'Not connected'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="font-medium text-slate-500">Granted Scopes</dt>
                  <dd className="text-right">
                    {acc.permissions?.length ? acc.permissions.join(', ') : 'None'}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Capability Note</dt>
                  <dd className="mt-1 rounded-lg bg-slate-50 p-2 text-slate-700">
                    {acc.capabilityReason || 'Ready to connect via official OAuth 2.0.'}
                  </dd>
                </div>
              </dl>

              {(isTikTok || isYouTube) && scheduleForms[acc.id] && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-900">
                      {isYouTube
                        ? 'YouTube Shorts + Long-Form Fixed Schedule'
                        : 'TikTok Short-Form Cadence'}
                    </h3>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      Min {scheduleForms[acc.id].minGapHours || 6}h gap enforced
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Short-Form Posts / Week (5–7)
                      </label>
                      <select
                        value={scheduleForms[acc.id].shortsPostsPerWeek || 6}
                        onChange={(e) => {
                          const count = Number(e.target.value);
                          updateScheduleField(acc.id, 'shortsPostsPerWeek', count);
                          if (count >= 7) {
                            updateScheduleField(acc.id, 'shortsPostingDays', [0, 1, 2, 3, 4, 5, 6]);
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value={5}>5 Shorts / week</option>
                        <option value={6}>6 Shorts / week (Mon–Sat)</option>
                        <option value={7}>7 Shorts / week (Daily)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Shorts Time (24h)
                      </label>
                      <input
                        type="time"
                        value={scheduleForms[acc.id].shortsPostingTime || (isYouTube ? '11:00' : '15:00')}
                        onChange={(e) =>
                          updateScheduleField(acc.id, 'shortsPostingTime', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Short-Form Days
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {WEEKDAY_NAMES.map((dayName, idx) => {
                        const active = (scheduleForms[acc.id].shortsPostingDays || []).includes(idx);
                        return (
                          <button
                            key={dayName}
                            type="button"
                            onClick={() =>
                              toggleScheduleDay(acc.id, 'shortsPostingDays', idx)
                            }
                            className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                              active
                                ? 'border-[#0a66c2] bg-blue-50 text-[#0a66c2]'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {dayName.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isYouTube && (
                    <div className="space-y-3 border-t border-slate-200 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={scheduleForms[acc.id].longFormEnabled !== false}
                            onChange={(e) =>
                              updateScheduleField(acc.id, 'longFormEnabled', e.target.checked)
                            }
                          />
                          YouTube Long-Form (16:9 Widescreen)
                        </label>
                        <label className="flex items-center gap-1.5 text-[11px] font-medium text-pink-700">
                          <input
                            type="checkbox"
                            checked={scheduleForms[acc.id].shareLongFormToIgStory !== false}
                            onChange={(e) =>
                              updateScheduleField(
                                acc.id,
                                'shareLongFormToIgStory',
                                e.target.checked
                              )
                            }
                          />
                          Auto-share to IG Stories
                        </label>
                      </div>

                      {scheduleForms[acc.id].longFormEnabled !== false && (
                        <>
                          <div className="grid gap-2.5 sm:grid-cols-3">
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                                Long Videos / Week
                              </label>
                              <select
                                value={scheduleForms[acc.id].longFormPostsPerWeek || 2}
                                onChange={(e) =>
                                  updateScheduleField(
                                    acc.id,
                                    'longFormPostsPerWeek',
                                    Number(e.target.value)
                                  )
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                              >
                                <option value={1}>1 / week</option>
                                <option value={2}>2 / week (Recommended)</option>
                                <option value={3}>3 / week</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                                Fixed Release Time
                              </label>
                              <input
                                type="time"
                                value={scheduleForms[acc.id].longFormTime || '19:00'}
                                onChange={(e) =>
                                  updateScheduleField(acc.id, 'longFormTime', e.target.value)
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                                Style &amp; Length
                              </label>
                              <select
                                value={scheduleForms[acc.id].longFormRenderEngine || 'STORY_EXPLAINER'}
                                onChange={(e) =>
                                  updateScheduleField(
                                    acc.id,
                                    'longFormRenderEngine',
                                    e.target.value
                                  )
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                              >
                                <option value="AUTO_AGENTIC">Auto (Agentic Director — Unique Every Video)</option>
                                <option value="STORY_EXPLAINER">Editorial Storyteller (150s)</option>
                                <option value="BANG_MOTION">Bang Motion (150s)</option>
                                <option value="CARTOON_3D">Cartoon 3D Diorama</option>
                                <option value="REMOTION">Remotion Explainer</option>
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-600">
                              Fixed Long-Form Days (default Wed &amp; Sun)
                            </label>
                            <div className="flex flex-wrap gap-1">
                              {WEEKDAY_NAMES.map((dayName, idx) => {
                                const active = (scheduleForms[acc.id].longFormDays || []).includes(
                                  idx
                                );
                                return (
                                  <button
                                    key={dayName}
                                    type="button"
                                    onClick={() => toggleScheduleDay(acc.id, 'longFormDays', idx)}
                                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                                      active
                                        ? 'border-red-600 bg-red-50 text-red-700'
                                        : 'border-slate-200 bg-white text-slate-600'
                                    }`}
                                  >
                                    {dayName.slice(0, 3)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSaveScheduleConfig(acc)}
                      disabled={savingScheduleId === acc.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingScheduleId === acc.id ? 'Saving...' : 'Save Cadence'}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <button
                  onClick={() =>
                    isMeta
                      ? handleConnectMeta()
                      : isTikTok
                        ? handleConnectTikTok()
                        : isYouTube
                          ? handleConnectYouTube()
                          : handleConnect(acc.accountType)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a66c2] px-3 py-2 text-xs font-medium text-white hover:bg-[#004182]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {acc.connectionStatus === 'CONNECTED'
                    ? 'Reconnect'
                    : isMeta
                      ? 'Connect Meta'
                      : isTikTok
                        ? 'Connect TikTok'
                        : isYouTube
                          ? 'Connect YouTube'
                          : 'Connect LinkedIn'}
                </button>

                {acc.connectionStatus !== 'DISCONNECTED' && (
                  <>
                    <button
                      onClick={() => handleValidate(acc.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Validate
                    </button>
                    <button
                      onClick={() => handleDisconnect(acc.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </>
                )}
                <button
                  onClick={() => handleDeleteAccount(acc)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                  title="Remove account card permanently"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </DashboardShell>
  );
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading accounts...</div>}>
      <AccountsInner />
    </Suspense>
  );
}
