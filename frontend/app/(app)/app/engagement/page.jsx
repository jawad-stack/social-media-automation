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
      title="Comment Engagement Assistant"
      subtitle="Select any post or paste external post text, paste the LinkedIn comment, and generate tailored replies"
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
