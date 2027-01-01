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

export const STORY_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    storyType: {
      type: 'STRING',
      description: 'One of POLL, BEHIND_THE_SCENES, or QUICK_TIP',
    },
    eyebrow: { type: 'STRING', description: 'Short 2-3 word uppercase label' },
    headline: { type: 'STRING', description: 'Bold vertical Story headline (<= 65 chars)' },
    highlightPhrase: {
      type: 'STRING',
      description: '1-3 exact words inside headline to highlight in cyan',
    },
    body: {
      type: 'STRING',
      description: 'Main tip, behind-the-scenes observation, or poll context (<= 190 chars)',
    },
    pollOptions: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'For POLL stories: 2 concise vote options (<= 34 chars each). For tips/BTS: 2 crisp bullet points.',
    },
    ctaPill: {
      type: 'STRING',
      description: 'Bottom Story action prompt (e.g., VOTE IN POLL, REPLY WITH YOUR TAKE, SAVE THIS TIP)',
    },
    contentPillar: { type: 'STRING' },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
    reasoning: { type: 'STRING' },
  },
  required: [
    'title',
    'storyType',
    'eyebrow',
    'headline',
    'highlightPhrase',
    'body',
    'pollOptions',
    'ctaPill',
    'contentPillar',
    'hashtags',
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
          badge: {
            type: 'STRING',
            description: 'Short 1-2 word visual cue tag (e.g., "THE PROBLEM", "UNDER THE HOOD", "LIVE RESULT")',
          },
          headline: {
            type: 'STRING',
            description: 'Short punchy 2-5 word kinetic visual label (max 42 chars) - NOT a slide sentence',
          },
          highlightPhrase: { type: 'STRING' },
          keyPoint: {
            type: 'STRING',
            description: 'Micro visual caption/sub-label (max 58 chars) to anchor the animation',
          },
          visualTheme: {
            type: 'STRING',
            description:
              'Relatable animated motion preset: PROBLEM_CHAOS (errors/chaos/frustration), CODE_TERMINAL (live typing before/after diff), NEURAL_NETWORK (glowing data nodes), ARCHITECTURE_FLOW (connected stack pipeline), GROWTH_METRICS (live comparison bars & racing curve), AUTOMATION_PIPELINE (animated workflow belt), or SPOTLIGHT_CARD (orbiting visual pills)',
          },
          storyMode: {
            type: 'STRING',
            description:
              'Editorial story beat layout: SYSTEM_SINGLE (1 client -> server request/response flow), SYSTEM_FANOUT (10 clients bottlenecking into 1 server -> crash X), ANALOGY_DISTRIBUTE (flying copies into every neighbor node, 1 locks while others stay lit), PEER_MESH (9 colored nodes connected in mesh), SPLIT_VS (top Old Way vs bottom New Way with badges/stamps), PROOF_BROWSER (browser card with yellow highlighter sweep), or INTERACTIVE_CTA (sunburst ending hook)',
          },
          requestLabel: {
            type: 'STRING',
            description: 'Short arrow label on system flow (e.g. "request", "prompt")',
          },
          responseLabel: {
            type: 'STRING',
            description: 'Short return arrow label on system flow (e.g. "response", "jawab")',
          },
          visualAccent: {
            type: 'STRING',
            description: 'Accent color token: CYAN, EMERALD, VIOLET, or AMBER',
          },
          visualCodeOrStat: {
            type: 'STRING',
            description:
              'Concrete visual payload shown inside the animation (e.g. code snippet, "Manual: 4h vs AI: 12s", error log line, or "Webhook -> AI -> Ship", max 65 chars)',
          },
          voiceover: {
            type: 'STRING',
            description: 'Natural conversational spoken beat (12 to 20 words, relatable human storytelling)',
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
    engagementQuestion: {
      type: 'STRING',
      description: 'Short binary debate question to spark comments (e.g., "1 server or peer copies? Comment A or B!")',
    },
    vsTopLabel: { type: 'STRING', description: 'Short uppercase label for Old Way top half (e.g., "CENTRALISED")' },
    vsTopPros: { type: 'ARRAY', items: { type: 'STRING' }, description: '2 ultra-short ✓ pros (e.g., ["FAST", "EASY"])' },
    vsTopFailStamp: { type: 'STRING', description: 'Short red failure stamp (e.g., "ALL DOWN")' },
    vsBottomLabel: { type: 'STRING', description: 'Short uppercase label for New Way bottom half (e.g., "DECENTRALISED")' },
    vsBottomConStamp: { type: 'STRING', description: 'Short dark trade-off stamp (e.g., "HARD TO BUILD")' },
    proofUrl: { type: 'STRING', description: 'Realistic reference domain/date header for browser proof card (e.g., "architecture.dev • 2026")' },
    proofExcerpt: { type: 'STRING', description: 'Concise 2-3 sentence technical insight shown inside browser proof card' },
    proofHighlight: { type: 'STRING', description: 'Exact 4-8 word takeaway sentence inside proofExcerpt highlighted in bright yellow' },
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
