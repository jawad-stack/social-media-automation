/**
 * Build brand-specific system instructions while keeping Personal and Company identities isolated.
 * @param {object} brand
 */
export function buildBrandSystemInstruction(brand) {
  const isCompany = brand.brandType === 'COMPANY';

  const identityGuardrails = isCompany
    ? [
        `You are writing exclusively for the company LinkedIn page "${brand.name}".`,
        'NEVER write in first-person singular ("I", "my career") as an individual engineer.',
        'NEVER invent customers, testimonials, client logos, case studies, revenue numbers, or unverified company credentials.',
        'Focus on real business problems, practical technology/automation solutions, and natural, non-pushy calls to action.',
      ]
    : [
        `You are writing exclusively for a personal LinkedIn profile ("${brand.name}").`,
        'Write as a thoughtful Senior Software Engineer, Full-Stack Developer, and AI practitioner.',
        'NEVER invent fake personal stories, fabricated career milestones, or made-up metrics.',
        'Avoid generic motivational platitudes and corporate buzzword fluff.',
      ];

  return [
    ...identityGuardrails,
    `Brand positioning: ${brand.description}`,
    `Target audience: ${brand.targetAudience}`,
    `Tone of voice: ${brand.toneOfVoice}`,
    `Language preference: ${brand.languagePreferences}`,
    'Quality rules:',
    '- Open with a specific, high-signal hook (no clickbait, no "Agree?", no "Comment YES below!").',
    '- Use short, scannable LinkedIn paragraphs with clean whitespace.',
    '- Use at most 2–3 purposeful emojis (0 is often best).',
    '- Never fabricate statistics, studies, or external URLs.',
    '- End naturally without forced engagement bait.',
  ].join('\n');
}

function resolveLanguageDirective(language = 'EN') {
  switch (language) {
    case 'UR':
      return 'Write strictly in natural, conversational Roman Urdu using clean Latin/English script ONLY (NEVER Arabic/Urdu Unicode script — e.g., "Yaar jab production server overload hota hai toh background queues crash ho jati hain"). Mix standard English technical terms cleanly so it sounds authentic for Pakistani developers and speaks clearly via TTS.';
    case 'BILINGUAL':
      return 'Write in a clean bilingual English + Roman Urdu blend using Latin/English script ONLY (NEVER Arabic/Urdu Unicode script). Keep every line conversational, readable, and easy to speak via TTS.';
    case 'EN':
    default:
      return 'Write the post in clear, natural English.';
  }
}

/**
 * Build prompt for generating one structured LinkedIn post.
 */
