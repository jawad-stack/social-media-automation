import { ImageResponse } from 'next/og';
import { site } from '@/lib/site';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = `Free LinkedIn Hook Generator | ${site.name}`;

export default function HookGeneratorOgImage() {
  const headerText = `${site.name} - Free Tool (No Sign-Up)`;
  const exampleText =
    'Example: "Tutorials teach syntax. Production teaches what fails under load."';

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
          background: 'linear-gradient(135deg, #0F172A 0%, #0A66C2 100%)',
          color: 'white',
        }}
      >
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 600, color: '#7DD3FC' }}>
          {headerText}
        </div>
        <div style={{ display: 'flex', fontSize: 58, fontWeight: 700, lineHeight: 1.15 }}>
          Free LinkedIn Hook Generator
        </div>
        <div
          style={{
            display: 'flex',
            background: 'rgba(255,255,255,0.1)',
            borderRadius: 16,
            padding: '20px 28px',
            fontSize: 24,
            color: '#E2E8F0',
          }}
        >
          {exampleText}
        </div>
      </div>
    ),
    size
  );
}
