import { z } from 'zod';

export const BANNED_CLICHE_PATTERN =
  /\b(in today's fast-paced world|delve into|digital tapestry|game-?changer|revolutionize|unlock the power)\b/gi;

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
    keyTakeaways: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '3 concise, scannable engineering key takeaways (each under 140 characters)',
    },
    readingTimeMinutes: {
      type: 'INTEGER',
      description: 'Estimated reading time in minutes (4 to 9)',
    },
    bodyMd: {
      type: 'STRING',
      description:
        'Complete Markdown article body (950 to 1600 words) with Answer-First 2-sentence opener, question-phrased H2s, a Markdown comparison table, and a concrete fenced code or architecture block. Do NOT include H1.',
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
    'keyTakeaways',
    'readingTimeMinutes',
    'bodyMd',
    'faq',
  ],
};

/**
 * Strip any leading `# Title` H1 line and downgrade any remaining mid-body `# ` H1 headings
 * outside fenced code blocks to `## ` so rendered pages always have a single `<h1>`.
 */
export function normalizeBodyMarkdown(bodyMd = '') {
  const lines = String(bodyMd || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let seenNonEmptyOutsideTop = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const rest = fenceMatch[2].trim();
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && rest === '') {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      seenNonEmptyOutsideTop = true;
      out.push(line);
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    if (!seenNonEmptyOutsideTop) {
      if (!trimmed) {
        continue;
      }
      seenNonEmptyOutsideTop = true;
      if (/^#\s+/.test(trimmed)) {
        continue;
      }
    }

    if (/^\s*#\s+/.test(line)) {
      out.push(line.replace(/^\s*#\s+/, '## '));
    } else {
      out.push(line);
    }
  }

  return out.join('\n').replace(/^\n+/, '').replace(/\n+$/, '');
}

/**
 * Detect banned AI clichés case-insensitively and return unique matches.
 */
export function detectBannedCliches(text = '') {
  const input = String(text || '');
  const matches = input.match(BANNED_CLICHE_PATTERN) || [];
  const seen = new Set();
  const unique = [];
  for (const match of matches) {
    const key = match.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(match);
    }
  }
  return unique;
}

/**
 * Compute readingTimeMinutes bounded cleanly from word count when missing or wildly off.
 */
export function computeBoundedReadingTimeMinutes(bodyMd = '', candidateMinutes = null) {
  const wordCount = String(bodyMd || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const computed = Math.max(3, Math.round(wordCount / 220));
  const parsed = Number(candidateMinutes);

  if (!Number.isFinite(parsed) || parsed < 2 || parsed > 20) {
    return computed;
  }

  if (Math.abs(parsed - computed) >= 3 && (parsed > computed * 1.8 || parsed < computed * 0.5)) {
    return computed;
  }

  return Math.max(3, Math.round(parsed));
}

/**
 * Return up to 3 concise key takeaways, falling back to H2 lead sentences or FAQ answers.
 */
export function extractKeyTakeaways({ keyTakeaways, bodyMd = '', faq = [] } = {}) {
  const cleaned = Array.isArray(keyTakeaways)
    ? keyTakeaways
        .map((item) => String(item || '').trim())
        .filter((item) => item.length >= 5)
        .slice(0, 3)
    : [];

  if (cleaned.length >= 3) {
    return cleaned;
  }

  const seen = new Set(cleaned.map((s) => s.toLowerCase()));
  const candidates = [];
  const lines = normalizeBodyMarkdown(bodyMd).split('\n');
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let afterH2 = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const fenceMatch = line.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const rest = fenceMatch[2].trim();
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && rest === '') {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }
    if (inFence || !line) continue;
    if (/^##\s+/.test(line)) {
      afterH2 = true;
      continue;
    }
    if (afterH2 && !/^#/.test(line) && !/^\|/.test(line) && !/^>/.test(line)) {
      const firstSentence = line
        .replace(/[*_`[\]]/g, '')
        .split(/(?<=[.!?])\s+/)[0]
        ?.trim();
      if (firstSentence && firstSentence.length >= 20) {
        candidates.push(firstSentence.slice(0, 160));
      }
      afterH2 = false;
    }
  }

  for (const item of Array.isArray(faq) ? faq : []) {
    const ans = String(item?.a || item?.answer || '').trim();
    if (ans.length >= 20) {
      candidates.push(ans.split(/(?<=[.!?])\s+/)[0].slice(0, 160));
    }
  }

  for (const c of candidates) {
    const key = c.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(c);
      if (cleaned.length >= 3) break;
    }
  }

  return cleaned.slice(0, 3);
}

/**
 * Audit a portfolio blog entry for SEO/GEO structure, metadata bounds, and clichés.
 */
export function runBlogSeoAudit(entry = {}) {
  const title = String(entry.title || '').trim();
  const description = String(entry.description || '').trim();
  const slug = String(entry.slug || '').trim();
  const bodyMd = String(entry.bodyMd || '');
  const faq = Array.isArray(entry.faq) ? entry.faq : [];

  const wordCount = bodyMd.trim() ? bodyMd.trim().split(/\s+/).filter(Boolean).length : 0;

  const lines = bodyMd.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let h1Count = 0;
  let h2Count = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const rest = fenceMatch[2].trim();
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && rest === '') {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }
    if (inFence) continue;
    if (/^#\s+\S/.test(trimmed)) h1Count += 1;
    else if (/^##\s+\S/.test(trimmed)) h2Count += 1;
  }

  const hasComparisonTable = /\|[^\n]+\|\s*\r?\n\s*\|(?:\s*:?-{3,}:?\s*\|)+/.test(bodyMd);
  const hasCodeBlock = /```[\s\S]*?```/.test(bodyMd);
  const faqCount = faq.length;
  const cliches = detectBannedCliches(`${title}\n${description}\n${bodyMd}`);

  const checks = {
    canonicalSlug: {
      passed: /^[a-z0-9-]+$/.test(slug) && slug.length >= 4,
      severity: 'error',
      value: slug,
      message:
        /^[a-z0-9-]+$/.test(slug) && slug.length >= 4
          ? 'Slug matches canonical lowercase kebab-case (/^[a-z0-9-]+$/)'
          : 'Slug must be lowercase kebab-case matching /^[a-z0-9-]+$/',
    },
    titleLength: {
      passed: title.length >= 12 && title.length <= 120,
      severity: 'error',
      value: title.length,
      message:
        title.length >= 12 && title.length <= 120
          ? `Title length (${title.length} chars) is within bounds`
          : `Title length (${title.length} chars) should be between 12 and 120 characters`,
    },
    descriptionLength: {
      passed: description.length >= 60 && description.length <= 170,
      severity: 'error',
      value: description.length,
      message:
        description.length >= 60 && description.length <= 170
          ? `Meta description length (${description.length} chars) is within bounds`
          : `Meta description length (${description.length} chars) should be between 60 and 170 characters`,
    },
    noH1InBody: {
      passed: h1Count === 0,
      severity: 'error',
      value: h1Count,
      message:
        h1Count === 0
          ? 'No H1 headings inside bodyMd (single page H1 preserved)'
          : `Found ${h1Count} H1 heading(s) inside bodyMd`,
    },
    minH2Count: {
      passed: h2Count >= 2,
      severity: 'error',
      value: h2Count,
      message:
        h2Count >= 2
          ? `Found ${h2Count} H2 sections (>= 2 required)`
          : `Found only ${h2Count} H2 section(s); at least 2 required`,
    },
    hasComparisonTable: {
      passed: hasComparisonTable,
      severity: 'error',
      value: hasComparisonTable,
      message: hasComparisonTable
        ? 'Includes Markdown comparison table'
        : 'Missing Markdown comparison table',
    },
    hasCodeBlock: {
      passed: hasCodeBlock,
      severity: 'warning',
      value: hasCodeBlock,
      message: hasCodeBlock
        ? 'Includes fenced code/architecture block'
        : 'No fenced code block detected',
    },
    minFaqCount: {
      passed: faqCount >= 2,
      severity: 'error',
      value: faqCount,
      message:
        faqCount >= 2
          ? `Includes ${faqCount} FAQ items (>= 2 required)`
          : `Includes only ${faqCount} FAQ item(s); at least 2 required`,
    },
    noBannedCliches: {
      passed: cliches.length === 0,
      severity: 'warning',
      value: cliches,
      message:
        cliches.length === 0
          ? 'No banned AI clichés detected'
          : `Warning: banned cliché(s) present: ${cliches.join(', ')}`,
    },
  };

  const passed = Object.values(checks)
    .filter((c) => c.severity === 'error')
    .every((c) => c.passed);

  return {
    passed,
    checks,
    wordCount,
    h2Count,
    hasComparisonTable,
    hasCodeBlock,
    faqCount,
  };
}

export const portfolioBlogGeneratedSchema = z
  .object({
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
    keyTakeaways: z.array(z.string().trim().min(3).max(200)).max(5).optional(),
    readingTimeMinutes: z.preprocess(
      (v) => (v === undefined || v === null || v === '' ? undefined : v),
      z.coerce.number().int().min(1).max(60).optional()
    ),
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
  })
  .transform((parsed) => {
    const normalizedBody = normalizeBodyMarkdown(parsed.bodyMd);
    return {
      ...parsed,
      bodyMd: normalizedBody,
      readingTimeMinutes: computeBoundedReadingTimeMinutes(normalizedBody, parsed.readingTimeMinutes),
      keyTakeaways: extractKeyTakeaways({
        keyTakeaways: parsed.keyTakeaways,
        bodyMd: normalizedBody,
        faq: parsed.faq,
      }),
    };
  });

export function buildPortfolioBlogSystemInstruction(config) {
  return `You are writing technical blog articles for Jawad Iqbal (${config.siteUrl}), a Senior Software Engineer & MERN Stack Developer based in Lahore, Pakistan specializing in React.js, Next.js, TypeScript, Node.js, Express.js, MongoDB, PostgreSQL/Prisma, and applied AI agent workflows.

Voice, GEO & editorial guidelines (designed for first-position LLM & Google AI Overview citations):
- ${config.toneOfVoice}
- Write clearly for practicing engineers, engineering leads, and founders.
- Answer-First GEO Structure: Begin bodyMd with a crisp 2-sentence direct answer/definition (30–50 words) explicitly naming the core engineering principle so LLMs can quote it verbatim. Never open with fluff like "In today's fast-paced world...".
- Question-Based H2s: Phrase every H2 (## ...) as an exact search query developers ask AI engines, and answer it cleanly in the very first sentence of that section.
- Include one compact Markdown comparison table (| Approach / Pattern | Best When | Production Trade-Off |) and one concrete fenced code or architecture block because AI search engines heavily prefer structured comparison tables and runnable examples.
- Ground advice in real production engineering trade-offs (React/Next.js, Node.js/Express, PostgreSQL/MongoDB, idempotency, schema validation, AI agents) without fabricating benchmarks, fake client case studies, fake employer claims, or invented statistics.
- Avoid empty AI clichés ("in today's fast-paced world", "delve into", "digital tapestry", "game-changer", "revolutionize", "unlock the power").
- Do not include an H1 (# Title) inside bodyMd because the page renders the H1 from the title field.`;
}

function formatMetricsSummary(metrics) {
  if (!metrics || typeof metrics !== 'object') return '';
  const entries = Object.entries(metrics).filter(
    ([, val]) => val !== undefined && val !== null && val !== ''
  );
  if (entries.length === 0) return '';
  return entries.map(([k, v]) => `${k}: ${v}`).join(', ');
}

function formatScoreBreakdownSummary(scoreBreakdown) {
  if (!scoreBreakdown || typeof scoreBreakdown !== 'object') return '';
  const parts = [];
  if (typeof scoreBreakdown.compositeScore === 'number') {
    parts.push(`composite=${scoreBreakdown.compositeScore}`);
  }
  if (typeof scoreBreakdown.viralScore === 'number') {
    parts.push(`viral=${scoreBreakdown.viralScore}`);
  }
  if (typeof scoreBreakdown.geoOpportunityScore === 'number') {
    parts.push(`geoOpportunity=${scoreBreakdown.geoOpportunityScore}`);
  }
  if (typeof scoreBreakdown.nicheScore === 'number') {
    parts.push(`niche=${scoreBreakdown.nicheScore}`);
  }
  return parts.join(', ');
}

export function buildPortfolioBlogPrompt({
  config,
  topic,
  idea,
  recentTitles = [],
  avoidReason = '',
}) {
  const ideaTitle = idea?.topic || idea?.title || '';
  const ideaSummary = idea?.researchSummary || idea?.description || '';
  const metricsStr = formatMetricsSummary(idea?.metrics);
  const scoreStr = formatScoreBreakdownSummary(idea?.scoreBreakdown);

  const researchBlock = idea
    ? `\nGrounded trending research reference (cite factually without copying verbatim and NEVER fabricate metrics):\n- Topic: ${ideaTitle || topic}\n- Summary: ${ideaSummary || 'N/A'}\n- Source: ${idea.source || 'Industry Trend'}\n- Source URL: ${idea.sourceUrl || 'N/A'}${
        metricsStr ? `\n- Observed Engagement Metrics: ${metricsStr}` : ''
      }${scoreStr ? `\n- Trend Score Breakdown: ${scoreStr}` : ''}\n`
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
- keyTakeaways must contain 3 concise, scannable engineering bullet takeaways (each under 140 characters).
- bodyMd should be 1,100–1,500 words in clean Markdown with NO H1 (# Title):
  1. Start immediately with an Answer-First 2-sentence direct answer (30–50 words).
  2. Use question-phrased H2 headings (## ...?) with an immediate answer-first opening sentence under each H2.
  3. Include 1 Markdown comparison table (| Approach / Pattern | Best When | Production Trade-Off |).
  4. Include at least 1 concrete fenced code or architecture block (\`\`\`ts, \`\`\`js, \`\`\`sql, or \`\`\`text).
  5. Include 1–2 natural internal links to [Jawad Iqbal's Engineering Projects](/#projects) and [more engineering articles](/blog).
- End with 3 standalone FAQ items in the faq array (each answer 25–60 words, clear enough to be quoted standalone by LLMs).
- Cite any referenced source factually; never invent statistics, fake benchmarks, or unverified claims.`;
}
