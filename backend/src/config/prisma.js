import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;

/**
 * Create or reuse a singleton PrismaClient instance.
 * Avoids exhausting connection pools across module reloads.
 * @returns {PrismaClient}
 */
export function getPrisma() {
  if (!globalForPrisma.__prismaClient) {
    globalForPrisma.__prismaClient = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }
  return globalForPrisma.__prismaClient;
}

/**
 * Verify database connectivity and measure query latency.
 * @param {PrismaClient} [client]
 * @returns {Promise<{ ok: boolean, latencyMs: number, error?: string }>}
 */
export async function checkDatabaseHealth(client = getPrisma()) {
  const start = performance.now();
  try {
    await client.$queryRaw`SELECT 1`;
    return {
      ok: true,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      error: error?.code || 'DB_CONNECTION_ERROR',
    };
  }
}

/**
 * Gracefully disconnect the singleton Prisma client.
 * @returns {Promise<void>}
 */
export async function disconnectPrisma() {
  if (globalForPrisma.__prismaClient) {
    await globalForPrisma.__prismaClient.$disconnect();
    globalForPrisma.__prismaClient = undefined;
  }
}
