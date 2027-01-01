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

export const KAAGAZ_IDEAS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    ideas: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          hookQuestion: { type: 'STRING', description: 'Short crisis hook ending in ...KAROGE? / WHAT WOULD YOU DO?' },
          breakdown: { type: 'STRING', description: '1-line Wrong choice vs Right choice + Twist' },
          set: { type: 'STRING', description: 'One of lift, ghar, rasoi, gali, highway, atm, platform, chhat' },
          recommended: { type: 'BOOLEAN' },
        },
        required: ['title', 'hookQuestion', 'breakdown', 'set'],
      },
    },
  },
  required: ['ideas'],
};

export const KAAGAZ_STORY_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Concise 2-4 word internal & video title' },
    hook: { type: 'STRING', description: 'Compelling social hook line' },
    body: { type: 'STRING', description: 'Social caption with safety takeaway & ending question' },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
    contentPillar: { type: 'STRING' },
    set: {
      type: 'STRING',
      description: '3D environment set: lift, ghar, rasoi, gali, highway, atm, platform, or chhat',
    },
    music: {
      type: 'STRING',
      description: 'tension, chase, dread, mystery, or sad',
    },
    hookTop: { type: 'STRING', description: 'Uppercase top hook text on Frame 0 (max 24 chars)' },
    hookQuestion: { type: 'STRING', description: 'Uppercase yellow choice question (max 20 chars)' },
    askText: { type: 'STRING', description: 'Binary dilemma card text (2 short lines separated by newline)' },
    ruleText: { type: 'STRING', description: 'Real verified 1-line safety rule (max 56 chars)' },
    meterLabel: { type: 'STRING', description: 'Short live HUD meter label (e.g., GAS LEVEL, BATTERY)' },
    shareText: { type: 'STRING', description: 'Relatable share prompt card' },
    pauseAfterLine: { type: 'INTEGER', description: '1-based line number for 1.7s silent dramatic tension pause' },
    characters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING', description: 'Short 1-word character name (e.g. Zain, Hina, Ammi)' },
          role: {
            type: 'STRING',
            description: 'papa, mummy, didi, chhota, chhoti, dadi, dada, ladka, ladki, bahu, aunty, uncle, guard, police, delivery, dukaandar, or doctor',
          },
          wear: { type: 'STRING' },
          color: { type: 'STRING', description: 'Hex outfit color e.g. #1f9e8a' },
        },
        required: ['name', 'role'],
      },
    },
    lines: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          speaker: { type: 'STRING' },
          caption: { type: 'STRING', description: 'Punchy 3-12 word line in Roman Urdu / English / Hindi' },
          tts: { type: 'STRING', description: 'Optional native pronunciation text for TTS (or same as caption)' },
          act: { type: 'STRING', description: 'stand, talk, explain, point, scold, fear, shock, headhold, cry, call, phonelook, stop1, press, pull, reach' },
          mood: { type: 'STRING', description: 'normal, happy, fear, shock, angry, sad, worry, smirk, think' },
          camSize: { type: 'STRING', description: 'cu, mcu, or ms' },
          sfx: { type: 'STRING', description: 'Optional sound effect: sting, whoosh, boom, heartbeat, gasp, knock, alarm, buzz, ding, door_slam, phone_vibrate, or empty' },
        },
        required: ['speaker', 'caption', 'act', 'mood'],
      },
    },
    thumbnailSpec: {
      type: 'OBJECT',
      properties: {
        stylePreset: { type: 'STRING', description: 'SUNBURST_ALERT, YELLOW_GRID_SHOCK, PLUM_DEBATE_HOOK, or VS_STAMP_SPLIT' },
        topLine: { type: 'STRING' },
        accentLine: { type: 'STRING' },
        bottomBanner: { type: 'STRING' },
        leftStamp: { type: 'STRING' },
        rightStamp: { type: 'STRING' },
      },
      required: ['stylePreset', 'topLine', 'accentLine', 'bottomBanner', 'leftStamp', 'rightStamp'],
    },
    reasoning: { type: 'STRING' },
  },
  required: [
    'title',
    'hook',
    'body',
    'hashtags',
    'contentPillar',
    'set',
    'music',
    'hookTop',
    'hookQuestion',
    'askText',
    'ruleText',
    'meterLabel',
    'shareText',
    'characters',
    'lines',
    'thumbnailSpec',
    'reasoning',
  ],
};
