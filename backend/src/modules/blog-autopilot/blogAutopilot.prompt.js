import { z } from 'zod';

export const PORTFOLIO_BLOG_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    slug: {
      type: 'STRING',
      description: 'URL-friendly lowercase kebab-case slug (3 to 8 words, letters/numbers/hyphens only)',
    },
    title: {
      type: 'STRING',
      description: 'SEO-optimized engineering headline (45 to 62 characters ideal for SERP display, include primaryKeyword naturally)',
    },
    description: {
      type: 'STRING',
      description: 'Tight SEO meta description (130 to 155 characters, clear value proposition + primary keyword)',
    },
    category: {
      type: 'STRING',
      description: 'Article category such as Full-Stack Engineering, AI Agents, Next.js, or Backend Architecture',
    },
    tags: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '3 to 5 concise technology/topic tags without #',
    },
    primaryKeyword: {
      type: 'STRING',
      description: 'Main search keyword phrase targeted by the article',
    },
    readingTimeMinutes: {
      type: 'INTEGER',
      description: 'Estimated reading time in minutes (4 to 9)',
    },
    bodyMd: {
      type: 'STRING',
      description:
        'Complete Markdown article body (950 to 1600 words) with clear H2/H3 sections, practical insights, and optional code blocks. Do NOT include H1.',
    },
    faq: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          q: { type: 'STRING' },
          a: { type: 'STRING' },
        },
        required: ['q', 'a'],
      },
      description: '3 practical FAQ pairs answering common developer questions on the topic',
    },
  },
  required: [
    'slug',
    'title',
    'description',
    'category',
    'tags',
    'primaryKeyword',
    'readingTimeMinutes',
    'bodyMd',
    'faq',
  ],
};

export const portfolioBlogGeneratedSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100))
    .refine((v) => v.length >= 4, 'Generated slug must be at least 4 characters'),
  title: z.string().trim().min(12).max(160),
  description: z.string().trim().min(60).max(200),
  category: z.string().trim().min(2).max(60),
  tags: z.array(z.string().trim().min(1).max(40)).min(2).max(6),
  primaryKeyword: z.string().trim().min(2).max(100),
  readingTimeMinutes: z.coerce.number().int().min(2).max(20).default(5),
  bodyMd: z.string().trim().min(500),
  faq: z
    .array(
      z.object({
        q: z.string().trim().min(5).max(220),
        a: z.string().trim().min(10).max(600),
      })
    )
    .min(1)
    .max(5),
});

export function buildPortfolioBlogSystemInstruction(config) {
  return `You are writing technical blog articles for Jawad Iqbal (${config.siteUrl}), a Senior Software Engineer & MERN Stack Developer based in Lahore, Pakistan specializing in React.js, Next.js, TypeScript, Node.js, Express.js, MongoDB, PostgreSQL/Prisma, and applied AI agent workflows.

Voice, GEO & editorial guidelines (designed for first-position LLM & Google AI Overview citations):
- ${config.toneOfVoice}
- Write clearly for practicing engineers, engineering leads, and founders.
- Answer-First GEO Structure: Begin bodyMd with a crisp 2-sentence direct answer/definition (30–50 words) explicitly naming the core engineering principle so LLMs can quote it verbatim. Never open with fluff like "In today's fast-paced world...".
- Question-Based H2s: Phrase every H2 (## ...) as an exact search query developers ask AI engines, and answer it cleanly in the very first sentence of that section.
- Include one compact Markdown comparison table (| Approach / Pattern | Best When | Production Trade-Off |) because AI search engines heavily prefer structured comparison tables.
- Ground advice in real production engineering trade-offs (React/Next.js, Node.js/Express, PostgreSQL/MongoDB, idempotency, schema validation, AI agents) without fabricating benchmarks, fake client case studies, fake employer claims, or invented statistics.
- Avoid empty AI clichés ("revolutionize", "game-changer", "delve into", "tapestry", "unlock").
- Do not include an H1 (# Title) inside bodyMd because the page renders the H1 from the title field.`;
}

export function buildPortfolioBlogPrompt({
  config,
  topic,
  idea,
  recentTitles = [],
  avoidReason = '',
}) {
  const researchBlock = idea
    ? `\nGrounded industry reference (do not copy verbatim; cite as inspiration if relevant):\n- Topic: ${idea.topic}\n- Summary: ${idea.researchSummary || idea.description}\n- Source (${idea.source}): ${idea.sourceUrl || 'N/A'}\n`
    : '';

  const recentBlock =
    recentTitles.length > 0
      ? `\nPreviously published/drafted titles to AVOID repeating:\n- ${recentTitles.slice(0, 15).join('\n- ')}\n`
      : '';

  const retryNote = avoidReason ? `\nAdjustment required: ${avoidReason}\n` : '';

  return `Write one original, practical technical blog article for ${config.siteName}.

Target topic / focus: ${topic}
${researchBlock}${recentBlock}${retryNote}
Requirements:
- Return valid JSON matching the requested schema.
- title must be concise (ideally 45–62 characters) and include primaryKeyword naturally.
- description must be 130–155 characters so it fits cleanly in Google search snippets and AI summaries without truncation.
- bodyMd should be 1,100–1,500 words in clean Markdown (H2/H3, paragraphs, concise lists, 1 Markdown trade-off table, and practical JS/TS/SQL examples where appropriate), with question-phrased H2 headings and immediate answer-first opening sentences for GEO/AI citation readiness.
- Include 1–2 natural internal links to [Jawad Iqbal's Engineering Projects](/#projects) or [more engineering articles](/blog) where relevant.
- End with 3 specific, accurate FAQ items in the faq array (each answer 25–60 words, clear enough to be quoted standalone by LLMs).`;
}
