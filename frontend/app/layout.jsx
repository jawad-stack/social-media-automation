import { Inter } from 'next/font/google';
import { site } from '@/lib/site';
import { CookieConsentBanner } from '@/components/CookieConsent';
import { PwaRegistrar } from '@/components/PwaManager';
import './globals.css';

const inter = Inter({ subsets: ['latin'], display: 'swap' });

export const metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} – ${site.tagline}`,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: site.name,
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: 'website',
    siteName: site.name,
    locale: 'en_US',
    url: '/',
    title: `${site.name} – ${site.tagline}`,
    description: site.description,
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: `${site.name} – ${site.tagline}` }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${site.name} – ${site.tagline}`,
    description: site.description,
    images: ['/opengraph-image'],
  },
  robots: site.indexable ? { index: true, follow: true } : { index: false, follow: false },
  verification: {
    google: process.env.GSC_VERIFICATION || undefined,
    other: process.env.BING_VERIFICATION
      ? { 'msvalidate.01': process.env.BING_VERIFICATION }
      : undefined,
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0A66C2',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen bg-slate-50 text-slate-900 antialiased`}>
        <PwaRegistrar />
        {children}
        <CookieConsentBanner />
      </body>
    </html>
  );
}
