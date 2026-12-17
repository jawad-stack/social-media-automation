import { getEnv } from '../../config/env.js';
import { AUTH_COOKIE_NAME } from '../../middleware/auth.js';
import { getAuthenticatedProfile, loginWithPassword } from './auth.service.js';

function getCookieOptions() {
  const env = getEnv();
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

export async function handleLogin(req, res, next) {
  try {
    const { token, user } = await loginWithPassword(req.body);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

export async function handleLogout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, { ...getCookieOptions(), maxAge: 0 });
  res.status(200).json({
    success: true,
    data: { message: 'Logged out' },
  });
}

export async function handleMe(req, res, next) {
  try {
    const user = await getAuthenticatedProfile(req.user.id);
    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}
