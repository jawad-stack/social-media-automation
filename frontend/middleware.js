import { NextResponse } from 'next/server';

const SESSION_COOKIE = 'la_session';
const NOINDEX_PREFIXES = ['/app', '/login', '/api', '/offline'];
const TIKTOK_VERIFY_PATTERN = /^\/tiktok[A-Za-z0-9_-]+\.txt$/;

export function middleware(req) {
  const { pathname, search } = req.nextUrl;

  if (TIKTOK_VERIFY_PATTERN.test(pathname)) {
    const tokenValue =
      process.env.TIKTOK_SITE_VERIFICATION ||
      'tiktok-developers-site-verification=9WsMHbpDmSOlMeMj3B3VelVinSqVMBkv';
    return new NextResponse(tokenValue, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  const host = req.headers.get('host') ?? '';
  const canonicalHost = process.env.CANONICAL_HOST;

  // 1) Redirect old vercel.app host to custom canonical host in production when configured
  if (
    canonicalHost &&
    process.env.VERCEL_ENV === 'production' &&
    host !== canonicalHost &&
    host.endsWith('.vercel.app')
  ) {
    return NextResponse.redirect(`https://${canonicalHost}${pathname}${search}`, 301);
  }

  const hasSession = Boolean(req.cookies.get(SESSION_COOKIE)?.value);

  // 2) Protect /app on the server: instant 307 redirect with no client-side API wait
  if (pathname.startsWith('/app') && !hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url, 307);
  }

  // 3) Redirect authenticated users away from /login
  if (pathname === '/login' && hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = '/app';
    url.search = '';
    return NextResponse.redirect(url, 307);
  }

  const res = NextResponse.next();

  // 4) Keep private surfaces, preview deployments, and non-indexable hosts out of search indexes
  const isPrivate = NOINDEX_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isPreview = Boolean(process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production');
  const isProdHost = canonicalHost ? host === canonicalHost : !isPreview;
  const indexingDisabled = process.env.NEXT_PUBLIC_INDEXABLE === 'false';

  if (isPrivate || !isProdHost || indexingDisabled) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return res;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|pwa-192.png|pwa-512.png|pwa-maskable-512.png|manifest.webmanifest|sw.js|opengraph-image|robots.txt|sitemap.xml|llms.txt).*)',
  ],
};
