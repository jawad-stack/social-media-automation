import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

const TIKTOK_AUTH_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const TIKTOK_API_BASE = 'https://open.tiktokapis.com/v2';
const MAX_SINGLE_CHUNK_BYTES = 64 * 1024 * 1024;
const DEFAULT_CHUNK_SIZE = 10 * 1024 * 1024;

export class TikTokApiError extends Error {
  constructor(
    message,
    { statusCode = 502, category = 'TRANSIENT', code = 'TIKTOK_API_ERROR', details } = {}
  ) {
    super(message);
    this.name = 'TikTokApiError';
    this.statusCode = statusCode;
    this.category = category;
    this.code = code;
    this.details = details;
  }
}

export function generatePkcePair() {
  const codeVerifier = crypto.randomBytes(48).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function buildTikTokAuthorizationUrl({
  clientKey,
  redirectUri,
  state,
  scopes = ['user.info.basic', 'video.upload', 'video.publish'],
  codeChallenge,
}) {
  const url = new URL(TIKTOK_AUTH_URL);
  url.searchParams.set('client_key', clientKey);
  url.searchParams.set('scope', scopes.join(','));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  if (codeChallenge) {
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
  }
  return url.toString();
}

function classifyTikTokError(status, errorCode = '', message = '') {
  const lowerCode = String(errorCode || '').toLowerCase();
  const lowerMsg = String(message || '').toLowerCase();

  if (
    status === 401 ||
    lowerCode === 'access_token_invalid' ||
    lowerCode === 'invalid_grant' ||
    lowerCode === 'scope_not_authorized' ||
    lowerCode === 'scope_permission_missed' ||
    lowerMsg.includes('access token') ||
    lowerMsg.includes('unauthorized')
  ) {
    return 'AUTH_PERMANENT';
  }
  if (status === 429 || lowerCode === 'rate_limit_exceeded') {
    return 'RATE_LIMIT';
  }
  if (
    status === 400 ||
    status === 403 ||
    lowerCode === 'invalid_params' ||
    lowerCode === 'unaudited_client_can_only_post_to_private_accounts' ||
    lowerCode === 'spam_risk_too_many_posts'
  ) {
    return 'VALIDATION';
  }
  return 'TRANSIENT';
}

export function createTikTokClient({ fetchImpl = fetch } = {}) {
  async function parseTikTokResponse(response, label) {
    const rawText = await response.text();
    let payload = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch {
      payload = { rawText };
    }

    const apiErrorCode = payload?.error?.code || payload?.error;
    const apiErrorMsg =
      payload?.error?.message ||
      payload?.error_description ||
      payload?.message ||
      `TikTok ${label} failed (${response.status})`;

    const isSuccessCode = !apiErrorCode || apiErrorCode === 'ok';
    if (!response.ok || !isSuccessCode) {
      const category = classifyTikTokError(response.status, apiErrorCode, apiErrorMsg);
      throw new TikTokApiError(apiErrorMsg, {
        statusCode: response.status || 502,
        category,
        code: apiErrorCode ? `TIKTOK_${String(apiErrorCode).toUpperCase()}` : 'TIKTOK_API_ERROR',
        details: payload,
      });
    }

    return payload;
  }

  async function postForm(path, formBody, label) {
    const body = new URLSearchParams(formBody).toString();
    const res = await fetchImpl(`${TIKTOK_API_BASE}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cache-Control': 'no-cache',
      },
      body,
      signal: AbortSignal.timeout(20000),
    });
    return parseTikTokResponse(res, label);
  }

  async function postJson(path, accessToken, jsonBody, label) {
    const res = await fetchImpl(`${TIKTOK_API_BASE}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(jsonBody || {}),
      signal: AbortSignal.timeout(25000),
    });
    return parseTikTokResponse(res, label);
  }

  async function pollPublishStatus({ publishId, accessToken, maxAttempts = 12, delayMs = 2000 }) {
    for (let i = 0; i < maxAttempts; i += 1) {
      const statusRes = await postJson(
        '/post/publish/status/fetch/',
        accessToken,
        { publish_id: publishId },
        'publish status'
      );
      const status = statusRes?.data?.status;
      if (status === 'PUBLISH_COMPLETE' || status === 'SEND_TO_USER_INBOX') {
        return statusRes.data;
      }
      if (status === 'FAILED') {
        throw new TikTokApiError(
          statusRes?.data?.fail_reason || 'TikTok video processing failed',
          { statusCode: 422, category: 'VALIDATION', code: 'TIKTOK_PUBLISH_FAILED', details: statusRes.data }
        );
      }
      if (i < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
    return { status: 'PROCESSING_IN_BACKGROUND', publish_id: publishId };
  }

  return {
    async exchangeCodeForToken({ code, clientKey, clientSecret, redirectUri, codeVerifier }) {
      const form = {
        client_key: clientKey,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      };
      if (codeVerifier) {
        form.code_verifier = codeVerifier;
      }
      return postForm('/oauth/token/', form, 'token exchange');
    },

    async refreshAccessToken({ refreshToken, clientKey, clientSecret }) {
      return postForm(
        '/oauth/token/',
        {
          client_key: clientKey,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        },
        'token refresh'
      );
    },

    async getUserInfo({ accessToken, scopes = [] }) {
      const hasProfileScope = Array.isArray(scopes) && scopes.includes('user.info.profile');
      const fields = hasProfileScope
        ? 'open_id,union_id,avatar_url,display_name,username'
        : 'open_id,union_id,avatar_url,display_name';
      const url = new URL(`${TIKTOK_API_BASE}/user/info/`);
      url.searchParams.set('fields', fields);
      const res = await fetchImpl(url.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(15000),
      });
      const payload = await parseTikTokResponse(res, 'user info');
      return payload?.data?.user || {};
    },

    async queryCreatorInfo({ accessToken }) {
      try {
        const res = await postJson('/post/publish/creator_info/query/', accessToken, {}, 'creator info');
        return res?.data || {};
      } catch (err) {
        logger.warn('TikTok creator_info query warning', { message: err.message });
        return null;
      }
    },

    /**
     * Upload and publish (or send to user Inbox drafts) an MP4 buffer via TikTok FILE_UPLOAD.
     */
    async publishVideoFromBuffer({
      accessToken,
      title,
      videoBuffer,
      privacyLevel = 'SELF_ONLY',
      mode = 'DIRECT',
    }) {
      const buf = Buffer.isBuffer(videoBuffer) ? videoBuffer : Buffer.from(videoBuffer || []);
      if (buf.length < 4096) {
        throw new TikTokApiError('TikTok requires a valid non-empty MP4 video buffer', {
          statusCode: 400,
          category: 'VALIDATION',
        });
      }

      const totalSize = buf.length;
      const singleChunk = totalSize <= MAX_SINGLE_CHUNK_BYTES;
      const chunkSize = singleChunk ? totalSize : DEFAULT_CHUNK_SIZE;
      const totalChunkCount = singleChunk ? 1 : Math.floor(totalSize / chunkSize);

      const endpoint =
        mode === 'INBOX' ? '/post/publish/inbox/video/init/' : '/post/publish/video/init/';

      const initPayload =
        mode === 'INBOX'
          ? {
              source_info: {
                source: 'FILE_UPLOAD',
                video_size: totalSize,
                chunk_size: chunkSize,
                total_chunk_count: totalChunkCount,
              },
            }
          : {
              post_info: {
                title: String(title || '').slice(0, 2200),
                privacy_level: privacyLevel,
                disable_duet: false,
                disable_comment: false,
                disable_stitch: false,
              },
              source_info: {
                source: 'FILE_UPLOAD',
                video_size: totalSize,
                chunk_size: chunkSize,
                total_chunk_count: totalChunkCount,
              },
            };

      const initRes = await postJson(endpoint, accessToken, initPayload, `video init (${mode})`);
      const publishId = initRes?.data?.publish_id;
      const uploadUrl = initRes?.data?.upload_url;

      if (!publishId || !uploadUrl) {
        throw new TikTokApiError('TikTok init did not return publish_id or upload_url', {
          statusCode: 502,
          category: 'TRANSIENT',
        });
      }

      for (let chunkIdx = 0; chunkIdx < totalChunkCount; chunkIdx += 1) {
        const start = chunkIdx * chunkSize;
        const isLast = chunkIdx === totalChunkCount - 1;
        const end = isLast ? totalSize : start + chunkSize;
        const slice = buf.subarray(start, end);

        const putRes = await fetchImpl(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Length': String(slice.length),
            'Content-Range': `bytes ${start}-${end - 1}/${totalSize}`,
          },
          body: slice,
          signal: AbortSignal.timeout(60000),
        });

        if (!putRes.ok && putRes.status !== 201 && putRes.status !== 206) {
          const errText = await putRes.text().catch(() => '');
          throw new TikTokApiError(
            `TikTok video chunk upload failed (${putRes.status}): ${errText.slice(0, 140)}`,
            { statusCode: putRes.status, category: 'TRANSIENT' }
          );
        }
      }

      const finalState = await pollPublishStatus({ publishId, accessToken });
      return {
        externalPostId: publishId,
        externalPostUrl: null,
        publishStatus: finalState?.status || 'UPLOADED',
        mode,
        privacyLevel: mode === 'INBOX' ? 'INBOX_DRAFT' : privacyLevel,
      };
    },
  };
}
