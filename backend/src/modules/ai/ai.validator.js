import { z } from 'zod';

const MAX_LINKEDIN_POST_CHARS = 3000;
const MIN_POST_BODY_CHARS = 80;

const ENGAGEMENT_BAIT_PATTERNS = [
  /\bcomment\s+["']?(yes|interested|guide|link|me)["']?\s+(below|for)/i,
  /\blike\s+if\s+you\s+agree\b/i,
  /\brepost\s+this\s+to\s+help\b/i,
  /\btag\s+\d+\s+(friends|people|devs)\b/i,
];

export const generatedPostSchema = z.object({
  title: z.string().trim().min(5).max(160),
  hook: z.string().trim().min(10).max(320),
  body: z.string().trim().min(MIN_POST_BODY_CHARS).max(MAX_LINKEDIN_POST_CHARS),
  hashtags: z.array(z.string().trim().min(2).max(50)).min(1).max(8),
  contentPillar: z.string().trim().min(2).max(120),
  suggestedPostingTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default('09:00'),
  reasoning: z.string().trim().min(5).max(800),
});

export const generatedIdeasSchema = z.object({
  ideas: z
    .array(
      z.object({
        topic: z.string().trim().min(5).max(180),
        description: z.string().trim().min(15).max(800),
        category: z.string().trim().min(2).max(80),
        relevanceScore: z.number().min(0).max(1),
      })
    )
    .min(1)
    .max(10),
});

export const topicAnalysisSchema = z.object({
  analyses: z.array(
    z.object({
      index: z.number().int().min(0),
      category: z.string().trim().min(2).max(80),
      relevanceScore: z.number().min(0).max(1),
      researchSummary: z.string().trim().min(15).max(600),
    })
  ),
});

export const commentReplySchema = z.object({
  contextSummary: z.string().trim().min(5).max(300),
  replies: z.array(z.string().trim().min(10).max(600)).min(1).max(3),
});

export const generatedCarouselSchema = z.object({
  title: z.string().trim().min(5).max(160),
  hook: z.string().trim().min(10).max(320),
  body: z.string().trim().min(60).max(MAX_LINKEDIN_POST_CHARS),
  hashtags: z.array(z.string().trim().min(2).max(50)).min(1).max(8),
  contentPillar: z.string().trim().min(2).max(120),
  eyebrow: z.string().trim().min(2).max(45).default('ENGINEERING INSIGHTS'),
  carouselTitle: z.string().trim().min(5).max(90),
  highlightPhrase: z.string().trim().max(40).optional().default(''),
  subtitle: z.string().trim().min(5).max(180),
  slides: z
    .array(
      z.object({
        badge: z.string().trim().min(2).max(40),
        headline: z.string().trim().min(4).max(90),
        highlightPhrase: z.string().trim().max(40).optional().default(''),
        body: z.string().trim().min(15).max(360),
        takeaway: z.string().trim().min(5).max(160),
      })
    )
    .min(3)
    .max(8),
  reasoning: z.string().trim().min(5).max(800),
});

export const generatedGraphicCardSchema = z.object({
  title: z.string().trim().min(5).max(160),
  hook: z.string().trim().min(10).max(320),
  body: z.string().trim().min(60).max(MAX_LINKEDIN_POST_CHARS),
  hashtags: z.array(z.string().trim().min(2).max(50)).min(1).max(8),
  contentPillar: z.string().trim().min(2).max(120),
  card: z.object({
    eyebrow: z.string().trim().min(2).max(45),
    headline: z.string().trim().min(5).max(85),
    highlightPhrase: z.string().trim().max(40).optional().default(''),
    subtext: z.string().trim().min(5).max(160),
    bullets: z.array(z.string().trim().min(5).max(110)).min(2).max(3),
    ctaBadge: z.string().trim().min(2).max(35).optional().default('KEY TAKEAWAYS'),
    footerTag: z.string().trim().min(2).max(40),
  }),
  reasoning: z.string().trim().min(5).max(800),
});

export const generatedStorySchema = z.object({
  title: z.string().trim().min(5).max(160),
  storyType: z.enum(['POLL', 'BEHIND_THE_SCENES', 'QUICK_TIP']).default('QUICK_TIP'),
  eyebrow: z.string().trim().min(2).max(45),
  headline: z.string().trim().min(5).max(90),
  highlightPhrase: z.string().trim().max(40).optional().default(''),
  body: z.string().trim().min(15).max(260),
  pollOptions: z.array(z.string().trim().min(2).max(80)).min(2).max(3),
  ctaPill: z.string().trim().min(3).max(45).default('REPLY WITH YOUR TAKE'),
  contentPillar: z.string().trim().min(2).max(120),
  hashtags: z.array(z.string().trim().min(2).max(50)).min(1).max(8),
  reasoning: z.string().trim().min(5).max(800),
});

export const generatedVideoSchema = z.object({
  title: z.string().trim().min(5).max(160),
  hook: z.string().trim().min(10).max(320),
  body: z.string().trim().min(60).max(MAX_LINKEDIN_POST_CHARS),
  hashtags: z.array(z.string().trim().min(2).max(50)).min(1).max(8),
  contentPillar: z.string().trim().min(2).max(120),
  eyebrow: z.string().trim().min(2).max(45),
  videoTitle: z.string().trim().min(5).max(80),
  highlightPhrase: z.string().trim().max(40).optional().default(''),
  subtitle: z.string().trim().min(5).max(160),
  hookVoiceover: z.string().trim().min(8).max(450),
  scenes: z
    .array(
      z.object({
        badge: z.string().trim().min(2).max(32),
        headline: z.string().trim().min(3).max(90),
        highlightPhrase: z.string().trim().max(40).optional().default(''),
        keyPoint: z.string().trim().min(4).max(220),
        visualTheme: z
          .enum([
            'PROBLEM_CHAOS',
            'CODE_TERMINAL',
            'NEURAL_NETWORK',
            'ARCHITECTURE_FLOW',
            'GROWTH_METRICS',
            'AUTOMATION_PIPELINE',
            'SPOTLIGHT_CARD',
          ])
          .optional()
          .default('ARCHITECTURE_FLOW'),
        storyMode: z
          .enum([
            'ANALOGY_LOCK',
            'SYSTEM_SINGLE',
            'SYSTEM_FANOUT',
            'ANALOGY_DISTRIBUTE',
            'PEER_MESH',
            'SPLIT_VS',
            'PROOF_BROWSER',
            'INTERACTIVE_CTA',
          ])
          .optional(),
        requestLabel: z.string().trim().max(32).optional().default(''),
        responseLabel: z.string().trim().max(32).optional().default(''),
        visualAccent: z
          .enum(['CYAN', 'EMERALD', 'VIOLET', 'AMBER'])
          .optional()
          .default('CYAN'),
        visualCodeOrStat: z.string().trim().max(90).optional().default(''),
        voiceover: z.string().trim().min(10).max(600),
      })
    )
    .min(1)
    .max(20),
  outroCta: z.string().trim().min(5).max(90),
  outroVoiceover: z.string().trim().min(6).max(350),
  engagementQuestion: z.string().trim().max(120).optional().default(''),
  vsTopLabel: z.string().trim().max(40).optional().default(''),
  vsTopPros: z.array(z.string().trim().max(30)).max(3).optional().default([]),
  vsTopFailStamp: z.string().trim().max(32).optional().default(''),
  vsBottomLabel: z.string().trim().max(40).optional().default(''),
  vsBottomConStamp: z.string().trim().max(32).optional().default(''),
  proofUrl: z.string().trim().max(80).optional().default(''),
  proofExcerpt: z.string().trim().max(420).optional().default(''),
  proofHighlight: z.string().trim().max(160).optional().default(''),
  reasoning: z.string().trim().min(5).max(800),
});

/**
 * Normalize hashtag format (#PascalCase / no spaces) and deduplicate case-insensitively.
 * @param {string[]} tags
 * @returns {string[]}
 */
export function normalizeHashtags(tags = []) {
  const seen = new Set();
  const normalized = [];

  for (const raw of tags) {
    const cleaned = raw.trim().replace(/\s+/g, '');
    if (!cleaned) continue;
    const withHash = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    const key = withHash.toLowerCase();
    if (!seen.has(key) && withHash.length > 1) {
      seen.add(key);
      normalized.push(withHash);
    }
  }
  return normalized.slice(0, 6);
}

/**
 * Count Unicode emoji graphemes approximately to prevent spammy output.
 * @param {string} text
 * @returns {number}
 */
export function countEmojis(text = '') {
  const matches = text.match(/\p{Extended_Pictographic}/gu);
  return matches ? matches.length : 0;
}

/**
 * Validate AI-generated post structure and editorial quality rules.
 * @param {unknown} rawPayload
 */
export function validateGeneratedPost(rawPayload) {
  const parsed = generatedPostSchema.parse(rawPayload);
  const hashtags = normalizeHashtags(parsed.hashtags);
  if (hashtags.length === 0) {
    throw new Error('Generated post must include at least one valid hashtag');
  }

  const emojiCount = countEmojis(parsed.body);
  if (emojiCount > 6) {
    throw new Error(`Generated post contains excessive emojis (${emojiCount} > 6)`);
  }

  for (const pattern of ENGAGEMENT_BAIT_PATTERNS) {
    if (pattern.test(parsed.body)) {
      throw new Error('Generated post contains banned engagement-bait phrasing');
    }
  }

  return {
    ...parsed,
    hashtags,
  };
}
