import { ImageResponse } from 'next/og';
import { site } from '@/lib/site';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = `${site.name} — ${site.tagline}`;

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 80,
          background: 'linear-gradient(135deg, #0A66C2 0%, #004182 100%)',
          color: 'white',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            fontSize: 24,
            fontWeight: 600,
            opacity: 0.9,
            letterSpacing: 1,
          }}
        >
          {site.company.legalName.toUpperCase()}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.1 }}>{site.name}</div>
          <div style={{ fontSize: 38, marginTop: 24, opacity: 0.92 }}>{site.tagline}</div>
        </div>
        <div style={{ fontSize: 24, opacity: 0.8 }}>
          Plan, write, and schedule LinkedIn posts for personal profiles and company pages
        </div>
      </div>
    ),
    size
  );
}
