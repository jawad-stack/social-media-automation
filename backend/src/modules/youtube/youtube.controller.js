import { getEnv } from '../../config/env.js';
import {
  getYouTubeReadinessStatus,
  handleYouTubeCallback,
  startYouTubeOAuth,
} from './youtube.service.js';

export async function handleYouTubeStatus(_req, res) {
  res.status(200).json({ success: true, data: getYouTubeReadinessStatus() });
}

export async function handleYouTubeConnect(req, res, next) {
  try {
    const result = await startYouTubeOAuth(req.user.id, {
      addAccount: req.query.addAccount === '1' || req.query.addAccount === 'true',
      manualOnly: req.query.manualOnly === '1' || req.query.manualOnly === 'true',
      videoKitEnabled: req.query.videoKit === '1' || req.query.videoKit === 'true',
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleYouTubeCallbackRoute(req, res, next) {
  const env = getEnv();
  const wantsJson = req.query.format === 'json' || req.headers.accept?.includes('application/json');

  try {
    const result = await handleYouTubeCallback({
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
      redirectUrl.searchParams.set('platform', 'YOUTUBE');
    } else {
      redirectUrl.searchParams.set('oauth', 'error');
      redirectUrl.searchParams.set('reason', result.errorCode || 'youtube_oauth_denied');
    }
    return res.redirect(302, redirectUrl.toString());
  } catch (error) {
    if (wantsJson) return next(error);
    const redirectUrl = new URL('/app/accounts', env.FRONTEND_URL);
    redirectUrl.searchParams.set('oauth', 'error');
    redirectUrl.searchParams.set('reason', error.code || 'youtube_oauth_failed');
    return res.redirect(302, redirectUrl.toString());
  }
}
