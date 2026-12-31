import { XMLParser } from 'fast-xml-parser';

/**
 * Curated, permitted public RSS/Atom feeds per brand slug.
 * Never includes LinkedIn scraping or unauthorized endpoints.
 */
export const DEFAULT_BRAND_FEEDS = {
  'personal-linkedin': [
    {
      name: 'Node.js Official Blog',
      category: 'Backend & Node.js',
      url: 'https://nodejs.org/en/feed/blog.xml',
      sourceType: 'rss',
    },
    {
      name: 'Vercel Engineering & Next.js',
      category: 'Next.js & Web Architecture',
      url: 'https://vercel.com/atom',
      sourceType: 'rss',
    },
    {
      name: 'LangChain Blog',
      category: 'AI Agents & LangGraph',
      url: 'https://blog.langchain.dev/rss/',
      sourceType: 'rss',
    },
    {
      name: 'Google News - Generative AI & Software Engineering',
      category: 'AI & Engineering Industry',
      url: 'https://news.google.com/rss/search?q=generative+AI+software+engineering+when:7d&hl=en-US&gl=US&ceid=US:en',
      sourceType: 'google_news',
    },
  ],
  'hawkative-solutions': [
    {
      name: 'Google News - Small Business Automation',
      category: 'Business Automation',
      url: 'https://news.google.com/rss/search?q=small+business+workflow+automation+software+when:7d&hl=en-US&gl=US&ceid=US:en',
      sourceType: 'google_news',
    },
    {
      name: 'Google News - Digital Transformation & Custom Software',
      category: 'Digital Transformation',
      url: 'https://news.google.com/rss/search?q=digital+transformation+custom+web+application+SMB+when:7d&hl=en-US&gl=US&ceid=US:en',
      sourceType: 'google_news',
    },
    {
      name: 'Google News - EdTech & School Management Systems',
      category: 'School Management & Attendance',
      url: 'https://news.google.com/rss/search?q=school+management+system+attendance+automation+when:14d&hl=en-US&gl=US&ceid=US:en',
      sourceType: 'google_news',
    },
  ],
};

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

export function stripHtml(input = '') {
  return String(input)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractText(field) {
  if (!field) return '';
  if (typeof field === 'string') return field;
  if (typeof field === 'object' && typeof field['#text'] === 'string') return field['#text'];
  return String(field);
}

function extractAtomLink(linkField) {
  if (!linkField) return null;
  if (typeof linkField === 'string') return linkField;
  if (Array.isArray(linkField)) {
    const alt = linkField.find((l) => l?.['@_rel'] === 'alternate') || linkField[0];
    return alt?.['@_href'] || null;
  }
  return linkField['@_href'] || null;
}

export function isValidHttpUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Parse RSS 2.0 or Atom XML string into normalized feed item objects.
 * Remains 100% backward-compatible with existing RSS/Atom callers.
 */
export function parseFeedXml(xmlText, feedMeta = {}) {
  const parsed = xmlParser.parse(xmlText);
  const items = [];
  const sourceName = feedMeta?.name || 'RSS Feed';
  const category = feedMeta?.category || 'Engineering';
  const sourceType = feedMeta?.sourceType || 'rss';

  if (parsed?.rss?.channel?.item) {
    const rawItems = Array.isArray(parsed.rss.channel.item)
      ? parsed.rss.channel.item
      : [parsed.rss.channel.item];

    for (const entry of rawItems) {
      const link = extractText(entry.link).trim();
      const title = stripHtml(extractText(entry.title));
      if (!title || !isValidHttpUrl(link)) continue;

      items.push({
        title,
        description: stripHtml(extractText(entry.description || entry['content:encoded'])).slice(
          0,
          600
        ),
        source: sourceName,
        sourceType,
        sourceUrl: link,
        publishedAt: entry.pubDate ? new Date(entry.pubDate) : null,
        category,
      });
    }
  } else if (parsed?.feed?.entry) {
    const rawEntries = Array.isArray(parsed.feed.entry)
      ? parsed.feed.entry
      : [parsed.feed.entry];

    for (const entry of rawEntries) {
      const link = extractAtomLink(entry.link);
      const title = stripHtml(extractText(entry.title));
      if (!title || !isValidHttpUrl(link)) continue;

      const dateStr = entry.published || entry.updated;
      items.push({
        title,
        description: stripHtml(extractText(entry.summary || entry.content)).slice(0, 600),
        source: sourceName,
        sourceType,
        sourceUrl: link,
        publishedAt: dateStr ? new Date(dateStr) : null,
        category,
      });
    }
  }

  return items.filter(
    (item) => !item.publishedAt || !Number.isNaN(item.publishedAt.getTime())
  );
}

/**
 * Fetch and parse a single RSS/Atom feed with bounded timeout.
 */
export async function fetchSingleFeed(feed, fetchImpl = fetch, options = {}) {
  const timeoutMs = options.timeoutMs ?? 6000;
  const response = await fetchImpl(feed.url, {
    headers: {
      'User-Agent':
        options.userAgent ||
        'LinkedInAutopilotResearchBot/1.0 (+https://jawad-iqbal.vercel.app)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
    },
    signal: options.signal || AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Feed returned HTTP ${response.status}`);
  }

  const xml = await response.text();
  return parseFeedXml(xml, feed);
}
