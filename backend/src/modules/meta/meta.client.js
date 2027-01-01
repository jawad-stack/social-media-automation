import { getEnv } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';

const META_OAUTH_DIALOG = 'https://www.facebook.com';
const META_GRAPH_BASE = 'https://graph.facebook.com';

export class MetaApiError extends AppError {
  constructor(message, { statusCode = 500, category = 'TRANSIENT', rawCode = null } = {}) {
    super(message, statusCode, `META_${category}`);
    this.name = 'MetaApiError';
    this.category = category;
    this.rawCode = rawCode;
  }
}

export function classifyMetaError(statusCode, json = null) {
  const errObj = json?.error || {};
  const fbCode = errObj.code;
  const message = errObj.message || json?.error_description || `Meta Graph HTTP ${statusCode}`;

  if (statusCode === 401 || statusCode === 403 || [190, 10, 200, 102].includes(fbCode)) {
    return new MetaApiError(message, {
      statusCode: statusCode >= 400 ? statusCode : 401,
      category: 'AUTH_PERMANENT',
      rawCode: fbCode ? String(fbCode) : null,
    });
  }
  if (statusCode === 429 || [4, 17, 32, 613].includes(fbCode)) {
    return new MetaApiError(message, {
      statusCode: 429,
      category: 'RATE_LIMIT',
      rawCode: fbCode ? String(fbCode) : null,
    });
  }
  if (statusCode >= 400 && statusCode < 500) {
    return new MetaApiError(message, {
      statusCode,
      category: 'VALIDATION',
      rawCode: fbCode ? String(fbCode) : null,
    });
  }
  return new MetaApiError(message, {
    statusCode,
    category: 'TRANSIENT',
    rawCode: fbCode ? String(fbCode) : null,
  });
}

export function buildMetaAuthorizationUrl({
  appId,
  redirectUri,
  state,
  scopes = [],
  graphVersion = 'v22.0',
  configId = '',
  reauth = false,
}) {
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    state,
    response_type: 'code',
  });

  if (configId && String(configId).trim()) {
    params.set('config_id', String(configId).trim());
    params.set('override_default_response_type', 'true');
    if (reauth) params.set('auth_type', 'reauthenticate');
  } else {
    params.set('scope', scopes.join(','));
    params.set('auth_type', reauth ? 'reauthenticate' : 'rerequest');
  }

  return `${META_OAUTH_DIALOG}/${graphVersion}/dialog/oauth?${params.toString()}`;
}

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { rawText: text.slice(0, 400) };
  }
}

