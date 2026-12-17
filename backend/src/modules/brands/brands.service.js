import { getPrisma } from '../../config/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { recordActivity } from '../logs/logs.service.js';

/**
 * List all brands owned by the authenticated user.
 * @param {string} userId
 */
export async function listBrands(userId, prisma = getPrisma()) {
  return prisma.brand.findMany({
    where: { userId },
    include: {
      defaultAccount: {
        select: {
          id: true,
          accountType: true,
          accountName: true,
          connectionStatus: true,
          publishingEnabled: true,
        },
      },
      _count: {
        select: {
          contents: true,
          contentIdeas: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Fetch a single brand owned by the user.
 * @param {string} userId
 * @param {string} brandId
 */
export async function getBrandById(userId, brandId, prisma = getPrisma()) {
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, userId },
    include: {
      defaultAccount: {
        select: {
          id: true,
          accountType: true,
          accountName: true,
          connectionStatus: true,
          publishingEnabled: true,
          capabilityReason: true,
        },
      },
    },
  });

  if (!brand) {
    throw new NotFoundError('Brand not found', 'BRAND_NOT_FOUND');
  }
  return brand;
}

/**
 * Update brand positioning, tone, topics, hashtags, or schedule preferences.
 * @param {string} userId
 * @param {string} brandId
 * @param {object} updates
 */
export async function updateBrand(userId, brandId, updates, prisma = getPrisma()) {
  await getBrandById(userId, brandId, prisma);

  const updated = await prisma.brand.update({
    where: { id: brandId },
    data: updates,
  });

  await recordActivity(
    {
      userId,
      action: 'BRAND_UPDATED',
      entityType: 'Brand',
      entityId: brandId,
      metadata: { updatedFields: Object.keys(updates) },
    },
    prisma
  );

  return updated;
}