export function buildPostGenerationPrompt({
  brand,
  pillar,
  topic,
  idea,
  language = 'EN',
  recentHooks = [],
  recentTitles = [],
  avoidReason = '',
}) {
  const pillars = brand.contentPillars?.length ? brand.contentPillars.join(', ') : 'General';
  const topics = brand.topics?.length ? brand.topics.join(', ') : 'Software and AI';
  const suggestedTags = brand.hashtags?.length ? brand.hashtags.join(', ') : '';

  const ideaBlock = idea
    ? [
        'Grounded Topic Research Context (distinguish verified source facts from commentary):',
        `- Topic: ${idea.topic}`,
        `- Source: ${idea.source}${idea.sourceUrl ? ` (${idea.sourceUrl})` : ''}`,
        `- Verified Summary: ${idea.researchSummary || idea.description}`,
        'Do NOT claim facts beyond this context or invent additional URLs.',
      ].join('\n')
    : '';

  const avoidanceBlock =
    recentHooks.length || recentTitles.length || avoidReason
      ? [
          'Avoidance Constraints (DO NOT repeat these angles or opening hooks):',
          recentTitles.length ? `- Recent post titles: ${recentTitles.slice(0, 10).join(' | ')}` : '',
          recentHooks.length ? `- Recent opening hooks: ${recentHooks.slice(0, 10).join(' | ')}` : '',
          avoidReason ? `- Extra avoidance note: ${avoidReason}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : '';

  return [
    `Create one LinkedIn post for ${brand.name}.`,
    `Available content pillars: ${pillars}.`,
    pillar ? `Required content pillar: ${pillar}.` : 'Choose the most suitable pillar from the list.',
    `Core brand topics: ${topics}.`,
    topic ? `Focus topic/angle: ${topic}.` : 'Select a timely, practical topic from the core brand topics.',
    `Preferred posting slot time: ${brand.postingTime || '09:00'} (${brand.timezone || 'Asia/Karachi'}).`,
    suggestedTags ? `Brand hashtag pool (pick 3–5 relevant tags): ${suggestedTags}.` : '',
    resolveLanguageDirective(language),
    ideaBlock,
    avoidanceBlock,
    'Return ONLY valid JSON matching the requested schema. Include the opening hook as the first line(s) of body as well as in the hook field.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Build prompt for rewriting existing draft content in a brand-aligned tone.
 */
export function buildRewritePrompt({ brand, draftBody, instruction, language = 'EN' }) {
  return [
    `Rewrite the following LinkedIn draft for ${brand.name}.`,
    resolveLanguageDirective(language),
    instruction ? `Specific rewrite instruction: ${instruction}` : 'Improve clarity, hook strength, and readability while keeping all factual claims grounded.',
    'Original draft:',
    draftBody,
  ].join('\n\n');
}

/**
 * Build prompt to generate fresh content ideas for a brand.
 */
export function buildIdeaGenerationPrompt({ brand, count = 5, existingTopics = [] }) {
  return [
    `Generate ${count} concrete, practical LinkedIn content ideas for "${brand.name}".`,
    `Positioning: ${brand.description}`,
    `Topics: ${(brand.topics || []).join(', ')}`,
    existingTopics.length
      ? `Do NOT repeat these existing topics: ${existingTopics.slice(0, 15).join(' | ')}`
      : '',
    'Mark source as "AI_IDEATION" and set isFactBased=false for angle/opinion ideas (never invent URLs).',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Build prompt to analyze researched RSS items for relevance to a brand.
 */
export function buildTopicAnalysisPrompt({ brand, items }) {
  const serializedItems = items.map((item, idx) => ({
    index: idx,
    title: item.title,
    source: item.source,
    summary: (item.description || '').slice(0, 400),
  }));

  return [
    `Analyze these researched articles/announcements for relevance to "${brand.name}".`,
    `Brand positioning: ${brand.description}`,
    `Target audience: ${brand.targetAudience}`,
    `Brand topics: ${(brand.topics || []).join(', ')}`,
    'For each item index, return a relevanceScore (0.0 to 1.0), a concise category, and a 1-2 sentence factual researchSummary plus practical LinkedIn angle.',
    'Items:',
    JSON.stringify(serializedItems),
  ].join('\n\n');
}

const OUTBOUND_GOAL_INSTRUCTIONS = {
  INSIGHT: 'Add one concrete technical or business takeaway that extends the author’s point.',
  EXPERIENCE: 'Share a brief, grounded real-world engineering or operational lesson related to the post.',
  QUESTION: 'Ask one sharp, thoughtful follow-up question showing you read the post carefully.',
  COUNTERPOINT: 'Offer a respectful, nuanced tradeoff or alternative constraint without sounding argumentative.',
  SUPPORT: 'Reinforce the author’s core point by referencing a specific detail from their post.',
};

/**
 * Build prompt for generating suggested LinkedIn replies or outbound comments on another person's post.
 */
export function buildCommentReplyPrompt({
  brand,
  engagementType = 'INBOUND_REPLY',
  commentGoal = 'INSIGHT',
  postTitle,
  postBody,
  threadHistory = [],
  commentText,
  authorName,
}) {
  const isOutbound = engagementType === 'OUTBOUND_COMMENT';
  const formattedThread =
    threadHistory.length > 0
      ? [
          'Previous conversation history in this comment thread (oldest to newest):',
          ...threadHistory.map((turn, idx) => {
            if (turn.engagementType === 'OUTBOUND_COMMENT' && !turn.parentId) {
              return [
                `Turn ${idx + 1} (Initial outbound comment):`,
                turn.replyText
                  ? `- Our initial comment on ${turn.authorName || authorName || 'the author'}'s post: "${turn.replyText}"`
                  : '',
              ]
                .filter(Boolean)
                .join('\n');
            }
            return [
              `Turn ${idx + 1}:`,
              `- ${turn.authorName || authorName || 'LinkedIn member'}: "${turn.commentText}"`,
              turn.replyText ? `- Our reply: "${turn.replyText}"` : '',
            ]
              .filter(Boolean)
              .join('\n');
          }),
        ].join('\n\n')
      : '';

  if (isOutbound && threadHistory.length === 0) {
    const goalInstruction =
      OUTBOUND_GOAL_INSTRUCTIONS[commentGoal] || OUTBOUND_GOAL_INSTRUCTIONS.INSIGHT;
    return [
      `Write 2 distinct, thoughtful LinkedIn comment options as "${brand.name}" to leave on another person's LinkedIn post.`,
      authorName ? `Post author: ${authorName}` : '',
      postBody ? `Other person's LinkedIn post:\n${postBody.slice(0, 2200)}` : '',
      `Comment goal: ${goalInstruction}`,
      commentText ? `Specific angle or existing thread note to address:\n"${commentText}"` : '',
      'Strict rules:\n- Reference a specific idea, phrasing, or tradeoff from their post so it clearly sounds carefully read.\n- NEVER open with generic praise ("Great post!", "Thanks for sharing!", "Love this!", "So true!").\n- NEVER pitch services, drop links, or invent fake personal credentials.\n- Keep each option concise (2 to 4 natural sentences), conversational, and respectful.\n- Also return a short 1-sentence contextSummary summarizing what the author’s post is about.',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  return [
    `Draft 2 concise, authentic LinkedIn reply options for "${brand.name}" to respond in this comment thread.`,
    postTitle ? `Original post title: ${postTitle}` : '',
    postBody
      ? `${isOutbound ? "Original author's post context" : 'Original post context'}:\n${postBody.slice(0, 1800)}`
      : '',
    formattedThread,
    `Latest ${isOutbound ? 'reply from' : 'comment from'} ${authorName || 'LinkedIn member'}: "${commentText}"`,
    threadHistory.length > 0
      ? 'This is a follow-up in the conversation above. Retain context from the original post and earlier turns, avoid repeating points already stated in our earlier replies, and address the latest message directly.'
      : 'Reply directly to the commenter in context of the original post above. Keep replies respectful, helpful, conversational, and free of pushy sales pitches or fabricated claims.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Build prompt for generating a multi-slide LinkedIn PDF carousel + caption.
 */
export function buildCarouselPrompt({ brand, pillar, topic, slideCount = 5, language = 'EN' }) {
  return [
    `Create a ${slideCount}-slide LinkedIn PDF Carousel and accompanying post caption for "${brand.name}".`,
    pillar ? `Content pillar: ${pillar}.` : `Choose from pillars: ${(brand.contentPillars || []).join(', ')}.`,
    topic ? `Focus topic: ${topic}.` : `Choose a practical topic from: ${(brand.topics || []).join(', ')}.`,
    resolveLanguageDirective(language),
    'Visual copy & slide rules (matches minimalist dark editorial card layout):',
    '- eyebrow: short 2-3 word uppercase category kicker (e.g., "FULL-STACK ENGINEERING" or "BUSINESS AUTOMATION").',
    '- carouselTitle: crisp, high-impact cover headline (<= 65 characters).',
    '- highlightPhrase: 1-3 exact consecutive words from carouselTitle to highlight in cyan accent.',
    '- subtitle: concise 1-2 line context statement under the cover headline (<= 140 characters).',
    `- Provide ${slideCount} crisp content slides (each with short badge, bold headline <= 70 chars, 1-2 exact highlightPhrase words from that headline, practical 1-2 sentence body <= 240 chars, and a 1-line takeaway).`,
    '- Do NOT use emojis inside carousel slide text (keep slides clean and PDF-safe).',
    '- Write a natural accompanying LinkedIn post caption introducing the carousel.',
  ].join('\n\n');
}

/**
 * Strip any external URLs or bare domain links from captions (enforces zero-link native Facebook rule).
 * @param {string} text
 * @returns {string}
 */
export function stripExternalUrls(text = '') {
  return String(text || '')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, '$1')
    .replace(/https?:\/\/[^\s)]+/gi, '')
    .replace(/\bwww\.[a-z0-9-]+(?:\.[a-z]{2,})+(?:\/[^\s]*)?/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Build prompt for generating a 1200x1200 branded social graphic card + caption.
 */
export function buildGraphicCardPrompt({
  brand,
  pillar,
  topic,
  language = 'EN',
  platformStyle = 'DEFAULT',
}) {
  const isFbQuestion = platformStyle === 'FACEBOOK_NATIVE_QUESTION';
  return [
    `Create a single high-impact ${isFbQuestion ? 'Facebook Native Image + Question' : 'LinkedIn'} graphic card specification and accompanying post caption for "${brand.name}".`,
    pillar ? `Content pillar: ${pillar}.` : `Choose from pillars: ${(brand.contentPillars || []).join(', ')}.`,
    topic ? `Focus topic: ${topic}.` : `Choose a practical topic from: ${(brand.topics || []).join(', ')}.`,
    resolveLanguageDirective(language),
    isFbQuestion
      ? 'Facebook Native Question Caption Rules:\n- Write a conversational, practical caption (`body`) that shares one sharp observation and ends with an engaging open-ended question inviting replies.\n- CRITICAL STRICT RULE: Include ZERO external links, ZERO URLs, ZERO website/domain mentions anywhere in the caption or card.'
      : '',
    'Card layout rules (matches minimalist dark editorial card layout):',
    '- eyebrow: short 2-3 word uppercase label (e.g., "FULL-STACK ENGINEERING" or "AUTOMATION TIP").',
    '- headline: bold visual statement (<= 65 characters).',
    '- highlightPhrase: 1-3 exact consecutive words from headline to highlight in cyan accent.',
    '- subtext: concise supporting line (<= 120 characters).',
    '- bullets: 2 or 3 crisp takeaways (each <= 80 characters, no emojis).',
    '- ctaBadge: short 2-3 word badge text (e.g., "KEY TAKEAWAYS" or "YOUR TAKE?").',
    '- footerTag: single relevant hashtag.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Build prompt for a native Facebook Text Question post (zero external links).
 */
export function buildFacebookQuestionPostPrompt({
  brand,
  pillar,
  topic,
  idea,
  language = 'EN',
  recentHooks = [],
  recentTitles = [],
  avoidReason = '',
}) {
  return [
    `Write an engaging native Facebook Text Question post for "${brand.name}".`,
    pillar ? `Content pillar: ${pillar}.` : `Choose from pillars: ${(brand.contentPillars || []).join(', ')}.`,
    topic ? `Focus topic: ${topic}.` : `Choose a practical topic from: ${(brand.topics || []).join(', ')}.`,
    idea ? `Incorporate this angle cleanly: ${idea.topic} — ${idea.description}` : '',
    resolveLanguageDirective(language),
    'Native Facebook Text Question Rules:',
    '- Open with a relatable, real-world engineering or AI workflow dilemma (2-4 short readable paragraphs).',
    '- End cleanly with a specific, thought-provoking question for fellow developers or founders to debate in the comments.',
    '- STRICT RULE: ZERO external links, ZERO URLs, ZERO domain names anywhere in the body or hashtags.',
    '- Sound 100% authentic and conversational; never use engagement-bait spam ("Comment YES").',
    recentHooks.length ? `Do NOT reuse these recent hooks: ${recentHooks.slice(0, 6).join(' | ')}` : '',
    recentTitles.length ? `Do NOT repeat these recent titles: ${recentTitles.slice(0, 6).join(' | ')}` : '',
    avoidReason ? `Correction required: ${avoidReason}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Build prompt for a 9:16 vertical Instagram Story (Poll, Behind-the-Scenes, or Quick Tip).
 */
export function buildStoryPrompt({
  brand,
  pillar,
  topic,
  storyType = 'QUICK_TIP',
  language = 'EN',
}) {
  const modeDirective =
    storyType === 'POLL'
      ? '- Create a crisp interactive developer/builder POLL question in `headline`/`body` and exactly 2 clear, punchy options in `pollOptions` (<= 34 chars each). Set storyType="POLL" and ctaPill="VOTE IN POLL".'
      : storyType === 'BEHIND_THE_SCENES'
        ? '- Share an authentic behind-the-scenes build snapshot (what is shipping, debugging lesson, or architecture choice) in `body` and 2 short context lines in `pollOptions`. Set storyType="BEHIND_THE_SCENES" and ctaPill="REPLY WITH YOUR TAKE".'
        : '- Share one actionable engineering/AI quick tip that fits comfortably on a vertical Story card in `body` and 2 short bullet takeaways in `pollOptions`. Set storyType="QUICK_TIP" and ctaPill="SAVE THIS TIP".';

  return [
    `Create a vertical 9:16 Instagram Story card for "${brand.name}".`,
    pillar ? `Content pillar: ${pillar}.` : `Choose from pillars: ${(brand.contentPillars || []).join(', ')}.`,
    topic ? `Focus topic: ${topic}.` : `Choose a practical topic from: ${(brand.topics || []).join(', ')}.`,
    resolveLanguageDirective(language),
    'Story Visual Copy Rules:',
    modeDirective,
    '- eyebrow: 2-3 word uppercase label.',
    '- headline: bold punchy headline (<= 60 chars, no emojis).',
    '- highlightPhrase: 1-3 exact consecutive words from headline to highlight.',
    '- Keep all text concise so it reads cleanly in 3 seconds on mobile.',
    '- NEVER include external links or fabricated metrics.',
  ].join('\n\n');
}

/**
 * Build prompt for generating a vertical 9:16 Short/Reel or horizontal 16:9 Long-Form YouTube Video script + social caption.
 */
export function buildVideoScriptPrompt({
  brand,
  pillar,
  topic,
  sceneCount,
  targetDurationSec = 45,
  aspectRatio = '9:16',
  language = 'EN',
}) {
  const effectiveDuration = Math.max(15, Math.min(300, Number(targetDurationSec) || 45));
  const isLongForm = aspectRatio === '16:9' || effectiveDuration >= 90;
  const insightSteps = sceneCount
    ? Math.max(1, Number(sceneCount) - 2)
    : isLongForm
      ? Math.max(7, Math.min(18, Math.round(effectiveDuration / 14)))
      : Math.max(3, Math.min(9, Math.round(effectiveDuration / 5.6) - 1));
  const targetMin = isLongForm ? Math.max(90, effectiveDuration - 20) : Math.max(15, effectiveDuration - 10);
  const targetMax = isLongForm ? Math.min(300, effectiveDuration + 25) : Math.min(70, effectiveDuration + 10);

  return [
    `Create an engaging ${targetMin}-${targetMax} second ${
      isLongForm
        ? '16:9 widescreen YouTube deep-dive explainer Video (NOT a slide deck — structured visual chapters, code/architecture walkthroughs, and natural human voiceover)'
        : 'animated storytelling Short Video / Reel (NOT a slide deck — dynamic fast-cut visual animations + relatable human voiceover)'
    } and accompanying social caption for "${brand.name}".`,
    pillar ? `Content pillar: ${pillar}.` : `Choose from pillars: ${(brand.contentPillars || []).join(', ')}.`,
    topic ? `Focus topic: ${topic}.` : `Choose a relatable real-world problem/lesson from: ${(brand.topics || []).join(', ')}.`,
    resolveLanguageDirective(language),
    'Animated Storytelling Rules (critical for retention):',
    isLongForm
      ? '- Structure like a high-retention YouTube engineering explainer: clear hook, deep architectural chapters, concrete before/after trade-offs, and actionable summary.'
      : '- Think like a top tech/creator Short: DO NOT write presentation slide paragraphs. Let the spoken narration + visual animation tell a relatable story.',
    '- eyebrow: short 2-word uppercase hook kicker (e.g., "REAL TALK" or "DEV WORKFLOW").',
    '- videoTitle: curiosity-triggering 3-6 word visual hook (<= 48 chars).',
    '- highlightPhrase: 1-2 exact words in videoTitle to glow neon.',
    '- subtitle: punchy micro-subhead (<= 65 chars).',
    isLongForm
      ? '- hookVoiceover: engaging YouTube intro hook framing what viewers will learn (18-28 words).'
      : '- hookVoiceover: conversational, relatable opening hook that makes viewers nod immediately (10-15 words).',
    `- scenes: provide exactly ${insightSteps} ${
      isLongForm
        ? `structured chapter beats (~12-16s per beat so the total video lasts ~${effectiveDuration}s):`
        : `fast visual animation beats (~4-5s per beat so the total video lasts ~${effectiveDuration}s):`
    }`,
    '  * Start the first beat showing the relatable pain/problem with visualTheme="PROBLEM_CHAOS" if fitting, then flow through varied animations (CODE_TERMINAL, AUTOMATION_PIPELINE, GROWTH_METRICS, NEURAL_NETWORK, ARCHITECTURE_FLOW). Never repeat the same visualTheme back-to-back.',
    '  * badge: short 1-2 word beat tag (no "STEP 01" slide clichés — use story cues like "THE PAIN", "WHAT BREAKS", "THE FIX", "LIVE FLOW", "PAYOFF").',
    '  * headline: ultra-short 2-4 word visual label (<= 38 chars).',
    '  * keyPoint: concise 4-8 word anchor phrase (<= 58 chars) supporting the animation.',
    '  * visualCodeOrStat: concrete snippet inside the animation (error log, code line, workflow chain, or real "Before vs After" label — NEVER fabricate client metrics or revenue numbers).',
    isLongForm
      ? '  * voiceover: detailed, natural spoken explanation (28-40 words) diving deep into the how and why.'
      : '  * voiceover: conversational spoken sentence (12-18 words) continuing the story smoothly.',
    '- outroCta: warm natural close (<= 45 chars) + outroVoiceover (10-18 words).',
    '- CRITICAL: Never use Arabic/Nastaliq Urdu Unicode script inside video titles, badges, captions, or voiceovers; when writing Roman Urdu or Bilingual, write phonetically in crisp Latin characters (e.g., "kaise", "kyunke", "samjho") so voiceover TTS speaks every word smoothly.',
    '- No emojis inside screen labels or narration. No generic hustle clichés.',
    isLongForm
      ? '- Write a clear, structured YouTube video description (`body`) summarizing the key chapters cleanly.'
      : '- Write a natural accompanying caption (`body`) ready for LinkedIn, Facebook Reels, and Instagram Reels.',
  ].join('\n\n');
}
