import { site } from './site';

export function pageMeta({
  path,
  title,
  description,
  image = '/opengraph-image',
  useRouteOgImage = false,
  type = 'website',
  publishedTime,
  modifiedTime,
}) {
  const resolvedTitle =
    typeof title === 'string'
      ? title.toLowerCase().includes(site.name.toLowerCase())
        ? title
        : `${title} | ${site.name}`
      : title?.absolute || `${site.name} - ${site.tagline}`;

  const ogImages = useRouteOgImage
    ? undefined
    : [{ url: image, width: 1200, height: 630, alt: resolvedTitle }];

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
      ...(ogImages ? { images: ogImages } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: resolvedTitle,
      description,
      ...(useRouteOgImage ? {} : { images: [image] }),
    },
  };
}
