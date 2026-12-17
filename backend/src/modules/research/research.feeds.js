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
    },
    {
      name: 'Vercel Engineering & Next.js',
      category: 'Next.js & Web Architecture',
      url: 'https://vercel.com/atom',
    },
    {
      name: 'LangChain Blog',
      category: 'AI Agents & LangGraph',
      url: 'https://blog.langchain.dev/rss/',
    },
    {
      name: 'Google News - Generative AI & Software Engineering',
      category: 'AI & Engineering Industry',
      url: 'https://news.google.com/rss/search?q=generative+AI+software+engineering+when:7d&hl=en-US&gl=US&ceid=US:en',
    },
  ],
  'hawkative-solutions': [
    {
      name: 'Google News - Small Business Automation',
      category: 'Business Automation',
      url: 'https://news.google.com/rss/search?q=small+business+workflow+automation+software+when:7d&hl=en-US&gl=US&ceid=US:en',
    },
    {
      name: 'Google News - Digital Transformation & Custom Software',
      category: 'Digital Transformation',
      url: 'https://news.google.com/rss/search?q=digital+transformation+custom+web+application+SMB+when:7d&hl=en-US&gl=US&ceid=US:en',
    },
    {
      name: 'Google News - EdTech & School Management Systems',
      category: 'School Management & Attendance',
      url: 'https://news.google.com/rss/search?q=school+management+system+attendance+automation+when:14d&hl=en-US&gl=US&ceid=US:en',
    },
  ],
};
