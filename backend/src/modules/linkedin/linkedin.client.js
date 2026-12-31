import { getEnv } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const LINKEDIN_AUTH_URL = 'https://www.linkedin.com/oauth/v2/authorization';
const LINKEDIN_TOKEN_URL = 'https://www.linkedin.com/oauth/v2/accessToken';
const LINKEDIN_USERINFO_URL = 'https://api.linkedin.com/v2/userinfo';
const LINKEDIN_REST_BASE = 'https://api.linkedin.com/rest';

export class LinkedInApiError extends AppError {
  /**
   * @param {string} message
   * @param {{ statusCode?: number, category: 'TRANSIENT'|'RATE_LIMIT'|'AUTH_PERMANENT'|'VALIDATION', retryAfterSeconds?: number|null, rawCode?: string|null }} info
   */
  constructor(message, { statusCode = 500, category = 'TRANSIENT', retryAfterSeconds = null, rawCode = null }) {
    super(message, statusCode, `LINKEDIN_${category}`);
    this.name = 'LinkedInApiError';
    this.category = category;
    this.retryAfterSeconds = retryAfterSeconds;
    this.rawCode = rawCode;
  }
}

/**
 * Classify HTTP failures from LinkedIn APIs into retryable vs permanent categories.
 * @param {number} statusCode
 * @param {object|null} body
 * @param {Headers|null} headers
 */
export function classifyLinkedInError(statusCode, body = null, headers = null) {
  const retryAfterHeader = headers?.get?.('retry-after');
  const retryAfterSeconds = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) || 60 : null;
  const message = body?.message || body?.error_description || body?.error || `LinkedIn HTTP ${statusCode}`;
  const rawCode = body?.code || body?.serviceErrorCode?.toString() || null;

  if (statusCode === 401 || statusCode === 403) {
    return new LinkedInApiError(message, {
      statusCode,
      category: 'AUTH_PERMANENT',
      rawCode,
    });
  }
  if (statusCode === 429) {
    return new LinkedInApiError(message, {
      statusCode,
      category: 'RATE_LIMIT',
      retryAfterSeconds: retryAfterSeconds ?? 60,
      rawCode,
    });
  }
  if (statusCode >= 400 && statusCode < 500) {
    return new LinkedInApiError(message, {
      statusCode,
      category: 'VALIDATION',
      rawCode,
    });
  }
  return new LinkedInApiError(message, {
    statusCode,
    category: 'TRANSIENT',
    rawCode,
  });
}

function buildRestHeaders(accessToken, apiVersion) {
  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    'Linkedin-Version': apiVersion,
    'X-Restli-Protocol-Version': '2.0.0',
  };
}

function logDeprecationIfPresent(response, endpoint) {
  const deprecation =
    response.headers?.get?.('x-linkedin-deprecation-error') ||
    response.headers?.get?.('deprecation');
  if (deprecation) {
    logger.warn('LinkedIn API version deprecation header detected', { endpoint, deprecation });
  }
}

async function parseJsonSafe(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { rawText: text.slice(0, 400) };
  }
}

/**
 * Construct the official LinkedIn OAuth 2.0 authorization URL.
 */
export function buildAuthorizationUrl({ clientId, redirectUri, state, scopes }) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    scope: scopes.join(' '),
  });
  return `${LINKEDIN_AUTH_URL}?${params.toString()}`;
}

/**
 * Create a LinkedIn HTTP client supporting injectable fetch for deterministic testing.
 */
