import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:3000'),
  DEFAULT_TIMEZONE: z.string().min(1).default('Asia/Karachi'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  TEST_DATABASE_URL: z.string().optional(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'TOKEN_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),
  WORKER_SECRET: z.string().min(32, 'WORKER_SECRET must be at least 32 characters'),

  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  ADMIN_NAME: z.string().default('Account Owner'),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),

  LINKEDIN_CLIENT_ID: z.string().optional().default(''),
  LINKEDIN_CLIENT_SECRET: z.string().optional().default(''),
  LINKEDIN_REDIRECT_URI: z.string().optional().default('http://localhost:5000/api/linkedin/callback'),
  LINKEDIN_API_VERSION: z.string().regex(/^\d{6}$/).default('202601'),
  LINKEDIN_PERSONAL_SCOPES: z.string().default('openid,profile,w_member_social'),
  LINKEDIN_ORG_SCOPES: z.string().default(''),

  META_APP_ID: z.string().optional().default(''),
  META_APP_SECRET: z.string().optional().default(''),
  META_REDIRECT_URI: z.string().optional().default('http://localhost:5000/api/meta/callback'),
  META_GRAPH_VERSION: z.string().default('v22.0'),
  META_LOGIN_CONFIG_ID: z.string().optional().default(''),
  META_SCOPES: z
    .string()
    .default('pages_show_list,pages_read_engagement,pages_manage_posts,business_management,instagram_basic,instagram_content_publish'),
  PORTFOLIO_GITHUB_TOKEN: z.string().optional().default(''),
  GITHUB_ACTIONS_TOKEN: z.string().optional().default(''),
  GITHUB_ACTIONS_REPO: z.string().optional().default('jawad-stack/social-media-automation'),
  GITHUB_ACTIONS_REF: z.string().optional().default('main'),
  PUBLIC_API_BASE_URL: z.string().optional().default('http://localhost:5000'),
  TIKTOK_SITE_VERIFICATION: z
    .string()
    .optional()
    .default(
      'tiktok-developers-site-verification=9WsMHbpDmSOlMeMj3B3VelVinSqVMBkv,tiktok-developers-site-verification=nUr9ovbYm7df8q5JvTJyXLWIWwJRLALV'
    ),
  TIKTOK_CLIENT_KEY: z.string().optional().default(''),
  TIKTOK_CLIENT_SECRET: z.string().optional().default(''),
  TIKTOK_REDIRECT_URI: z.string().optional().default('http://localhost:5000/api/tiktok/callback'),
  TIKTOK_SCOPES: z.string().default('user.info.basic,video.upload,video.publish'),
  TIKTOK_POST_MODE: z.enum(['DIRECT_OR_INBOX', 'INBOX', 'DIRECT']).default('DIRECT_OR_INBOX'),
  YOUTUBE_CLIENT_ID: z.string().optional().default(''),
  YOUTUBE_CLIENT_SECRET: z.string().optional().default(''),
  YOUTUBE_REDIRECT_URI: z.string().optional().default('http://localhost:5000/api/youtube/callback'),
  YOUTUBE_SCOPES: z
    .string()
    .default(
      'https://www.googleapis.com/auth/youtube.upload,https://www.googleapis.com/auth/youtube.readonly'
    ),
  YOUTUBE_PRIVACY_STATUS: z.enum(['public', 'unlisted', 'private']).default('public'),
});

/**
 * Parse and validate runtime environment variables.
 * @param {NodeJS.ProcessEnv} sourceEnv
 * @returns {object} Validated configuration object
 */
export function parseEnv(sourceEnv = process.env) {
  const parsed = envSchema.safeParse(sourceEnv);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const corsOrigins = data.CORS_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    ...data,
    isProduction: data.NODE_ENV === 'production',
    isTest: data.NODE_ENV === 'test',
    corsOrigins,
    personalScopes: data.LINKEDIN_PERSONAL_SCOPES.split(',').map((s) => s.trim()).filter(Boolean),
    orgScopes: data.LINKEDIN_ORG_SCOPES.split(',').map((s) => s.trim()).filter(Boolean),
    metaScopes: data.META_SCOPES.split(',').map((s) => s.trim()).filter(Boolean),
    tiktokScopes: data.TIKTOK_SCOPES.split(',').map((s) => s.trim()).filter(Boolean),
    youtubeScopes: data.YOUTUBE_SCOPES.split(',').map((s) => s.trim()).filter(Boolean),
    hasGeminiConfig: Boolean(data.GEMINI_API_KEY && !data.GEMINI_API_KEY.startsWith('replace-')),
    hasLinkedInConfig: Boolean(
      data.LINKEDIN_CLIENT_ID &&
        data.LINKEDIN_CLIENT_SECRET &&
        !data.LINKEDIN_CLIENT_ID.startsWith('replace-')
    ),
    hasMetaConfig: Boolean(
      data.META_APP_ID &&
        data.META_APP_SECRET &&
        !data.META_APP_ID.startsWith('replace-')
    ),
    hasTikTokConfig: Boolean(
      data.TIKTOK_CLIENT_KEY &&
        data.TIKTOK_CLIENT_SECRET &&
        !data.TIKTOK_CLIENT_KEY.startsWith('replace-')
    ),
    hasYouTubeConfig: Boolean(
      data.YOUTUBE_CLIENT_ID &&
        data.YOUTUBE_CLIENT_SECRET &&
        !data.YOUTUBE_CLIENT_ID.startsWith('replace-')
    ),
    hasPortfolioGithubToken: Boolean(
      data.PORTFOLIO_GITHUB_TOKEN && !data.PORTFOLIO_GITHUB_TOKEN.startsWith('replace-')
    ),
    hasGithubActionsToken: Boolean(
      (data.GITHUB_ACTIONS_TOKEN && !data.GITHUB_ACTIONS_TOKEN.startsWith('replace-')) ||
        (data.PORTFOLIO_GITHUB_TOKEN && !data.PORTFOLIO_GITHUB_TOKEN.startsWith('replace-'))
    ),
  };
}

let cachedEnv = null;

/**
 * Return cached validated environment config.
 * @returns {object}
 */
export function getEnv() {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

/**
 * Reset cached env (intended for unit tests).
 */
export function resetEnvCache() {
  cachedEnv = null;
}
