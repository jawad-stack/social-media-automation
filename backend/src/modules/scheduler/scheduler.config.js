export const MIN_PLATFORM_GAP_HOURS = 6;
export const MIN_PLATFORM_GAP_MS = MIN_PLATFORM_GAP_HOURS * 60 * 60 * 1000;
export const SHORT_FORM_WEEKLY_MIN = 5;
export const SHORT_FORM_WEEKLY_MAX = 7;
export const SHORT_FORM_WEEKLY_DEFAULT = 6;
export const YOUTUBE_LONG_FORM_WEEKLY_DEFAULT = 2;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function clampInt(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeDays(days, fallback) {
  if (!Array.isArray(days) || days.length === 0) return [...fallback];
  const valid = [...new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  return valid.length > 0 ? valid.sort((a, b) => a - b) : [...fallback];
}

function normalizeTime(val, fallback) {
  return typeof val === 'string' && TIME_RE.test(val.trim()) ? val.trim() : fallback;
}

/**
 * Normalize per-account cadence config (short-form daily target, >=6h gap, YouTube fixed long-form days/times).
 */
export function normalizeAccountScheduleConfig(platform, rawConfig = {}, hostBrand = {}) {
  const cfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const minGapHours = Math.max(
    MIN_PLATFORM_GAP_HOURS,
    clampInt(cfg.minGapHours, MIN_PLATFORM_GAP_HOURS, 24, MIN_PLATFORM_GAP_HOURS)
  );

  if (platform === 'YOUTUBE') {
    const shortsPostsPerWeek = clampInt(
      cfg.shortsPostsPerWeek,
      SHORT_FORM_WEEKLY_MIN,
      SHORT_FORM_WEEKLY_MAX,
      SHORT_FORM_WEEKLY_DEFAULT
    );
    const defaultShortDays = shortsPostsPerWeek >= 7 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    const longFormDays = normalizeDays(cfg.longFormDays, [3, 0]);
    const longFormRenderEngine =
      cfg.longFormRenderEngine === 'AUTO_AGENTIC' ||
      cfg.longFormRenderEngine === 'STORY_EXPLAINER' ||
      cfg.longFormRenderEngine === 'CARTOON_3D' ||
      cfg.longFormRenderEngine === 'REMOTION' ||
      cfg.longFormRenderEngine === 'BANG_MOTION'
        ? cfg.longFormRenderEngine
        : 'STORY_EXPLAINER';

    return {
      minGapHours,
      shortsEnabled: cfg.shortsEnabled !== false,
      shortsPostsPerWeek,
      shortsPostingDays: normalizeDays(cfg.shortsPostingDays, defaultShortDays),
      shortsPostingTime: normalizeTime(cfg.shortsPostingTime, '11:00'),
      longFormEnabled: cfg.longFormEnabled !== false,
      longFormPostsPerWeek: clampInt(
        cfg.longFormPostsPerWeek,
        1,
        3,
        YOUTUBE_LONG_FORM_WEEKLY_DEFAULT
      ),
      longFormDays,
      longFormTime: normalizeTime(cfg.longFormTime, '19:00'),
      longFormDurationSec: clampInt(cfg.longFormDurationSec, 90, 300, 150),
      longFormRenderEngine,
      shareLongFormToIgStory: cfg.shareLongFormToIgStory !== false,
      shareLongFormToSocial: Boolean(cfg.shareLongFormToSocial),
      ...(cfg.videoKitEnabled !== undefined ? { videoKitEnabled: Boolean(cfg.videoKitEnabled) } : {}),
    };
  }

  if (platform === 'TIKTOK') {
    const shortsPostsPerWeek = clampInt(
      cfg.shortsPostsPerWeek,
      SHORT_FORM_WEEKLY_MIN,
      SHORT_FORM_WEEKLY_MAX,
      SHORT_FORM_WEEKLY_DEFAULT
    );
    const defaultShortDays = shortsPostsPerWeek >= 7 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    return {
      minGapHours,
      shortsPostsPerWeek,
      shortsPostingDays: normalizeDays(cfg.shortsPostingDays, defaultShortDays),
      shortsPostingTime: normalizeTime(cfg.shortsPostingTime, '15:00'),
    };
  }

  if (platform === 'INSTAGRAM') {
    return {
      minGapHours,
      feedPostsPerWeek: clampInt(cfg.feedPostsPerWeek, 4, 7, 5),
      postingDays: normalizeDays(cfg.postingDays, [1, 2, 3, 5, 6]),
      postingTime: normalizeTime(cfg.postingTime, '09:30'),
      storiesPerWeek: clampInt(cfg.storiesPerWeek, 5, 7, 7),
      storyPostingTime: normalizeTime(cfg.storyPostingTime, '14:00'),
      ...(cfg.videoKitEnabled !== undefined ? { videoKitEnabled: Boolean(cfg.videoKitEnabled) } : {}),
    };
  }

  if (platform === 'FACEBOOK') {
    return {
      minGapHours,
      postsPerWeek: clampInt(cfg.postsPerWeek, 4, 7, 6),
      postingDays: normalizeDays(cfg.postingDays, [1, 2, 3, 4, 5, 6]),
      postingTime: normalizeTime(cfg.postingTime, '11:00'),
      ...(cfg.videoKitEnabled !== undefined ? { videoKitEnabled: Boolean(cfg.videoKitEnabled) } : {}),
    };
  }

  return {
    minGapHours,
    postsPerWeek: clampInt(cfg.postsPerWeek, 1, 7, hostBrand?.postsPerWeek || 4),
    postingDays: normalizeDays(
      cfg.postingDays,
      hostBrand?.postingDays?.length ? hostBrand.postingDays : [1, 3, 5, 6]
    ),
    postingTime: normalizeTime(cfg.postingTime, hostBrand?.postingTime || '09:00'),
  };
}