export function createMetaClient({ fetchImpl = fetch, graphVersion } = {}) {
  const env = getEnv();
  const version = graphVersion || env.META_GRAPH_VERSION || 'v22.0';
  const baseUrl = `${META_GRAPH_BASE}/${version}`;

  async function graphGet(path, params = {}) {
    const qs = new URLSearchParams(params).toString();
    const res = await fetchImpl(`${baseUrl}${path}${qs ? `?${qs}` : ''}`, {
      signal: AbortSignal.timeout(15000),
    });
    const json = await parseJsonSafe(res);
    if (!res.ok) throw classifyMetaError(res.status, json);
    return json;
  }

  async function graphPostForm(path, params = {}) {
    const body = new URLSearchParams(params);
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(20000),
    });
    const json = await parseJsonSafe(res);
    if (!res.ok) throw classifyMetaError(res.status, json);
    return json;
  }

  async function waitForIgContainer(containerId, accessToken, { maxAttempts = 8, delayMs = 1500 } = {}) {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const info = await graphGet(`/${containerId}`, {
        fields: 'status_code,status',
        access_token: accessToken,
      });
      if (info?.status_code === 'FINISHED' || info?.status_code === 'PUBLISHED') {
        return;
      }
      if (info?.status_code === 'ERROR' || info?.status_code === 'EXPIRED') {
        throw new MetaApiError(`Instagram media container failed (${info.status || info.status_code})`, {
          statusCode: 422,
          category: 'VALIDATION',
        });
      }
      await new Promise((r) => setTimeout(r, delayMs));
    }
    throw new MetaApiError('Instagram media processing timed out; try retrying in a moment.', {
      statusCode: 504,
      category: 'TRANSIENT',
    });
  }

  return {
    async exchangeCodeForUserToken({ code, appId, appSecret, redirectUri }) {
      return graphGet('/oauth/access_token', {
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: redirectUri,
        code,
      });
    },

    async exchangeForLongLivedToken({ shortToken, appId, appSecret }) {
      return graphGet('/oauth/access_token', {
        grant_type: 'fb_exchange_token',
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: shortToken,
      });
    },

    async listManagedPagesAndInstagram(userAccessToken, { appId, appSecret } = {}) {
      const pageFields = 'id,name,access_token,tasks,instagram_business_account{id,username,name}';
      const byId = new Map();
      const addPage = (page) => {
        if (page?.id && !byId.has(page.id)) {
          byId.set(page.id, page);
        }
      };

      const direct = await graphGet('/me/accounts', {
        fields: pageFields,
        access_token: userAccessToken,
      });
      for (const page of direct?.data || []) addPage(page);

      // Fallback 1: Pages owned/managed via a Meta Business Portfolio (New Pages Experience)
      if (byId.size === 0) {
        try {
          const businesses = await graphGet('/me/businesses', {
            fields: `id,name,owned_pages{${pageFields}},client_pages{${pageFields}}`,
            access_token: userAccessToken,
          });
          for (const biz of businesses?.data || []) {
            for (const page of biz?.owned_pages?.data || []) addPage(page);
            for (const page of biz?.client_pages?.data || []) addPage(page);
          }
        } catch {
          // Ignore if business_management scope was not granted
        }
      }

      // Fallback 2: Granular target_ids embedded inside the granted token (Facebook Login for Business)
      if (byId.size === 0 && appId && appSecret) {
        try {
          const debugRes = await graphGet('/debug_token', {
            input_token: userAccessToken,
            access_token: `${appId}|${appSecret}`,
          });
          const granular = debugRes?.data?.granular_scopes || [];
          const pageIds = new Set();
          for (const entry of granular) {
            if (
              ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement'].includes(entry?.scope) &&
              Array.isArray(entry.target_ids)
            ) {
              for (const id of entry.target_ids) pageIds.add(String(id));
            }
          }
          for (const pageId of pageIds) {
            try {
              const page = await graphGet(`/${pageId}`, {
                fields: pageFields,
                access_token: userAccessToken,
              });
              addPage(page);
            } catch {
              // Skip inaccessible target_id
            }
          }
        } catch {
          // Ignore debug_token fallback failure
        }
      }

      return Array.from(byId.values());
    },

    async inspectOAuthDiagnostics(userAccessToken, { appId, appSecret } = {}) {
      const diag = {
        me: null,
        grantedPermissions: [],
        declinedPermissions: [],
        businessesCount: null,
        businessesError: null,
        granularScopes: [],
      };
      try {
        diag.me = await graphGet('/me', { fields: 'id,name', access_token: userAccessToken });
      } catch (e) {
        diag.meError = e.message;
      }
      try {
        const perms = await graphGet('/me/permissions', { access_token: userAccessToken });
        for (const p of perms?.data || []) {
          if (p.status === 'granted') diag.grantedPermissions.push(p.permission);
          else diag.declinedPermissions.push(`${p.permission}:${p.status}`);
        }
      } catch (e) {
        diag.permissionsError = e.message;
      }
      try {
        const biz = await graphGet('/me/businesses', { fields: 'id,name', access_token: userAccessToken });
        diag.businessesCount = (biz?.data || []).length;
      } catch (e) {
        diag.businessesError = e.message;
      }
      if (appId && appSecret) {
        try {
          const dbg = await graphGet('/debug_token', {
            input_token: userAccessToken,
            access_token: `${appId}|${appSecret}`,
          });
          diag.granularScopes = (dbg?.data?.granular_scopes || []).map((g) => ({
            scope: g.scope,
            targetCount: Array.isArray(g.target_ids) ? g.target_ids.length : 0,
          }));
        } catch (e) {
          diag.debugError = e.message;
        }
      }
      return diag;
    },

    async verifyPageAccess({ pageId, pageAccessToken }) {
      return graphGet(`/${pageId}`, {
        fields: 'id,name,instagram_business_account{id,username,name}',
        access_token: pageAccessToken,
      });
    },

    async verifyInstagramAccess({ igUserId, accessToken }) {
      return graphGet(`/${igUserId}`, {
        fields: 'id,username,name',
        access_token: accessToken,
      });
    },

    async uploadFacebookPhoto({ pageId, pageAccessToken, buffer, mimeType = 'image/png', caption = '', published = true }) {
      const form = new FormData();
      form.append('source', new Blob([buffer], { type: mimeType }), 'post-image.png');
      form.append('published', published ? 'true' : 'false');
      if (caption) form.append('caption', caption);
      form.append('access_token', pageAccessToken);

      const res = await fetchImpl(`${baseUrl}/${pageId}/photos`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(30000),
      });
      const json = await parseJsonSafe(res);
      if (!res.ok) throw classifyMetaError(res.status, json);
      return json;
    },

    async uploadFacebookVideo({ pageId, pageAccessToken, buffer, description = '', title = '' }) {
      const form = new FormData();
      form.append('source', new Blob([buffer], { type: 'video/mp4' }), 'reel-video.mp4');
      if (description) form.append('description', description);
      if (title) form.append('title', title);
      form.append('access_token', pageAccessToken);

      const res = await fetchImpl(`${baseUrl}/${pageId}/videos`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(60000),
      });
      const json = await parseJsonSafe(res);
      if (!res.ok) throw classifyMetaError(res.status, json);
      return json;
    },

    /**
     * Publish text, single image, multi-photo carousel, or MP4 video to a Facebook Page.
     */
    async publishToFacebookPage({ pageId, pageAccessToken, message, images = [], video = null }) {
      if (video?.buffer) {
        const res = await this.uploadFacebookVideo({
          pageId,
          pageAccessToken,
          buffer: video.buffer,
          description: message,
          title: video.title || '',
        });
        return {
          externalPostId: res.id,
          externalPostUrl: `https://www.facebook.com/${res.id}`,
        };
      }

      if (images.length === 0) {
        const res = await graphPostForm(`/${pageId}/feed`, {
          message,
          access_token: pageAccessToken,
        });
        return {
          externalPostId: res.id,
          externalPostUrl: `https://www.facebook.com/${res.id}`,
        };
      }

      if (images.length === 1) {
        const img = images[0];
        const res = await this.uploadFacebookPhoto({
          pageId,
          pageAccessToken,
          buffer: img.buffer,
          mimeType: img.mimeType,
          caption: message,
          published: true,
        });
        const postId = res.post_id || res.id;
        return {
          externalPostId: postId,
          externalPostUrl: `https://www.facebook.com/${postId}`,
        };
      }

      // Multi-slide carousel as unpublished photos attached to one feed post
      const attached = [];
      for (const img of images.slice(0, 10)) {
        const uploaded = await this.uploadFacebookPhoto({
          pageId,
          pageAccessToken,
          buffer: img.buffer,
          mimeType: img.mimeType,
          published: false,
        });
        attached.push({ media_fbid: uploaded.id });
      }

      const feedParams = {
        message,
        access_token: pageAccessToken,
      };
      attached.forEach((item, idx) => {
        feedParams[`attached_media[${idx}]`] = JSON.stringify(item);
      });

      const postRes = await graphPostForm(`/${pageId}/feed`, feedParams);
      return {
        externalPostId: postRes.id,
        externalPostUrl: `https://www.facebook.com/${postRes.id}`,
      };
    },

    /**
     * Publish single image, multi-slide PNG carousel, or Reel MP4 video to Instagram Business.
     */
    async publishToInstagram({
      igUserId,
      accessToken,
      caption,
      imageUrls = [],
      videoUrl = null,
      coverUrl = null,
      isStory = false,
    }) {
      if (!videoUrl && !imageUrls.length) {
        throw new MetaApiError(
          'Instagram requires at least one image or carousel slide (or video Reel); text-only posts are not supported on Instagram.',
          { statusCode: 400, category: 'VALIDATION' }
        );
      }

      let creationId;
      if (isStory) {
        if (videoUrl) {
          const story = await graphPostForm(`/${igUserId}/media`, {
            media_type: 'STORIES',
            video_url: videoUrl,
            access_token: accessToken,
          });
          creationId = story.id;
          await waitForIgContainer(creationId, accessToken, { maxAttempts: 24, delayMs: 2500 });
        } else {
          const story = await graphPostForm(`/${igUserId}/media`, {
            media_type: 'STORIES',
            image_url: imageUrls[0],
            access_token: accessToken,
          });
          creationId = story.id;
          await waitForIgContainer(creationId, accessToken);
        }
      } else if (videoUrl) {
        const reel = await graphPostForm(`/${igUserId}/media`, {
          media_type: 'REELS',
          video_url: videoUrl,
          ...(coverUrl ? { cover_url: coverUrl } : {}),
          caption,
          share_to_feed: 'true',
          access_token: accessToken,
        });
        creationId = reel.id;
        await waitForIgContainer(creationId, accessToken, { maxAttempts: 24, delayMs: 2500 });
      } else if (imageUrls.length === 1) {
        const single = await graphPostForm(`/${igUserId}/media`, {
          image_url: imageUrls[0],
          caption,
          access_token: accessToken,
        });
        creationId = single.id;
        await waitForIgContainer(creationId, accessToken);
      } else {
        const childIds = [];
        for (const url of imageUrls.slice(0, 10)) {
          const child = await graphPostForm(`/${igUserId}/media`, {
            image_url: url,
            is_carousel_item: 'true',
            access_token: accessToken,
          });
          await waitForIgContainer(child.id, accessToken);
          childIds.push(child.id);
        }

        const parent = await graphPostForm(`/${igUserId}/media`, {
          media_type: 'CAROUSEL',
          children: childIds.join(','),
          caption,
          access_token: accessToken,
        });
        creationId = parent.id;
        await waitForIgContainer(creationId, accessToken);
      }

      const published = await graphPostForm(`/${igUserId}/media_publish`, {
        creation_id: creationId,
        access_token: accessToken,
      });

      return {
        externalPostId: published.id,
        externalPostUrl: `https://www.instagram.com/`,
      };
    },
  };
}
