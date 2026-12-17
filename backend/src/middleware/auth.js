import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { timingSafeEqualString } from '../utils/crypto.js';

export const AUTH_COOKIE_NAME = 'la_session';

function extractJwtToken(req) {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

/**
 * Require an authenticated operator session via HTTP-only cookie or Bearer JWT.
 */
export function requireAuth(req, _res, next) {
  const token = extractJwtToken(req);
  if (!token) {
    return next(new UnauthorizedError('Authentication required'));
  }

  try {
    const env = getEnv();
    const decoded = jwt.verify(token, env.JWT_SECRET);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name || null,
    };
    return next();
  } catch {
    return next(new UnauthorizedError('Invalid or expired session token', 'INVALID_TOKEN'));
  }
}

/**
 * Protect scheduled worker endpoints using a dedicated timing-safe secret header.
 */
export function requireWorkerSecret(req, _res, next) {
  const providedSecret = req.headers['x-worker-secret'];
  if (typeof providedSecret !== 'string' || !providedSecret) {
    return next(new UnauthorizedError('Worker secret is required', 'WORKER_UNAUTHORIZED'));
  }

  const env = getEnv();
  if (!timingSafeEqualString(providedSecret, env.WORKER_SECRET)) {
    return next(new ForbiddenError('Invalid worker secret', 'WORKER_FORBIDDEN'));
  }

  return next();
}
