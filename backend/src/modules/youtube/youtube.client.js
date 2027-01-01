import { AppError } from '../../utils/errors.js';
import { generatePkcePair } from '../tiktok/tiktok.client.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YOUTUBE_UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos';

export { generatePkcePair };

export class YouTubeApiError extends AppError {
  constructor(
    message,
    { statusCode = 502, category = 'TRANSIENT', code = 'YOUTUBE_API_ERROR', details } = {}
  ) {
    super(message, statusCode, code, details);
    this.category = category;
  }
}

export function buildYouTubeAuthorizationUrl({
  clientId,
  redirectUri,
  state,
  scopes = [
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube.readonly',
  ],
  codeChallenge,
  selectAccount = true,
}) {
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', scopes.join(' '));
  url.searchParams.set('state', state);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', selectAccount ? 'select_account consent' : 'consent');
  url.searchParams.set('include_granted_scopes', 'true');
  if (codeChallenge) {
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
  }
  return url.toString();
}

function classifyGoogleError(status, reason = '', message = '') {
  const lowerReason = String(reason || '').toLowerCase();
  const lowerMsg = String(message || '').toLowerCase();

  if (
    status === 401 ||
    lowerReason === 'invalid_grant' ||
    lowerReason === 'unauthorized' ||
    lowerReason === 'autherror' ||
    lowerMsg.includes('invalid credentials') ||
    lowerMsg.includes('token has been expired or revoked')
  ) {
    return 'AUTH_PERMANENT';
  }
  if (
    status === 429 ||
    lowerReason === 'quotaexceeded' ||
    lowerReason === 'ratelimitexceeded' ||
    lowerReason === 'userratelimitexceeded'
  ) {
    return 'RATE_LIMIT';
  }
  if (status === 400 || status === 403 || status === 404) {
    return 'VALIDATION';
  }
  return 'TRANSIENT';
}

async function parseGoogleResponse(response, label) {
  const rawText = await response.text();
  let payload = {};
  try {
    payload = rawText ? JSON.parse(rawText) : {};
  } catch {
    payload = { rawText };
  }

  if (!response.ok) {
    const googleError = payload?.error;
    const reason =
      googleError?.errors?.[0]?.reason ||
      (typeof googleError === 'string' ? googleError : '') ||
      '';
    const message =
      googleError?.message ||
      payload?.error_description ||
      `YouTube ${label} failed (${response.status})`;
    throw new YouTubeApiError(message, {
      statusCode: response.status || 502,
      category: classifyGoogleError(response.status, reason, message),
      code: reason ? `YOUTUBE_${String(reason).toUpperCase()}` : 'YOUTUBE_API_ERROR',
      details: payload,
    });
  }

  return payload;
}

export function normalizeShortMetadata({ title, description, tags = [], isShort = true }) {
  const rawTitle = String(title || (isShort ? 'YouTube Short' : 'YouTube Video'))
    .replace(/\s+/g, ' ')
    .trim();
  const safeTitle = rawTitle.slice(0, 100) || (isShort ? 'YouTube Short' : 'YouTube Video');

  let safeDescription = String(description || '').trim();
  if (isShort && !/#shorts\b/i.test(safeDescription)) {
    safeDescription = safeDescription ? `${safeDescription}\n\n#Shorts` : '#Shorts';
  }
  safeDescription = safeDescription.slice(0, 5000);

  const normalizedTags = [
    ...new Set([
      ...(isShort ? ['Shorts'] : []),
      ...tags.map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean),
    ]),
  ].slice(0, 25);

  return {
    title: safeTitle,
    description: safeDescription,
    tags: normalizedTags,
  };
}

