import { site } from '@/lib/site';

export default function manifest() {
  return {
    name: `${site.name} – ${site.tagline}`,
    short_name: site.name,
    description: site.description,
    id: '/app',
    start_url: '/app?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#F8FAFC',
    theme_color: '#0A66C2',
    categories: ['business', 'productivity', 'social'],
    icons: [
      {
        src: '/pwa-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Content Studio',
        short_name: 'Studio',
        description: 'Draft and schedule a new LinkedIn post',
        url: '/app/studio?source=pwa-shortcut',
        icons: [{ src: '/pwa-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Comment Replies',
        short_name: 'Engagement',
        description: 'Reply to comments or comment on posts',
        url: '/app/engagement?source=pwa-shortcut',
        icons: [{ src: '/pwa-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Publishing Queue',
        short_name: 'Queue',
        description: 'View scheduled and manual posts',
        url: '/app/queue?source=pwa-shortcut',
        icons: [{ src: '/pwa-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
