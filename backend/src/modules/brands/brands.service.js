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

/**
 * Create a new Brand / Channel workspace (supports manual-only channels for Video Studio Kit).
 */
export async function createBrand(userId, payload, prisma = getPrisma()) {
  const baseSlug = String(payload.name || 'channel')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'channel';
  const slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

  const created = await prisma.brand.create({
    data: {
      userId,
      slug,
      name: String(payload.name).trim(),
      description: String(payload.description || '3D Story & Short-Form Video Channel').trim(),
      brandType: payload.brandType === 'COMPANY' ? 'COMPANY' : 'PERSONAL',
      toneOfVoice: String(payload.toneOfVoice || 'Engaging, dramatic, relatable storytelling').trim(),
      targetAudience: String(payload.targetAudience || 'Social video viewers on Facebook, Instagram, YouTube').trim(),
      contentPillars: Array.isArray(payload.contentPillars) && payload.contentPillars.length
        ? payload.contentPillars
        : ['Everyday Safety & Decisions', 'Street Smarts & Scams', 'Relatable Family Drama'],
      topics: Array.isArray(payload.topics) && payload.topics.length
        ? payload.topics
        : ['Kitchen gas leak emergency', 'Fake ATM helper scam', 'Late night cab route change'],
      languagePreferences: payload.languagePreferences || 'Roman Urdu, Hindi, or English',
      hashtags: Array.isArray(payload.hashtags) ? payload.hashtags : ['#StoryTime', '#3DAnimation'],
      postingDays: Array.isArray(payload.postingDays) && payload.postingDays.length ? payload.postingDays : [1, 3, 5],
      postingTime: payload.postingTime || '18:00',
      timezone: payload.timezone || 'Asia/Karachi',
      postsPerWeek: Number.isFinite(Number(payload.postsPerWeek)) ? Number(payload.postsPerWeek) : 3,
      defaultAccountId: payload.defaultAccountId || null,
      isActive: payload.isActive !== false,
    },
  });

  await recordActivity(
    {
      userId,
      action: 'BRAND_CREATED',
      entityType: 'Brand',
      entityId: created.id,
      metadata: { name: created.name, brandType: created.brandType, isActive: created.isActive },
    },
    prisma
  );

  return created;
}
