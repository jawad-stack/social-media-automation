import { ImageResponse } from 'next/og';
import { site } from '@/lib/site';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = `Free LinkedIn Post Formatter & Preview | ${site.name}`;

export default function FormatterOgImage() {
  const eyebrow = `${site.name} - Free Client-Side Utility`;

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
          background: 'linear-gradient(135deg, #0A66C2 0%, #1E293B 100%)',
          color: 'white',
        }}
      >
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 600, color: '#BAE6FD' }}>
          {eyebrow}
        </div>
        <div style={{ display: 'flex', fontSize: 56, fontWeight: 700, lineHeight: 1.15 }}>
          LinkedIn Post Formatter &amp; See-More Preview
        </div>
        <div style={{ display: 'flex', fontSize: 24, opacity: 0.9 }}>
          Bold &amp; italic Unicode text · Mobile &amp; desktop fold check · 3,000-character counter
        </div>
      </div>
    ),
    size
  );
}
