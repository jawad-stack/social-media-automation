export const POST_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Concise internal title for the post' },
    hook: { type: 'STRING', description: 'Compelling opening sentence(s) of the post' },
    body: { type: 'STRING', description: 'Complete formatted LinkedIn post text' },
    hashtags: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '3 to 5 relevant LinkedIn hashtags starting with #',
    },
    contentPillar: { type: 'STRING', description: 'Content pillar covered by this post' },
    suggestedPostingTime: {
      type: 'STRING',
      description: 'Suggested posting time in HH:MM 24-hour format',
    },
    reasoning: {
      type: 'STRING',
      description: 'Short internal content rationale (never shown publicly)',
    },
  },
  required: [
    'title',
    'hook',
    'body',
    'hashtags',
    'contentPillar',
    'suggestedPostingTime',
    'reasoning',
  ],
};

export const IDEAS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    ideas: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          topic: { type: 'STRING' },
          description: { type: 'STRING' },
          category: { type: 'STRING' },
          relevanceScore: { type: 'NUMBER' },
        },
        required: ['topic', 'description', 'category', 'relevanceScore'],
      },
    },
  },
  required: ['ideas'],
};

export const TOPIC_ANALYSIS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    analyses: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          index: { type: 'INTEGER' },
          category: { type: 'STRING' },
          relevanceScore: { type: 'NUMBER' },
          researchSummary: { type: 'STRING' },
        },
        required: ['index', 'category', 'relevanceScore', 'researchSummary'],
      },
    },
  },
  required: ['analyses'],
};

export const COMMENT_REPLY_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    contextSummary: { type: 'STRING' },
    replies: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
  },
  required: ['contextSummary', 'replies'],
};

export const CAROUSEL_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    hook: { type: 'STRING' },
    body: { type: 'STRING', description: 'Accompanying LinkedIn caption for the carousel post' },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
    contentPillar: { type: 'STRING' },
    eyebrow: { type: 'STRING', description: 'Short 2-3 word uppercase category kicker (e.g., FULL-STACK ENGINEERING)' },
    carouselTitle: { type: 'STRING', description: 'Cover slide bold title (max 65 chars)' },
    highlightPhrase: { type: 'STRING', description: '1-3 exact words inside carouselTitle to highlight in cyan' },
    subtitle: { type: 'STRING', description: 'Cover slide 1-2 line summary' },
    slides: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          badge: { type: 'STRING' },
          headline: { type: 'STRING' },
          highlightPhrase: { type: 'STRING', description: '1-2 exact words inside headline to highlight in cyan' },
          body: { type: 'STRING' },
          takeaway: { type: 'STRING' },
        },
        required: ['badge', 'headline', 'highlightPhrase', 'body', 'takeaway'],
      },
    },
    reasoning: { type: 'STRING' },
  },
  required: [
    'title',
    'hook',
    'body',
    'hashtags',
    'contentPillar',
    'eyebrow',
    'carouselTitle',
    'highlightPhrase',
    'subtitle',
    'slides',
    'reasoning',
  ],
};

export const GRAPHIC_CARD_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    hook: { type: 'STRING' },
    body: { type: 'STRING', description: 'Accompanying LinkedIn caption for the graphic post' },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
    contentPillar: { type: 'STRING' },
    card: {
      type: 'OBJECT',
      properties: {
        eyebrow: { type: 'STRING' },
        headline: { type: 'STRING' },
        highlightPhrase: { type: 'STRING', description: '1-3 exact words inside headline to highlight in cyan' },
        subtext: { type: 'STRING' },
        bullets: { type: 'ARRAY', items: { type: 'STRING' } },
        ctaBadge: { type: 'STRING', description: 'Short 2-4 word pill badge label' },
        footerTag: { type: 'STRING' },
      },
      required: ['eyebrow', 'headline', 'highlightPhrase', 'subtext', 'bullets', 'ctaBadge', 'footerTag'],
    },
    reasoning: { type: 'STRING' },
  },
  required: [
    'title',
    'hook',
    'body',
    'hashtags',
    'contentPillar',
    'card',
    'reasoning',
  ],
};

export const VIDEO_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    hook: { type: 'STRING' },
    body: {
      type: 'STRING',
      description: 'Accompanying caption for LinkedIn, Facebook, and Instagram Reels',
    },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
    contentPillar: { type: 'STRING' },
    eyebrow: { type: 'STRING', description: 'Short 2-3 word uppercase category kicker' },
    videoTitle: { type: 'STRING', description: 'Opening Reel title on screen (max 58 chars)' },
    highlightPhrase: {
      type: 'STRING',
      description: '1-3 exact consecutive words inside videoTitle to highlight in cyan',
    },
    subtitle: { type: 'STRING', description: 'Short 1-2 line context on opening screen' },
    hookVoiceover: {
      type: 'STRING',
      description: 'Natural 1-sentence spoken hook (10 to 18 words) for Scene 1 audio',
    },
    scenes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          badge: { type: 'STRING' },
          headline: { type: 'STRING' },
          highlightPhrase: { type: 'STRING' },
          keyPoint: { type: 'STRING' },
          visualTheme: {
            type: 'STRING',
            description:
              'Scene stage illustration preset: CODE_TERMINAL, NEURAL_NETWORK, ARCHITECTURE_FLOW, GROWTH_METRICS, AUTOMATION_PIPELINE, or SPOTLIGHT_CARD',
          },
          visualAccent: {
            type: 'STRING',
            description: 'Accent color token: CYAN, EMERALD, VIOLET, or AMBER',
          },
          visualCodeOrStat: {
            type: 'STRING',
            description:
              'Short crisp visual stage focal snippet (max 65 chars), e.g., "lockJob() -> publish() -> log" or "+3x faster CI"',
          },
          voiceover: {
            type: 'STRING',
            description: 'Natural 1-2 sentence spoken narration (15 to 26 words)',
          },
        },
        required: [
          'badge',
          'headline',
          'highlightPhrase',
          'keyPoint',
          'visualTheme',
          'visualAccent',
          'visualCodeOrStat',
          'voiceover',
        ],
      },
    },
    outroCta: { type: 'STRING', description: 'Closing call-to-action headline on final frame' },
    outroVoiceover: {
      type: 'STRING',
      description: 'Natural closing 1-sentence signoff (8 to 15 words)',
    },
    reasoning: { type: 'STRING' },
  },
  required: [
    'title',
    'hook',
    'body',
    'hashtags',
    'contentPillar',
    'eyebrow',
    'videoTitle',
    'highlightPhrase',
    'subtitle',
    'hookVoiceover',
    'scenes',
    'outroCta',
    'outroVoiceover',
    'reasoning',
  ],
};
