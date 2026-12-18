import { ImageResponse } from 'next/og';
import { getCompareBySlug } from '@/lib/compareData';
import { site } from '@/lib/site';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function CompareOgImage({ params }) {
  const { slug } = await params;
  const item = getCompareBySlug(slug);
  const competitor = item?.competitor || 'Alternatives';
  const heading = `${site.name} vs ${competitor}`;
  const eyebrow = `${site.name} Comparison - Verified Features & Limits`;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: 'linear-gradient(135deg, #0A66C2 0%, #0F172A 100%)',
          color: 'white',
        }}
      >
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 600, color: '#BAE6FD' }}>
          {eyebrow}
        </div>
        <div style={{ display: 'flex', fontSize: 60, fontWeight: 700, lineHeight: 1.15 }}>
          {heading}
        </div>
        <div style={{ display: 'flex', gap: 24, fontSize: 22, opacity: 0.92 }}>
          <span>Official LinkedIn OAuth only</span>
          <span>Personal + Company voices</span>
          <span>Manual company fallback</span>
        </div>
      </div>
    ),
    size
  );
}
