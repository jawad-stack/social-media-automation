import { getPrisma } from '../../config/prisma.js';

/**
 * Aggregate only real stored content counts and authorized AnalyticsSnapshot metrics.
 * Never fabricates impressions, reactions, or engagement metrics.
 */
export async function getAnalyticsOverview(userId, { brandId, days = 30 } = {}, prisma = getPrisma()) {
  const since = new Date(Date.now() - Math.min(Number(days) || 30, 365) * 24 * 60 * 60 * 1000);

  const [accounts, contentGroups, snapshotTotals, trendSnapshots] = await Promise.all([
    prisma.socialAccount.findMany({
      where: { userId },
      select: {
        id: true,
        accountName: true,
        accountType: true,
        connectionStatus: true,
        publishingEnabled: true,
        permissions: true,
      },
    }),
    prisma.content.groupBy({
      by: ['status'],
      where: {
        brand: { userId },
        ...(brandId ? { brandId } : {}),
      },
      _count: { _all: true },
    }),
    prisma.analyticsSnapshot.aggregate({
      where: {
        socialAccount: { userId },
        capturedAt: { gte: since },
      },
      _sum: {
        impressions: true,
        reactions: true,
        comments: true,
        shares: true,
        clicks: true,
      },
      _count: { _all: true },
    }),
    prisma.analyticsSnapshot.findMany({
      where: {
        socialAccount: { userId },
        capturedAt: { gte: since },
      },
      include: {
        socialAccount: { select: { id: true, accountName: true, accountType: true } },
        content: { select: { id: true, title: true } },
      },
      orderBy: { capturedAt: 'asc' },
      take: 200,
    }),
  ]);

  const countsByStatus = Object.fromEntries(
    contentGroups.map((group) => [group.status, group._count._all])
  );

  const hasAnalyticsScope = accounts.some((acc) =>
    acc.permissions?.some((scope) =>
      ['r_organization_social', 'r_member_postAnalytics'].includes(scope)
    )
  );

  return {
    windowDays: Number(days) || 30,
    apiSyncAvailable: hasAnalyticsScope,
    apiSyncNote: hasAnalyticsScope
      ? 'Authorized analytics scopes detected.'
      : 'LinkedIn post/organization analytics API scopes are not approved on this app. Only real published counts and authorized snapshots are displayed.',
    contentStats: {
      published: countsByStatus.PUBLISHED || 0,
      scheduled: countsByStatus.SCHEDULED || 0,
      pendingManual: countsByStatus.PENDING_MANUAL || 0,
      failed: countsByStatus.FAILED || 0,
      draft: countsByStatus.DRAFT || 0,
    },
    metrics: {
      snapshotCount: snapshotTotals._count._all || 0,
      impressions: snapshotTotals._sum.impressions || 0,
      reactions: snapshotTotals._sum.reactions || 0,
      comments: snapshotTotals._sum.comments || 0,
      shares: snapshotTotals._sum.shares || 0,
      clicks: snapshotTotals._sum.clicks || 0,
    },
    trends: trendSnapshots,
  };
}