export function createLinkedInClient({ fetchImpl = fetch, apiVersion } = {}) {
  const env = getEnv();
  const version = apiVersion || env.LINKEDIN_API_VERSION;

  return {
    async exchangeCodeForToken({ code, clientId, clientSecret, redirectUri }) {
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      });

      const response = await fetchImpl(LINKEDIN_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(10000),
      });

      const json = await parseJsonSafe(response);
      if (!response.ok) {
        throw classifyLinkedInError(response.status, json, response.headers);
      }
      return json;
    },

    async refreshAccessToken({ refreshToken, clientId, clientSecret }) {
      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      });

      const response = await fetchImpl(LINKEDIN_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(10000),
      });

      const json = await parseJsonSafe(response);
      if (!response.ok) {
        throw classifyLinkedInError(response.status, json, response.headers);
      }
      return json;
    },

    async getUserInfo(accessToken) {
      const response = await fetchImpl(LINKEDIN_USERINFO_URL, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10000),
      });

      const json = await parseJsonSafe(response);
      if (!response.ok) {
        throw classifyLinkedInError(response.status, json, response.headers);
      }
      return json;
    },

    /**
     * Check approved organization admin/content roles for the authenticated member.
     */
    async getOrganizationAcls(accessToken) {
      const url = `${LINKEDIN_REST_BASE}/organizationAcls?q=roleAssignee&state=APPROVED`;
      const response = await fetchImpl(url, {
        headers: buildRestHeaders(accessToken, version),
        signal: AbortSignal.timeout(10000),
      });

      logDeprecationIfPresent(response, 'organizationAcls');
      const json = await parseJsonSafe(response);
      if (!response.ok) {
        throw classifyLinkedInError(response.status, json, response.headers);
      }
      return json?.elements || [];
    },

    /**
     * Initialize and upload an image binary to LinkedIn Images API (/rest/images).
     */
    async uploadImageAsset({ accessToken, ownerUrn, buffer, mimeType = 'image/png' }) {
      const initRes = await fetchImpl(`${LINKEDIN_REST_BASE}/images?action=initializeUpload`, {
        method: 'POST',
        headers: buildRestHeaders(accessToken, version),
        body: JSON.stringify({
          initializeUploadRequest: { owner: ownerUrn },
        }),
        signal: AbortSignal.timeout(15000),
      });

      logDeprecationIfPresent(initRes, 'images:initializeUpload');
      const initJson = await parseJsonSafe(initRes);
      if (!initRes.ok) {
        throw classifyLinkedInError(initRes.status, initJson, initRes.headers);
      }

      const uploadUrl = initJson?.value?.uploadUrl;
      const imageUrn = initJson?.value?.image;
      if (!uploadUrl || !imageUrn) {
        throw new LinkedInApiError('LinkedIn did not return image uploadUrl/URN', {
          statusCode: 502,
          category: 'TRANSIENT',
        });
      }

      const putRes = await fetchImpl(uploadUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': mimeType,
        },
        body: buffer,
        signal: AbortSignal.timeout(30000),
      });

      if (!putRes.ok) {
        const putJson = await parseJsonSafe(putRes);
        throw classifyLinkedInError(putRes.status, putJson, putRes.headers);
      }

      return imageUrn;
    },

    /**
     * Initialize and upload a PDF carousel binary to LinkedIn Documents API (/rest/documents).
     */
    async uploadDocumentAsset({ accessToken, ownerUrn, buffer }) {
      const initRes = await fetchImpl(`${LINKEDIN_REST_BASE}/documents?action=initializeUpload`, {
        method: 'POST',
        headers: buildRestHeaders(accessToken, version),
        body: JSON.stringify({
          initializeUploadRequest: { owner: ownerUrn },
        }),
        signal: AbortSignal.timeout(15000),
      });

      logDeprecationIfPresent(initRes, 'documents:initializeUpload');
      const initJson = await parseJsonSafe(initRes);
      if (!initRes.ok) {
        throw classifyLinkedInError(initRes.status, initJson, initRes.headers);
      }

      const uploadUrl = initJson?.value?.uploadUrl;
      const documentUrn = initJson?.value?.document;
      if (!uploadUrl || !documentUrn) {
        throw new LinkedInApiError('LinkedIn did not return document uploadUrl/URN', {
          statusCode: 502,
          category: 'TRANSIENT',
        });
      }

      const putRes = await fetchImpl(uploadUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/pdf',
        },
        body: buffer,
        signal: AbortSignal.timeout(45000),
      });

      if (!putRes.ok) {
        const putJson = await parseJsonSafe(putRes);
        throw classifyLinkedInError(putRes.status, putJson, putRes.headers);
      }

      // Briefly poll document status so DMS processing finishes before /rest/posts references it
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const checkRes = await fetchImpl(
            `${LINKEDIN_REST_BASE}/documents/${encodeURIComponent(documentUrn)}`,
            {
              headers: buildRestHeaders(accessToken, version),
              signal: AbortSignal.timeout(8000),
            }
          );
          if (checkRes.ok) {
            const docInfo = await parseJsonSafe(checkRes);
            if (docInfo?.status === 'AVAILABLE') break;
            if (docInfo?.status === 'PROCESSING_FAILED') {
              throw new LinkedInApiError('LinkedIn failed to process uploaded PDF carousel', {
                statusCode: 422,
                category: 'VALIDATION',
              });
            }
          }
        } catch (err) {
          if (err instanceof LinkedInApiError) throw err;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }

      return documentUrn;
    },

    /**
     * Initialize, upload, and finalize an MP4 video asset via LinkedIn Videos API (/rest/videos).
     */
    async uploadVideoAsset({ accessToken, ownerUrn, buffer }) {
      const initRes = await fetchImpl(`${LINKEDIN_REST_BASE}/videos?action=initializeUpload`, {
        method: 'POST',
        headers: buildRestHeaders(accessToken, version),
        body: JSON.stringify({
          initializeUploadRequest: {
            owner: ownerUrn,
            fileSizeBytes: buffer.length,
            uploadCaptions: false,
            uploadThumbnail: false,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });

      logDeprecationIfPresent(initRes, 'videos:initializeUpload');
      const initJson = await parseJsonSafe(initRes);
      if (!initRes.ok) {
        throw classifyLinkedInError(initRes.status, initJson, initRes.headers);
      }

      const value = initJson?.value || {};
      const videoUrn = value.video;
      const instructions = value.uploadInstructions || [];
      if (!videoUrn || instructions.length === 0) {
        throw new LinkedInApiError('LinkedIn did not return video URN or uploadInstructions', {
          statusCode: 502,
          category: 'TRANSIENT',
        });
      }

      const uploadedPartIds = [];
      for (const part of instructions) {
        const start = Number(part.firstByte) || 0;
        const end =
          part.lastByte !== undefined ? Number(part.lastByte) + 1 : buffer.length;
        const slice = buffer.subarray(start, Math.min(end, buffer.length));

        const putRes = await fetchImpl(part.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: slice,
          signal: AbortSignal.timeout(60000),
        });

        if (!putRes.ok) {
          const putJson = await parseJsonSafe(putRes);
          throw classifyLinkedInError(putRes.status, putJson, putRes.headers);
        }

        const etag = putRes.headers?.get?.('etag') || putRes.headers?.get?.('ETag');
        if (etag) uploadedPartIds.push(etag.replace(/"/g, ''));
      }

      const finalRes = await fetchImpl(`${LINKEDIN_REST_BASE}/videos?action=finalizeUpload`, {
        method: 'POST',
        headers: buildRestHeaders(accessToken, version),
        body: JSON.stringify({
          finalizeUploadRequest: {
            video: videoUrn,
            uploadToken: value.uploadToken || '',
            uploadedPartIds,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });

      logDeprecationIfPresent(finalRes, 'videos:finalizeUpload');
      const finalJson = await parseJsonSafe(finalRes);
      if (!finalRes.ok) {
        throw classifyLinkedInError(finalRes.status, finalJson, finalRes.headers);
      }

      for (let attempt = 0; attempt < 6; attempt += 1) {
        try {
          const checkRes = await fetchImpl(
            `${LINKEDIN_REST_BASE}/videos/${encodeURIComponent(videoUrn)}`,
            {
              headers: buildRestHeaders(accessToken, version),
              signal: AbortSignal.timeout(8000),
            }
          );
          if (checkRes.ok) {
            const vidInfo = await parseJsonSafe(checkRes);
            if (vidInfo?.status === 'AVAILABLE') break;
            if (vidInfo?.status === 'PROCESSING_FAILED') {
              throw new LinkedInApiError('LinkedIn failed to process uploaded video', {
                statusCode: 422,
                category: 'VALIDATION',
              });
            }
          }
        } catch (err) {
          if (err instanceof LinkedInApiError) throw err;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }

      return videoUrn;
    },

    /**
     * Publish a post (text, image, or PDF carousel) via the official LinkedIn Posts API (/rest/posts).
     * Never falls back to unofficial endpoints.
     */
    async createPost({ accessToken, authorUrn, commentary, media = null }) {
      const payload = {
        author: authorUrn,
        commentary,
        visibility: 'PUBLIC',
        distribution: {
          feedDistribution: 'MAIN_FEED',
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        ...(media?.id
          ? {
              content: {
                media: {
                  id: media.id,
                  ...(media.title ? { title: media.title } : {}),
                },
              },
            }
          : {}),
        lifecycleState: 'PUBLISHED',
        isReshareDisabledByAuthor: false,
      };

      const response = await fetchImpl(`${LINKEDIN_REST_BASE}/posts`, {
        method: 'POST',
        headers: buildRestHeaders(accessToken, version),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });

      logDeprecationIfPresent(response, 'posts');
      const json = await parseJsonSafe(response);
      if (!response.ok) {
        throw classifyLinkedInError(response.status, json, response.headers);
      }

      const externalPostId =
        response.headers?.get?.('x-restli-id') || json?.id || null;

      if (!externalPostId) {
        throw new LinkedInApiError(
          'LinkedIn accepted the request but did not return an external post ID',
          { statusCode: 502, category: 'TRANSIENT' }
        );
      }

      return {
        externalPostId,
        externalPostUrl: `https://www.linkedin.com/feed/update/${externalPostId}/`,
      };
    },
  };
}
