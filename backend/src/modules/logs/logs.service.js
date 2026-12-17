import { getPrisma } from '../../config/prisma.js';
import { logger, redactSensitive } from '../../utils/logger.js';

/**
 * Persist an audit entry in ActivityLog without breaking caller flow on failure.
 * @param {{ userId?: string|null, level?: 'INFO'|'WARN'|'ERROR', action: string, entityType: string, entityId?: string|null, metadata?: object }} entry
 */
export async function recordActivity(entry, prisma = getPrisma()) {
  try {
    return await prisma.activityLog.create({
      data: {
        userId: entry.userId ?? null,
        level: entry.level ?? 'INFO',
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ? redactSensitive(entry.metadata) : undefined,
      },
    });
  } catch (error) {
    logger.error('Failed to persist ActivityLog', {
      action: entry.action,
      entityType: entry.entityType,
      error,
    });
    return null;
  }
}
