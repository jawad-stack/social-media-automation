const BASE = (process.argv[2] || '').replace(/\/$/, '');
if (!BASE) {
  console.error('Usage: node scripts/seo-smoke.mjs <base-url>');
  process.exit(1);
}

const isVercelHost = BASE.includes('vercel.app');
const fail = [];
const warn = [];

async function get(path, init = {}) {
  return fetch(`${BASE}${path}`, { redirect: 'manual', ...init });
}

const PAGES = [
  '/',
  '/features',
  '/how-it-works',
  '/pricing',
  '/faq',
  '/about',
  '/contact',
  '/linkedin-safety',
  '/security',
  '/changelog',
  '/status',
  '/privacy',
  '/terms',
  '/blog',
  '/blog/how-often-to-post-on-linkedin',
  '/blog/is-linkedin-automation-safe',
  '/compare/postcadence-vs-taplio',
  '/compare/postcadence-vs-buffer',
  '/compare/postcadence-vs-authoredup',
  '/tools/linkedin-hook-generator',
  '/tools/linkedin-post-formatter',
];

const MIN_WORDS = {
  '/about': 500,
  '/contact': 250,
  '/features': 700,
  '/how-it-works': 600,
  '/pricing': 600,
  '/security': 450,
  '/compare/postcadence-vs-taplio': 900,
  '/compare/postcadence-vs-buffer': 900,
  '/compare/postcadence-vs-authoredup': 900,
  '/blog/how-often-to-post-on-linkedin': 1500,
  '/blog/is-linkedin-automation-safe': 1500,
};

function countWords(html) {
  const main = html.match(/<main[\s\S]*<\/main>/i)?.[0] ?? html;
  return main
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
}

for (const path of PAGES) {
  const res = await get(path);
  const html = await res.text();
  const rawTitle = (html.match(/<title[^>]*>([^<]*)/i) || [])[1] ?? '';
  const title = rawTitle
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"');

  if (res.status !== 200) {
    fail.push(`${path} -> HTTP ${res.status}`);
  }
  if (!title) {
    fail.push(`${path} missing <title>`);
  } else {
    if (title.length > 60) {
      fail.push(`${path} title length ${title.length} > 60: "${title}"`);
    }
    if ((title.match(/PostCadence/g) || []).length > 1) {
      fail.push(`${path} title repeats brand: "${title}"`);
    }
  }

  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  if (h1Count !== 1) {
    fail.push(`${path} expected 1 <h1>, got ${h1Count}`);
  }

  const ogMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  const og = ogMatch?.[1];
  if (!og) {
    fail.push(`${path} missing og:image`);
  } else {
    const ogRes = await fetch(og, { method: 'GET' });
    if (ogRes.status !== 200) {
      fail.push(`${path} og:image returned HTTP ${ogRes.status} (${og})`);
    }
  }

  if (/vercel\.app/i.test(html) && !isVercelHost) {
    fail.push(`${path} still references vercel.app on custom domain`);
  }

  const words = countWords(html);
  if (MIN_WORDS[path] && words < MIN_WORDS[path]) {
    fail.push(`${path} word count ${words} < minimum ${MIN_WORDS[path]}`);
  }
}

const aboutHtml = await (await get('/about')).text();
if (!/"@type"\s*:\s*"Person"/.test(aboutHtml)) {
  fail.push('/about missing Person JSON-LD schema');
}

const homeHtml = await (await get('/')).text();
if (!/"founder"/.test(homeHtml)) {
  fail.push('Homepage Organization schema missing founder reference');
}
if (/"sameAs"\s*:\s*\[\s*\]/.test(homeHtml)) {
  fail.push('Homepage Organization schema contains empty sameAs array');
}
if (!homeHtml.includes('sameAs') && !isVercelHost) {
  warn.push('OWNER reminder: populate site.sameAs once company profiles exist');
}

const appRes = await get('/app');
if (appRes.status !== 307) {
  fail.push(`/app unauthenticated expected 307 redirect, got ${appRes.status}`);
}

const loginRes = await get('/login');
if (loginRes.status === 200 && !/noindex/i.test(loginRes.headers.get('x-robots-tag') ?? '')) {
  fail.push('/login missing X-Robots-Tag: noindex');
}

const sitemapXml = await (await get('/sitemap.xml')).text();
const lastmods = new Set([...sitemapXml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]));
if (lastmods.size < 2) {
  fail.push(`sitemap.xml lastmod dates look uniform/build-time (${lastmods.size} distinct)`);
}

const robotsTxt = await (await get('/robots.txt')).text();
if (/^Host:/im.test(robotsTxt)) {
  fail.push('robots.txt still includes Host: directive');
}

const manifestRes = await get('/manifest.webmanifest');
if (manifestRes.status !== 200) {
  fail.push(`/manifest.webmanifest -> HTTP ${manifestRes.status}`);
} else {
  const manifest = await manifestRes.json().catch(() => null);
  if (!manifest?.short_name || !Array.isArray(manifest?.icons) || manifest.icons.length < 2) {
    fail.push('/manifest.webmanifest missing required PWA fields/icons');
  } else {
    for (const icon of manifest.icons) {
      const iconRes = await get(icon.src);
      if (iconRes.status !== 200) {
        fail.push(`PWA icon ${icon.src} returned HTTP ${iconRes.status}`);
      }
    }
  }
}

const swRes = await get('/sw.js');
if (swRes.status !== 200) {
  fail.push(`/sw.js -> HTTP ${swRes.status}`);
}

const offlineRes = await get('/offline');
if (offlineRes.status !== 200 || !/noindex/i.test(offlineRes.headers.get('x-robots-tag') ?? '')) {
  fail.push(`/offline expected 200 + noindex, got ${offlineRes.status}`);
}

if (warn.length > 0) {
  console.warn('Warnings:\n - ' + warn.join('\n - '));
}

if (fail.length > 0) {
  console.error('SEO smoke failed:\n - ' + fail.join('\n - '));
  process.exit(1);
}

console.log(`SEO smoke passed across ${PAGES.length} pages (${BASE})`);
