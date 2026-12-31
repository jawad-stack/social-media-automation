import { Router } from 'express';
import { checkDatabaseHealth } from '../../config/prisma.js';
import { getEnv } from '../../config/env.js';

/**
 * Create health check router for liveness and database readiness probes.
 * @param {{ checkDb?: () => Promise<{ ok: boolean, latencyMs: number, error?: string }> }} [deps]
 */
export function createHealthRouter(deps = {}) {
  const router = Router();
  const checkDb = deps.checkDb || (() => checkDatabaseHealth());

  router.get('/', (_req, res) => {
    const env = getEnv();
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        service: 'linkedin-autopilot-backend',
        environment: env.NODE_ENV,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        capabilities: {
          geminiConfigured: env.hasGeminiConfig,
          linkedInConfigured: env.hasLinkedInConfig,
          remotionConfigured: env.hasGithubActionsToken,
        },
      },
    });
  });

  router.get('/db', async (_req, res) => {
    const dbStatus = await checkDb();
    const statusCode = dbStatus.ok ? 200 : 503;

    res.status(statusCode).json({
      success: dbStatus.ok,
      data: {
        status: dbStatus.ok ? 'ready' : 'degraded',
        database: dbStatus,
        timestamp: new Date().toISOString(),
      },
    });
  });

  return router;
}