export function createYouTubeClient({ fetchImpl = fetch } = {}) {
  async function postForm(url, formBody, label) {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(formBody).toString(),
      signal: AbortSignal.timeout(20000),
    });
    return parseGoogleResponse(res, label);
  }

  return {
    async exchangeCodeForToken({ code, clientId, clientSecret, redirectUri, codeVerifier }) {
      const form = {
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      };
      if (codeVerifier) {
        form.code_verifier = codeVerifier;
      }
      return postForm(GOOGLE_TOKEN_URL, form, 'token exchange');
    },

    async refreshAccessToken({ refreshToken, clientId, clientSecret }) {
      return postForm(
        GOOGLE_TOKEN_URL,
        {
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
        },
        'token refresh'
      );
    },

    async getMyChannel({ accessToken }) {
      const url = new URL(`${YOUTUBE_API_BASE}/channels`);
      url.searchParams.set('part', 'snippet');
      url.searchParams.set('mine', 'true');
      const res = await fetchImpl(url.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(15000),
      });
      const payload = await parseGoogleResponse(res, 'channel lookup');
      const item = payload?.items?.[0];
      if (!item) {
        throw new YouTubeApiError(
          'No YouTube channel found on this Google account. Create a YouTube channel first and reconnect.',
          { statusCode: 400, category: 'VALIDATION', code: 'YOUTUBE_CHANNEL_NOT_FOUND' }
        );
      }
      return {
        channelId: item.id,
        title: item.snippet?.title || 'YouTube Channel',
        customUrl: item.snippet?.customUrl || null,
      };
    },

    async uploadShortVideo({
      accessToken,
      title,
      description,
      tags = [],
      videoBuffer,
      privacyStatus = 'public',
      isShort = true,
    }) {
      const buf = Buffer.isBuffer(videoBuffer) ? videoBuffer : Buffer.from(videoBuffer || []);
      if (buf.length < 4096) {
        throw new YouTubeApiError('YouTube upload requires a valid non-empty MP4 video buffer', {
          statusCode: 400,
          category: 'VALIDATION',
        });
      }

      const meta = normalizeShortMetadata({ title, description, tags, isShort });

      const initRes = await fetchImpl(
        `${YOUTUBE_UPLOAD_URL}?uploadType=resumable&part=snippet,status`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json; charset=UTF-8',
            'X-Upload-Content-Length': String(buf.length),
            'X-Upload-Content-Type': 'video/mp4',
          },
          body: JSON.stringify({
            snippet: {
              title: meta.title,
              description: meta.description,
              tags: meta.tags,
              categoryId: '28',
            },
            status: {
              privacyStatus,
              selfDeclaredMadeForKids: false,
            },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );

      if (!initRes.ok) {
        await parseGoogleResponse(initRes, 'resumable upload init');
      }

      const uploadUrl = initRes.headers.get('location');
      if (!uploadUrl) {
        throw new YouTubeApiError('YouTube did not return resumable upload Location header', {
          statusCode: 502,
          category: 'TRANSIENT',
        });
      }

      const CHUNK_BYTES = 8 * 1024 * 1024;
      let uploaded = null;
      if (buf.length <= CHUNK_BYTES) {
        const putRes = await fetchImpl(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Length': String(buf.length),
          },
          body: buf,
          signal: AbortSignal.timeout(120000),
        });
        uploaded = await parseGoogleResponse(putRes, 'video binary upload');
      } else {
        for (let start = 0; start < buf.length; start += CHUNK_BYTES) {
          const end = Math.min(buf.length, start + CHUNK_BYTES);
          const slice = buf.subarray(start, end);
          const putRes = await fetchImpl(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': 'video/mp4',
              'Content-Length': String(slice.length),
              'Content-Range': `bytes ${start}-${end - 1}/${buf.length}`,
            },
            body: slice,
            signal: AbortSignal.timeout(120000),
          });
          if (putRes.status === 308) {
            continue;
          }
          uploaded = await parseGoogleResponse(putRes, 'chunked video binary upload');
        }
      }

      const videoId = uploaded?.id;
      if (!videoId) {
        throw new YouTubeApiError('YouTube upload succeeded without returning a video id', {
          statusCode: 502,
          category: 'TRANSIENT',
        });
      }

      return {
        externalPostId: videoId,
        externalPostUrl: isShort
          ? `https://youtube.com/shorts/${videoId}`
          : `https://www.youtube.com/watch?v=${videoId}`,
        privacyStatus: uploaded?.status?.privacyStatus || privacyStatus,
      };
    },

    async setVideoThumbnail({ accessToken, videoId, pngBuffer }) {
      if (!videoId || !pngBuffer || !pngBuffer.length) return null;
      const res = await fetchImpl(
        `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'image/png',
            'Content-Length': String(pngBuffer.length),
          },
          body: pngBuffer,
          signal: AbortSignal.timeout(30000),
        }
      );
      return parseGoogleResponse(res, 'thumbnail upload');
    },
  };
}
