/**
 * Dedicated Agent Prompts for Manager + Specialist Agents across VIDEO, CAROUSEL, GRAPHIC, and TEXT.
 */
import { VISUAL_THEMES } from './themes.js';

export function buildNoveltyScoutPrompt({ brand, format, topic, pillar, language, antiRepeat, instruction }) {
  return [
    `You are Agent 1 (Novelty & Angle Scout) for "${brand.name}" (${brand.targetAudience || 'software builders & founders'}).`,
    `Format target: ${format}. Language: ${language}.`,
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

export function buildStoryConceptPrompt({ brand, format, noveltyBrief, antiRepeat, instruction }) {
  return [
    `You are Agent 2 (Analogy & Story Concept Agent) for "${brand.name}".`,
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
    '- Craft a short binary A/B comment debate question relevant to the story.',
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
  antiRepeat,
  instruction,
}) {
  const themeDescriptions = Object.values(VISUAL_THEMES)
    .map((t) => `- ${t.id} (${t.name}): ${t.mood}`)
    .join('\n');

  return [
    `You are Agent 4 (Visual Theme & Art Director) working under the Manager Agent.`,
    `Format: ${format}. Topic: ${topic || storyConcept.everydayMetaphor}.`,
    `Story metaphor: ${storyConcept.everydayMetaphor} (Props: ${storyConcept.metaphorProps.join(', ')}).`,
    `Script summary: ${scriptSummary}`,
    antiRepeat.bannedThemes.length
      ? `BANNED RECENT THEMES (DO NOT pick these consecutive themes): ${antiRepeat.bannedThemes.join(', ')}`
      : '',
    `Available Visual Systems:\n${themeDescriptions}`,
    instruction ? `User override / instruction: ${instruction}` : '',
    format === 'VIDEO'
      ? `Provide exactly ${slotCount} sceneDirections (indices 0..${slotCount - 1}):
  * Scene 0 MUST use layoutStyle="CUSTOM_SCENE" depicting the everyday physical metaphor (${storyConcept.everydayMetaphor}).
  * Never put two identical layoutStyle values back-to-back across middle scenes.
  * For visual-diagram / comparison / proof beats, distribute SPLIT_VS (1 comparison beat), PROOF_BROWSER (1 highlighted excerpt beat), and CUSTOM_SCENE beats (each with a DIFFERENT visualSubject from ${storyConcept.metaphorProps.join(', ')} or system diagrams).
  * Final beat (${slotCount - 1}) MUST use layoutStyle="INTERACTIVE_CTA".`
      : `Provide 1-2 sceneDirections detailing bespoke custom vector artwork subjects matching ${storyConcept.everydayMetaphor} so this ${format} looks custom-designed.`,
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

export function buildQaCriticPrompt({
  format,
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
    `Target Format: ${format} | Platform: ${targetPlatform || 'LINKEDIN'} | Theme: ${themeId}`,
    `Topic: ${topic || '(auto)'}`,
    `Story Metaphor: ${storyConcept.everydayMetaphor}`,
    `Recent Brand History (must NOT duplicate): ${JSON.stringify(antiRepeat)}`,
    `Draft Payload Summary: ${JSON.stringify(scriptPayload).slice(0, 1800)}`,
    svgSummaries.length ? `Generated Custom SVGs: ${JSON.stringify(svgSummaries)}` : '',
    'Audit Checklist:',
    '1. Uniqueness: Does this metaphor, theme, and hook clearly differ from recent history?',
    '2. Zero Hallucination: Are there NO invented fake stats, percentages, or fabricated user studies unless grounded?',
    '3. Platform Compliance: If FACEBOOK, verify ZERO URLs/links in caption or hooks.',
    '4. Visual Completeness: If GRAPHIC/CAROUSEL/VIDEO, verify every SVG has valid drawing primitives and matches the story props.',
    'Set passed=true unless a clear violation needs routing back to `script_writer`, `art_director`, or `custom_illustrator`.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
