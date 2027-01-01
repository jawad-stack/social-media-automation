const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest(path, options = {}) {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const detailsList = Array.isArray(payload?.error?.details)
      ? payload.error.details
          .map((d) => (d?.path ? `${d.path}: ${d.message}` : d?.message))
          .filter(Boolean)
      : [];
    const baseMsg = payload?.error?.message || `Request failed (${res.status})`;
    const fullMsg =
      detailsList.length > 0 ? `${baseMsg} (${detailsList.join('; ')})` : baseMsg;
    throw new ApiError(
      fullMsg,
      res.status,
      payload?.error?.code || 'API_ERROR',
      payload?.error?.details
    );
  }
  return payload?.data;
}

export const api = {
  // Auth
  login: (body) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  me: () => apiRequest('/auth/me'),

  // Health
  health: () => apiRequest('/health'),
  healthDb: () => apiRequest('/health/db'),

  // Overview & Analytics
  overview: () => apiRequest('/overview'),
  analytics: (days = 30) => apiRequest(`/analytics?days=${days}`),

  // Brands
  listBrands: () => apiRequest('/brands'),
  createBrand: (body) =>
    apiRequest('/brands', { method: 'POST', body: JSON.stringify(body) }),
  updateBrand: (id, body) =>
    apiRequest(`/brands/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  // Content Studio & Manual Publishing
  listContent: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return apiRequest(`/content${qs ? `?${qs}` : ''}`);
  },
  getContent: (id) => apiRequest(`/content/${id}`),
  generateContent: (body) =>
    apiRequest('/content/generate', { method: 'POST', body: JSON.stringify(body) }),
  createContent: (body) =>
    apiRequest('/content', { method: 'POST', body: JSON.stringify(body) }),
  updateContent: (id, body) =>
    apiRequest(`/content/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  regenerateContent: (id, body) =>
    apiRequest(`/content/${id}/regenerate`, { method: 'POST', body: JSON.stringify(body) }),
  rerunAgentStep: (id, body) =>
    apiRequest(`/content/${id}/rerun-agent-step`, { method: 'POST', body: JSON.stringify(body) }),
  manualQueue: () => apiRequest('/content/manual-queue'),
  markPublished: (id, body = {}) =>
    apiRequest(`/content/${id}/mark-published`, { method: 'POST', body: JSON.stringify(body) }),
  publishNow: (id, body = {}) =>
    apiRequest(`/content/${id}/publish`, { method: 'POST', body: JSON.stringify(body) }),

  // Media (Carousels, Graphic Cards, Short Videos & Uploads)
  generateCarousel: (body) =>
    apiRequest('/media/carousel/generate', { method: 'POST', body: JSON.stringify(body) }),
  generateGraphicCard: (body) =>
    apiRequest('/media/graphic/generate', { method: 'POST', body: JSON.stringify(body) }),
  generateVideo: (body) =>
    apiRequest('/media/video/generate', { method: 'POST', body: JSON.stringify(body) }),
  suggestKaagazIdeas: (body = {}) =>
    apiRequest('/media/kaagaz/ideas', { method: 'POST', body: JSON.stringify(body) }),
  generatePromoStoryFromVideo: (body) =>
    apiRequest('/media/story/from-video', { method: 'POST', body: JSON.stringify(body) }),
  uploadImage: (body) =>
    apiRequest('/media/upload', { method: 'POST', body: JSON.stringify(body) }),
  mediaFileUrl: (contentId, download = false) =>
    `${API_BASE}/media/${contentId}/file${download ? '?download=1' : ''}`,
  mediaThumbnailUrl: (contentId, download = false) =>
    `${API_BASE}/media/${contentId}/thumbnail${download ? '?download=1' : ''}`,
  mediaSlideUrl: (contentId, slideIndex = 0) =>
    `${API_BASE}/media/${contentId}/slide/${slideIndex}`,

  // Research
  listIdeas: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return apiRequest(`/research/ideas${qs ? `?${qs}` : ''}`);
  },
  discoverTopics: (body) =>
    apiRequest('/research/discover', { method: 'POST', body: JSON.stringify(body) }),
  generateIdeas: (body) =>
    apiRequest('/research/ideas/generate', { method: 'POST', body: JSON.stringify(body) }),
  updateIdeaStatus: (id, status) =>
    apiRequest(`/research/ideas/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Scheduler & Queue
  listQueue: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return apiRequest(`/scheduler/queue${qs ? `?${qs}` : ''}`);
  },
  scheduleContent: (body) =>
    apiRequest('/scheduler/schedule', { method: 'POST', body: JSON.stringify(body) }),
  cancelJob: (jobId) => apiRequest(`/scheduler/jobs/${jobId}/cancel`, { method: 'POST' }),
  retryJob: (jobId) => apiRequest(`/scheduler/jobs/${jobId}/retry`, { method: 'POST' }),
  runQueueNow: () => apiRequest('/scheduler/run-now', { method: 'POST' }),
  generateWeekSchedule: (body = {}) =>
    apiRequest('/scheduler/generate-week', { method: 'POST', body: JSON.stringify(body) }),

  // Social Accounts & OAuth (LinkedIn, Meta, TikTok, YouTube - supports multiple accounts per platform)
  listAccounts: () => apiRequest('/accounts'),
  connectLinkedIn: (accountType = 'PERSONAL', opts = {}) => {
    const qs = new URLSearchParams({
      accountType,
      ...(opts.addAccount ? { addAccount: '1' } : {}),
      ...(opts.manualOnly ? { manualOnly: '1' } : {}),
    }).toString();
    return apiRequest(`/linkedin/connect?${qs}`);
  },
  getMetaStatus: () => apiRequest('/meta/status'),
  connectMeta: (opts = {}) => {
    const qs = new URLSearchParams({
      ...(opts.addAccount ? { addAccount: '1' } : {}),
      ...(opts.reauth ? { reauth: '1' } : {}),
      ...(opts.manualOnly ? { manualOnly: '1' } : {}),
      ...(opts.videoKit ? { videoKit: '1' } : {}),
    }).toString();
    return apiRequest(`/meta/connect${qs ? `?${qs}` : ''}`);
  },
  getTikTokStatus: () => apiRequest('/tiktok/status'),
  connectTikTok: (opts = {}) => {
    const qs = new URLSearchParams({
      ...(opts.addAccount ? { addAccount: '1' } : {}),
      ...(opts.manualOnly ? { manualOnly: '1' } : {}),
    }).toString();
    return apiRequest(`/tiktok/connect${qs ? `?${qs}` : ''}`);
  },
  getYouTubeStatus: () => apiRequest('/youtube/status'),
  connectYouTube: (opts = {}) => {
    const qs = new URLSearchParams({
      ...(opts.addAccount ? { addAccount: '1' } : {}),
      ...(opts.manualOnly ? { manualOnly: '1' } : {}),
      ...(opts.videoKit ? { videoKit: '1' } : {}),
    }).toString();
    return apiRequest(`/youtube/connect${qs ? `?${qs}` : ''}`);
  },
  updateAccount: (id, body) =>
    apiRequest(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteAccount: (id) => apiRequest(`/accounts/${id}`, { method: 'DELETE' }),
  validateAccount: (id) => apiRequest(`/accounts/${id}/validate`, { method: 'POST' }),
  disconnectAccount: (id) => apiRequest(`/accounts/${id}/disconnect`, { method: 'POST' }),
  setAccountAutoSchedule: (id, autoScheduleEnabled) =>
    apiRequest(`/accounts/${id}/auto-schedule`, {
      method: 'PATCH',
      body: JSON.stringify({ autoScheduleEnabled }),
    }),
  setAccountScheduleConfig: (id, scheduleConfig) =>
    apiRequest(`/accounts/${id}/schedule-config`, {
      method: 'PATCH',
      body: JSON.stringify(scheduleConfig),
    }),

  // Engagement Assistant
  listEngagements: () => apiRequest('/engagement'),
  suggestReply: (body) =>
    apiRequest('/engagement/suggest', { method: 'POST', body: JSON.stringify(body) }),
  updateEngagementStatus: (id, statusOrBody) => {
    const body =
      typeof statusOrBody === 'string' ? { status: statusOrBody } : statusOrBody;
    return apiRequest(`/engagement/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  // Notifications & Logs
  listNotifications: () => apiRequest('/notifications'),
  markNotificationRead: (id) => apiRequest(`/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => apiRequest('/notifications/read-all', { method: 'POST' }),
  listLogs: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return apiRequest(`/logs${qs ? `?${qs}` : ''}`);
  },

  // SEO & AI Visibility Tracker
  getSeoVisibility: () => apiRequest('/seo/visibility'),
  runGeminiVisibility: (brandName) =>
    apiRequest('/seo/visibility/run-gemini', {
      method: 'POST',
      body: JSON.stringify({ brandName }),
    }),
  recordSeoVisibility: (body) =>
    apiRequest('/seo/visibility', { method: 'POST', body: JSON.stringify(body) }),
  listSeoPosts: () => apiRequest('/seo/posts'),
  generateSeoDraft: (body) =>
    apiRequest('/seo/drafts', { method: 'POST', body: JSON.stringify(body) }),
  updateSeoPost: (id, body) =>
    apiRequest(`/seo/posts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  // Personal Website Blog Autopilot (Portfolio-Website)
  getBlogAutopilotConfig: () => apiRequest('/blog-autopilot/config'),
  updateBlogAutopilotConfig: (body) =>
    apiRequest('/blog-autopilot/config', { method: 'PATCH', body: JSON.stringify(body) }),
  verifyBlogAutopilotRepo: () =>
    apiRequest('/blog-autopilot/config/verify', { method: 'POST' }),
  listPortfolioBlogs: () => apiRequest('/blog-autopilot/posts'),
  discoverPortfolioTrends: (body = {}) =>
    apiRequest('/blog-autopilot/discover-trends', { method: 'POST', body: JSON.stringify(body) }),
  generatePortfolioBlog: (body) =>
    apiRequest('/blog-autopilot/generate', { method: 'POST', body: JSON.stringify(body) }),
  updatePortfolioBlog: (id, body) =>
    apiRequest(`/blog-autopilot/posts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  publishPortfolioBlogNow: (id) =>
    apiRequest(`/blog-autopilot/posts/${id}/publish`, { method: 'POST' }),
  deletePortfolioBlog: (id) =>
    apiRequest(`/blog-autopilot/posts/${id}`, { method: 'DELETE' }),
  runDuePortfolioBlogs: () =>
    apiRequest('/blog-autopilot/run-due', { method: 'POST' }),
};
