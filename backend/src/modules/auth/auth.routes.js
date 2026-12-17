import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { handleLogin, handleLogout, handleMe } from './auth.controller.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export function createAuthRouter() {
  const router = Router();

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    },
  });

  router.post('/login', authRateLimiter, validate({ body: loginSchema }), handleLogin);
  router.post('/logout', handleLogout);
  router.get('/me', requireAuth, handleMe);

  return router;
}
