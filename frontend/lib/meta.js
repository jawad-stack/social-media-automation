import { site } from './site';

export function pageMeta({
  path,
  title,
  description,
  image = '/opengraph-image',
  type = 'website',
  publishedTime,
  modifiedTime,
}) {
  const resolvedTitle =
    typeof title === 'string'
      ? `${title} | ${site.name}`
      : title?.absolute || `${site.name} – ${site.tagline}`;

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      url: path,
      title: resolvedTitle,
      description,
      siteName: site.name,
      locale: 'en_US',
      type,
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
      images: [{ url: image, width: 1200, height: 630, alt: resolvedTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: resolvedTitle,
      description,
      images: [image],
    },
  };
}
