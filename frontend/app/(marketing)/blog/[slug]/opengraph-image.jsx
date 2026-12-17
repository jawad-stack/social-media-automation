import { ImageResponse } from 'next/og';
import { fetchPublicPostBySlug } from '@/lib/publicContent';
import { site } from '@/lib/site';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function BlogPostOgImage({ params }) {
  const { slug } = await params;
  const post = await fetchPublicPostBySlug(slug);
  const title = post?.title || `${site.name} LinkedIn Growth Guide`;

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
        <div style={{ fontSize: 24, fontWeight: 600, color: '#93C5FD' }}>
          {site.name} · LinkedIn Guide
        </div>
        <div style={{ fontSize: 54, fontWeight: 700, lineHeight: 1.18 }}>{title}</div>
        <div style={{ fontSize: 24, opacity: 0.88 }}>
          {site.company.legalName} · Official-API LinkedIn Publishing
        </div>
      </div>
    ),
    size
  );
}
