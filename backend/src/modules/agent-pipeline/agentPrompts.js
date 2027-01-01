/**
 * Dedicated Agent Prompts for Manager + Specialist Agents across VIDEO, CAROUSEL, GRAPHIC, and TEXT.
 */
import { resolveLanguageDirective } from '../ai/ai.prompts.js';
import { VISUAL_THEMES } from './themes.js';

export function buildNoveltyScoutPrompt({ brand, format, topic, pillar, language = 'EN', antiRepeat, instruction }) {
  return [
    `You are Agent 1 (Novelty & Angle Scout) for "${brand.name}" (${brand.targetAudience || 'software builders & founders'}).`,
    `Format target: ${format}. Output Language setting: ${language}.`,
    resolveLanguageDirective(language),
    pillar ? `Content pillar: ${pillar}.` : `Available pillars: ${(brand.contentPillars || []).join(', ')}.`,
    topic ? `Requested topic: ${topic}.` : `Topic pool: ${(brand.topics || []).join(', ')}.`,
    antiRepeat.recentTitles.length
      ? `DO NOT repeat or closely paraphrase these recent titles/hooks:\n- ${antiRepeat.recentTitles.slice(0, 8).join('\n- ')}`
      : '',
    instruction ? `User override / instruction: ${instruction}` : '',
    'Rules:',
    '- Find ONE sharp, counter-intuitive or practical production lesson.',
    '- NEVER invent fake statistics, benchmarks, percentages, or fictional company case studies.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildStoryConceptPrompt({ brand, format, language = 'EN', noveltyBrief, antiRepeat, instruction }) {
  return [
    `You are Agent 2 (Analogy & Story Concept Agent) for "${brand.name}".`,
    resolveLanguageDirective(language),
    `Chosen angle: ${noveltyBrief.chosenAngle}`,
    `Viewer pain point: ${noveltyBrief.viewerPainPoint}`,
    `Core insight: ${noveltyBrief.keyInsight}`,
    `Target format: ${format}.`,
    antiRepeat.bannedAnalogies.length
      ? `STRICT ANTI-REPEAT BLACKLIST — DO NOT use these previously used metaphors or objects:\n- ${antiRepeat.bannedAnalogies.join('\n- ')}`
      : '',
    instruction ? `User override / instruction: ${instruction}` : '',
    'Rules:',
    '- Invent a completely fresh everyday physical metaphor specific to THIS problem (e.g., restaurant kitchen ticket rail, airport boarding gate, hotel keycard desk, highway toll plaza, library index shelf, factory assembly buffer — NEVER use banned analogies above).',
    '- List 3–4 concrete physical props from that metaphor so our Illustrator Agent can draw them from scratch.',
    '- Craft a short binary A/B comment debate question in the selected language.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildArtDirectorPrompt({
  format,
  topic,
  storyConcept,
  scriptSummary,
  slotCount,
  targetDurationSec = 45,
  visualBudget,
  antiRepeat,
  instruction,
}) {
  const themeDescriptions = Object.values(VISUAL_THEMES)
    .map((t) => `- ${t.id} (${t.name}): ${t.mood}`)
    .join('\n');

  const engineNote =
    format === 'VIDEO'
      ? [
          'ENGINE SELECTION (Manager + Art Director Authority):',
          'Pick the best `chosenEngine` for this video topic (can rotate across CARTOON_3D, BANG_MOTION, REMOTION, STORY_EXPLAINER, or HYBRID_STORY):',
          '- HYBRID_STORY: Combined powerhouse — mixes custom SVG analogy scenes + Bang Motion 3D glass kinetic cards + cartoon character reactions + split VS + proof highlight!',
          '- CARTOON_3D: 3D courtyard diorama + paper cutout characters (great for workplace dialogues / team scenarios).',
          '- BANG_MOTION: High-contrast kinetic 3D cards + particles + snappy headlines (great for tool tips / launches).',
          '- REMOTION: Clean animated dashboard/code telemetry + karaoke captions (great for API/UI walkthroughs).',
          '- STORY_EXPLAINER: Classic cream-paper analogy -> blueprint diagram -> VS split -> browser proof.',
          antiRepeat?.bannedEngines?.length
            ? `RECENTLY USED ENGINES (avoid repeating the exact first engine back-to-back unless instructed): ${antiRepeat.bannedEngines.join(', ')}`
            : '',
          `CUSTOM VISUALS BUDGET FOR ${targetDurationSec}s VIDEO: ${visualBudget?.rule || '2 custom visuals'}. Set recommendedVisualCount to ${visualBudget?.target || 2} (strictly 1-2 for <=30s, 2 for 31-60s, or 3-5 if >60s long-form).`,
        ]
          .filter(Boolean)
          .join('\n')
      : '';

  return [
    `You are Agent 4 (Visual Theme & Art Director) working under the Manager Agent.`,
    `Format: ${format}. Topic: ${topic || storyConcept.everydayMetaphor}.`,
    `Story metaphor: ${storyConcept.everydayMetaphor} (Props: ${storyConcept.metaphorProps.join(', ')}).`,
    `Script summary: ${scriptSummary}`,
    antiRepeat.bannedThemes.length
      ? `BANNED RECENT THEMES (DO NOT pick these consecutive themes): ${antiRepeat.bannedThemes.join(', ')}`
      : '',
    `Available Visual Systems:\n${themeDescriptions}`,
    engineNote,
    instruction ? `User override / instruction: ${instruction}` : '',
    format === 'VIDEO'
      ? `Provide exactly ${slotCount} sceneDirections (indices 0..${slotCount - 1}):
  * Scene 0 uses layoutStyle="CUSTOM_SCENE" depicting the everyday physical metaphor (${storyConcept.everydayMetaphor}).
  * Never put two identical layoutStyle values back-to-back across middle scenes.
  * Mix layouts creatively: use CUSTOM_SCENE (at most ${visualBudget?.target || 2} custom SVG scenes total), BANG_CARD (3D glass kinetic card + particles), CHARACTER_STAGE (expressive cartoon reaction), SPLIT_VS, PROOF_BROWSER, and final beat (${slotCount - 1}) layoutStyle="INTERACTIVE_CTA".`
      : `Set chosenEngine="STORY_EXPLAINER" and recommendedVisualCount=1. Provide 1-2 sceneDirections detailing bespoke custom vector artwork subjects matching ${storyConcept.everydayMetaphor}.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildCustomSvgIllustratorPrompt({
  format,
  theme,
  storyConcept,
  slotRequests,
  instruction,
}) {
  return [
    `You are Agent 5 (Custom Vector Prop & Diagram Illustrator).`,
    `Visual Theme: ${theme.id} (${theme.name}). Palette tokens: bg=${theme.bg}, surface=${theme.surface}, surfaceAlt=${theme.surfaceAlt}, primaryText=${theme.textPrimary}, accent=${theme.accent}, secondaryAccent=${theme.accentSecondary}, highlight=${theme.highlight}.`,
    `Metaphor: ${storyConcept.everydayMetaphor}. Props: ${storyConcept.metaphorProps.join(', ')}.`,
    instruction ? `User override / instruction: ${instruction}` : '',
    'Draw bespoke, expressive, clean flat-vector editorial illustrations for EVERY slot below. DO NOT draw generic placeholder houses/padlocks unless the topic literally is real estate/locks:',
    ...slotRequests.map(
      (req, i) =>
        `${i + 1}. slotKey="${req.slotKey}" | Headline="${req.headline}" | KeyPoint="${req.keyPoint}" | VisualSubject="${req.visualSubject}" | Format="${format}"`
    ),
    'STRICT SVG TECHNICAL RULES (anti-hallucination):',
    '- Every svgMarkup MUST start with `<svg viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg">` and close cleanly with `</svg>`.',
    '- Keep ALL coordinates strictly inside x=[24..616], y=[20..400] so nothing clips.',
    '- Use >= 6 vector primitives (<rect>, <circle>, <ellipse>, <path>, <line>, <polygon>, <text>) with crisp stroke="#1E293B" or theme accent strokes (stroke-width 2.5 to 4), rounded corners (rx), subtle drop-shadow shapes, clear directional arrows, and concise legible <text> labels (<= 16 chars per label, font-family="DejaVu Sans, Arial, sans-serif", font-weight="800").',
    '- Group distinct moving parts in `<g class="anim-in">`, `<g class="anim-pulse">`, or `<g class="anim-flow">` so our Motion Choreography Agent animates them sequentially.',
    '- NEVER use <script>, <foreignObject>, <style>, <image>, external URLs, or CSS keyframes inside the SVG.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildThumbnailDesignerPrompt({
  format,
  language = 'EN',
  topic,
  storyConcept,
  scriptSummary,
  antiRepeat,
  instruction,
}) {
  return [
    `You are Agent 7 (Clickbait Thumbnail & Cover Designer). Create a scroll-stopping, high-CTR curiosity-gap thumbnail (NO generic tech titles!).`,
    resolveLanguageDirective(language),
    `Format: ${format}. Topic: ${topic || storyConcept?.everydayMetaphor}.`,
    `Story metaphor: ${storyConcept?.everydayMetaphor}. Opening tension: ${storyConcept?.openingTension}.`,
    `Content summary: ${scriptSummary}`,
    antiRepeat?.bannedThumbnailStyles?.length
      ? `BANNED RECENT THUMBNAIL STYLES (DO NOT pick the first recent one): ${antiRepeat.bannedThumbnailStyles.join(', ')}`
      : '',
    instruction ? `User override / instruction: ${instruction}` : '',
    'CLICKBAIT THUMBNAIL RULES (strictly modeled after high-CTR developer Reels):',
    '- `topLine` + `accentLine`: ULTRA-SHORT 2-line punch creating immediate shock or curiosity (e.g., "I TAPPED / PAY 3 TIMES.", "2 CUSTOMERS. / 1 CHAIR.", "BANK APP DOWN? / THIEVES ARE BUSY", "SERVER CRASH / DATA GONE?"). Max 18 chars per line!',
    '- `bottomBanner`: Short provocative question or warning ribbon matching the chosen language (e.g., "How much money is gone?" or for Roman Urdu "Paisa khatre mein?" / "Kon bachayega?").',
    '- `leftStamp` / `rightStamp`: Bold 1-2 word badge stickers ("BOOKED!", "FAILED!", "503 DOWN", "SAFE?").',
    '- `phoneTitle` / `phoneHeadline` / `phoneAlert`: Concrete screen values matching the story (e.g., "APP A", "10x Load", "Timeout..."). NEVER fabricate real user bank balances cleanly as factual claims; mark fictional examples naturally.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildQaCriticPrompt({
  format,
  language = 'EN',
  topic,
  storyConcept,
  themeId,
  scriptPayload,
  svgSummaries,
  targetPlatform,
  antiRepeat,
}) {
  return [
    `You are Agent 7 (Anti-Hallucination & Diversity QA Critic). Audit this draft strictly before production rendering:`,
    `Target Format: ${format} | Platform: ${targetPlatform || 'LINKEDIN'} | Language: ${language} | Theme: ${themeId}`,
    `Topic: ${topic || '(auto)'}`,
    `Story Metaphor: ${storyConcept.everydayMetaphor}`,
    `Recent Brand History (must NOT duplicate): ${JSON.stringify(antiRepeat)}`,
    `Draft Payload Summary: ${JSON.stringify(scriptPayload).slice(0, 1800)}`,
    svgSummaries.length ? `Generated Custom SVGs: ${JSON.stringify(svgSummaries)}` : '',
    'Audit Checklist:',
    '1. Uniqueness: Does this metaphor, theme, and hook clearly differ from recent history?',
    '2. Zero Hallucination: Are there NO invented fake stats, percentages, or fabricated user studies unless grounded?',
    `3. Language Adherence: Does copy/narration match Language=${language} strictly? (If UR or BILINGUAL, must use clean Latin Roman Urdu ONLY — NEVER Arabic/Urdu script.)`,
    '4. Platform Compliance: If FACEBOOK, verify ZERO URLs/links in caption or hooks.',
    '5. Visual Completeness: If GRAPHIC/CAROUSEL/VIDEO, verify every SVG has valid drawing primitives and matches the story props.',
    'Set passed=true unless a clear violation needs routing back to `script_writer`, `art_director`, or `custom_illustrator`.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
