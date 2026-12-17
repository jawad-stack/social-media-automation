import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { disconnectPrisma } from './config/prisma.js';
import { logger } from './utils/logger.js';

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info('LinkedIn Autopilot backend listening', {
    port: env.PORT,
    nodeEnv: env.NODE_ENV,
  });
});

async function shutdown(signal) {
  logger.info('Graceful shutdown initiated', { signal });
  server.close(async () => {
    await disconnectPrisma();
    logger.info('Server and database connections closed');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
