'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import DashboardShell from '@/components/DashboardShell';
import EngagementAssistant from '@/components/EngagementAssistant';

function EngagementContent() {
  const searchParams = useSearchParams();
  const contentId = searchParams.get('contentId') || '';

  return (
    <DashboardShell
      title="Comment & Outbound Engagement Assistant"
      subtitle="Reply to comments on your own posts or draft high-signal comments on other people's LinkedIn posts with full thread retention"
    >
      <EngagementAssistant initialContentId={contentId} showHistory maxHistoryItems={40} />
    </DashboardShell>
  );
}

export default function EngagementPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-slate-500">Loading engagement workspace...</div>
      }
    >
      <EngagementContent />
    </Suspense>
  );
}
