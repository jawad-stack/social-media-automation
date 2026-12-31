'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Building2, Link2, RefreshCw, ShieldCheck, Unlink, User } from 'lucide-react';
import DashboardShell from '@/components/DashboardShell';
import StatusBadge from '@/components/StatusBadge';
import { formatDateTime } from '@/lib/formatters';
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
  const [message, setMessage] = useState('');

  async function loadAccounts() {
    const [accRes, mRes, tRes, yRes] = await Promise.all([
      api.listAccounts(),
      api.getMetaStatus().catch(() => null),
      api.getTikTokStatus().catch(() => null),
      api.getYouTubeStatus().catch(() => null),
    ]);
    setAccounts(accRes.accounts || []);
    if (mRes) setMetaStatus(mRes);
    if (tRes) setTiktokStatus(tRes);
    if (yRes) setYoutubeStatus(yRes);
  }

  useEffect(() => {
    loadAccounts().catch((err) => setMessage(err.message));
  }, []);

  async function handleConnect(accountType) {
    setMessage('');
    try {
      const res = await api.connectLinkedIn(accountType);
      window.location.href = res.authUrl;
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleConnectMeta() {
    setMessage('');
    try {
      const res = await api.connectMeta();
      window.location.href = res.authUrl;
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleConnectTikTok() {
    setMessage('');
    try {
      const res = await api.connectTikTok();
      window.location.href = res.authUrl;
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function handleConnectYouTube() {
    setMessage('');
    try {
      const res = await api.connectYouTube();
      window.location.href = res.authUrl;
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
                    ? `${activeYouTube.capabilityReason || 'YouTube Shorts upload ready.'}`
                    : 'Connect your YouTube channel to auto-publish your 3 shared 9:16 Bang Motion videos/week as YouTube Shorts.'}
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
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{acc.accountName}</h2>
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
