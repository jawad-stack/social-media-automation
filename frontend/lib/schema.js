import { site } from './site';

export const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${site.url}/#organization`,
  name: site.company.legalName,
  url: site.url,
  logo: `${site.url}/icon.png`,
  email: site.company.email,
  foundingDate: site.company.founded,
  ...(site.sameAs.length > 0 ? { sameAs: site.sameAs } : {}),
};

export const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${site.url}/#website`,
  name: site.name,
  url: site.url,
  publisher: { '@id': `${site.url}/#organization` },
};

export const softwareSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  '@id': `${site.url}/#software`,
  name: site.name,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  description: site.description,
  url: site.url,
  publisher: { '@id': `${site.url}/#organization` },
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
    description: 'Starter plan (free self-hosted & personal workspace)',
  },
};

export function faqSchema(items = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };
}

export function breadcrumbSchema(crumbs = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: `${site.url}${crumb.path}`,
    })),
  };
}

export function articleSchema({ title, description, slug, published, updated, author }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    mainEntityOfPage: `${site.url}/blog/${slug}`,
    datePublished: published,
    dateModified: updated,
    author: {
      '@type': 'Person',
      name: author?.name || site.company.founder.name,
      ...(author?.url ? { url: author.url } : {}),
    },
    publisher: { '@id': `${site.url}/#organization` },
    image: `${site.url}/blog/${slug}/opengraph-image`,
  };
}
