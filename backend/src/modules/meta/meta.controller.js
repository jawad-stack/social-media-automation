import { getEnv } from '../../config/env.js';
import { getMetaReadinessStatus, handleMetaCallback, startMetaOAuth } from './meta.service.js';

export async function handleMetaStatus(_req, res) {
  res.status(200).json({ success: true, data: getMetaReadinessStatus() });
}

export async function handleMetaConnect(req, res, next) {
  try {
    const result = await startMetaOAuth(req.user.id, {
      addAccount: req.query.addAccount === '1' || req.query.addAccount === 'true',
      reauth: req.query.reauth === '1' || req.query.reauth === 'true',
      manualOnly: req.query.manualOnly === '1' || req.query.manualOnly === 'true',
      videoKitEnabled: req.query.videoKit === '1' || req.query.videoKit === 'true',
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleMetaCallbackRoute(req, res, next) {
  const env = getEnv();
  const wantsJson = req.query.format === 'json' || req.headers.accept?.includes('application/json');

  try {
    const result = await handleMetaCallback({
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
      redirectUrl.searchParams.set('platform', 'META');
    } else {
      redirectUrl.searchParams.set('oauth', 'error');
      redirectUrl.searchParams.set('reason', result.errorCode || 'meta_oauth_denied');
    }
    return res.redirect(302, redirectUrl.toString());
  } catch (error) {
    if (wantsJson) return next(error);
    const redirectUrl = new URL('/app/accounts', env.FRONTEND_URL);
    redirectUrl.searchParams.set('oauth', 'error');
    redirectUrl.searchParams.set('reason', error.code || 'meta_oauth_failed');
    return res.redirect(302, redirectUrl.toString());
  }
}
