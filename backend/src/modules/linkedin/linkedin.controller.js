import { getEnv } from '../../config/env.js';
import {
  handleLinkedInCallback,
  publishContentToLinkedIn,
  startLinkedInOAuth,
} from './linkedin.service.js';

export async function handleConnect(req, res, next) {
  try {
    const { accountType } = req.query;
    const result = await startLinkedInOAuth(req.user.id, accountType, {
      addAccount: req.query.addAccount === '1' || req.query.addAccount === 'true',
      manualOnly: req.query.manualOnly === '1' || req.query.manualOnly === 'true',
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleCallback(req, res, next) {
  const env = getEnv();
  const wantsJson = req.query.format === 'json' || req.headers.accept?.includes('application/json');

  try {
    const result = await handleLinkedInCallback({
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
      redirectUrl.searchParams.set('accountType', result.account.accountType);
    } else {
      redirectUrl.searchParams.set('oauth', 'error');
      redirectUrl.searchParams.set('reason', result.errorCode || 'oauth_denied');
    }
    return res.redirect(302, redirectUrl.toString());
  } catch (error) {
    if (wantsJson) {
      return next(error);
    }
    const redirectUrl = new URL('/app/accounts', env.FRONTEND_URL);
    redirectUrl.searchParams.set('oauth', 'error');
    redirectUrl.searchParams.set('reason', error.code || 'oauth_failed');
    return res.redirect(302, redirectUrl.toString());
  }
}

export async function handlePublishContent(req, res, next) {
  try {
    const published = await publishContentToLinkedIn(req.user.id, req.params.contentId);
    res.status(200).json({ success: true, data: { item: published } });
  } catch (error) {
    next(error);
  }
}
