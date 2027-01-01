import { getEnv } from '../../config/env.js';
import { getTikTokReadinessStatus, handleTikTokCallback, startTikTokOAuth } from './tiktok.service.js';

export async function handleTikTokStatus(_req, res) {
  res.status(200).json({ success: true, data: getTikTokReadinessStatus() });
}

export async function handleTikTokConnect(req, res, next) {
  try {
    const result = await startTikTokOAuth(req.user.id, {
      addAccount: req.query.addAccount === '1' || req.query.addAccount === 'true',
      manualOnly: req.query.manualOnly === '1' || req.query.manualOnly === 'true',
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleTikTokCallbackRoute(req, res, next) {
  const env = getEnv();
  const wantsJson = req.query.format === 'json' || req.headers.accept?.includes('application/json');

  try {
    const result = await handleTikTokCallback({
      code: req.query.code,
      state: req.query.state,
      error: req.query.error,
      errorDescription: req.query.error_description,
    });

    if (wantsJson) {
      return res.status(result.ok ? 200 : 400).json({ success: result.ok, data: result });
    }

    const redirectUrl = new URL('/app/accounts', env.FRONTEND_URL);
    if (result.ok) {
      redirectUrl.searchParams.set('oauth', 'success');
      redirectUrl.searchParams.set('platform', 'TIKTOK');
    } else {
      redirectUrl.searchParams.set('oauth', 'error');
      redirectUrl.searchParams.set('reason', result.errorCode || 'tiktok_oauth_denied');
    }
    return res.redirect(302, redirectUrl.toString());
  } catch (error) {
    if (wantsJson) return next(error);
    const redirectUrl = new URL('/app/accounts', env.FRONTEND_URL);
    redirectUrl.searchParams.set('oauth', 'error');
    redirectUrl.searchParams.set('reason', error.code || 'tiktok_oauth_failed');
    return res.redirect(302, redirectUrl.toString());
  }
}
