/**
 * DirectorManager (Agent 0) & Multi-Agent StateGraph Pipeline.
 * Orchestrates 8 specialist agents across VIDEO, CAROUSEL, GRAPHIC, and TEXT using
 * Postgres checkpoints, Anti-Repetition history, bespoke custom SVG generation, and QA loops.
 */
import { getPrisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import {
  buildBrandSystemInstruction,
  buildCarouselPrompt,
  buildFacebookQuestionPostPrompt,
  buildGraphicCardPrompt,
  buildPostGenerationPrompt,
  buildVideoScriptPrompt,
  stripExternalUrls,
} from '../ai/ai.prompts.js';
import {
  CAROUSEL_RESPONSE_SCHEMA,
  GRAPHIC_CARD_RESPONSE_SCHEMA,
  POST_RESPONSE_SCHEMA,
  VIDEO_RESPONSE_SCHEMA,
} from '../ai/ai.schemas.js';
import { generateStructuredJson, sanitizeRawVideoPayload } from '../ai/ai.service.js';
import {
  generatedCarouselSchema,
  generatedGraphicCardSchema,
  generatedPostSchema,
  generatedVideoSchema,
  normalizeHashtags,
} from '../ai/ai.validator.js';
import {
  buildArtDirectorPrompt,
  buildCustomSvgIllustratorPrompt,
  buildNoveltyScoutPrompt,
  buildQaCriticPrompt,
  buildStoryConceptPrompt,
  buildThumbnailDesignerPrompt,
} from './agentPrompts.js';
import {
  ART_DIRECTOR_JSON_SCHEMA,
  CUSTOM_SVG_ILLUSTRATOR_JSON_SCHEMA,
  NOVELTY_SCOUT_JSON_SCHEMA,
  QA_CRITIC_JSON_SCHEMA,
  STORY_CONCEPT_JSON_SCHEMA,
  THUMBNAIL_DESIGNER_JSON_SCHEMA,
  noveltyBriefSchema,
  storyConceptSchema,
} from './agentSchemas.js';
import { THUMBNAIL_STYLE_PRESETS } from '../media/thumbnail.renderer.js';
import { buildInitialAgentTrace, runAgentGraph } from './graphRunner.js';
import { sanitizeCustomSvg } from './svgSanitizer.js';
import { VISUAL_THEME_IDS, resolveVisualTheme } from './themes.js';

function escapeXmlShort(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Deterministic safe fallback SVG if Gemini emits invalid XML after sanitization,
 * built dynamically from the specific scene props and chosen visual theme tokens.
 */
export function buildFallbackMetaphorSvg({ visualSubject = 'System Architecture', props = [], theme }) {
  const t = theme || resolveVisualTheme('DARK_BLUEPRINT');
  const p1 = String(props[0] || visualSubject || 'Input').slice(0, 18);
  const p2 = String(props[1] || 'Processor').slice(0, 18);
  const p3 = String(props[2] || 'Outcome').slice(0, 18);

  return `<svg viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg">
    <g class="anim-in">
      <rect x="48" y="135" width="150" height="140" rx="18" fill="${t.surface}" stroke="${t.accent}" stroke-width="4"/>
      <circle cx="123" cy="185" r="24" fill="${t.accent}" opacity="0.22"/>
      <circle cx="123" cy="185" r="14" fill="${t.accent}"/>
      <text x="123" y="240" text-anchor="middle" fill="${t.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="800">${escapeXmlShort(p1)}</text>
    </g>
    <g class="anim-flow">
      <line x1="206" y1="205" x2="246" y2="205" stroke="${t.accentSecondary}" stroke-width="4"/>
      <polygon points="242,196 260,205 242,214" fill="${t.accentSecondary}"/>
    </g>
    <g class="anim-pulse">
      <rect x="262" y="110" width="156" height="190" rx="22" fill="${t.surfaceAlt}" stroke="${t.highlight}" stroke-width="4"/>
      <rect x="288" y="145" width="104" height="24" rx="8" fill="${t.accent}"/>
      <rect x="288" y="182" width="104" height="24" rx="8" fill="${t.accentSecondary}"/>
      <text x="340" y="264" text-anchor="middle" fill="${t.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="800">${escapeXmlShort(p2)}</text>
    </g>
    <g class="anim-flow">
      <line x1="426" y1="205" x2="464" y2="205" stroke="${t.accent}" stroke-width="4"/>
      <polygon points="460,196 478,205 460,214" fill="${t.accent}"/>
    </g>
    <g class="anim-in">
      <rect x="480" y="135" width="128" height="140" rx="18" fill="${t.surface}" stroke="${t.accentSecondary}" stroke-width="4"/>
      <circle cx="544" cy="185" r="20" fill="${t.highlight}"/>
      <text x="544" y="240" text-anchor="middle" fill="${t.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="800">${escapeXmlShort(p3)}</text>
    </g>
  </svg>`;
}

const VALID_DIRECTOR_ENGINES = [
  'HYBRID_STORY',
  'STORY_EXPLAINER',
  'CARTOON_3D',
  'BANG_MOTION',
  'REMOTION',
];

/**
 * Compute Manager's custom SVG visual budget from video duration:
 * - <=30s: 1 or 2 visuals
 * - 31..60s (above 40s shorts): strictly 2 visuals
 * - >60s (above 1 min long-form): Manager decides (3-5 visuals)
 */
export function computeVisualBudget(targetDurationSec = 45) {
  const sec = Math.max(15, Number(targetDurationSec) || 45);
  if (sec <= 30) {
    return { min: 1, max: 2, target: 2, rule: '<=30s short: 1-2 custom visuals' };
  }
  if (sec <= 60) {
    return { min: 2, max: 2, target: 2, rule: '31-60s short: 2 custom visuals + editorial/kinetic mix' };
  }
  const autoTarget = Math.min(5, Math.max(3, Math.round(sec / 42)));
  return { min: 2, max: 5, target: autoTarget, rule: '>60s long-form: Manager chooses 3-5 custom visuals' };
}

/**
 * Normalize existing pipeline outputs into initial Graph state when re-running from a middle step.
 */
function hydratePriorStateFromTrace(existingTrace, existingPayload = null, targetDurationSec = 45) {
  const steps = Array.isArray(existingTrace?.steps) ? existingTrace.steps : [];
  const stepMap = Object.fromEntries(steps.map((s) => [s.id, s.output]));

  const hasCompleteExistingPayload = Boolean(
    existingPayload &&
      (Array.isArray(existingPayload.scenes) ||
        Array.isArray(existingPayload.slides) ||
        existingPayload.card ||
        existingPayload.body)
  );

  const priorArt = stepMap.art_director || null;
  const restoredThemeId = priorArt?.themeId || existingPayload?.themeTokens?.id || existingPayload?.theme?.id;

  return {
    antiRepeat: stepMap.manager_init?.output?.antiRepeat || {
      recentTitles: [],
      recentHooks: [],
      bannedAnalogies: [],
      bannedThemes: [],
      bannedEngines: [],
      bannedThumbnailStyles: [],
    },
    brandIdentity: stepMap.manager_init?.output?.brandIdentity || null,
    visualBudget: stepMap.manager_init?.output?.visualBudget || computeVisualBudget(targetDurationSec),
    noveltyBrief: stepMap.novelty_scout || null,
    storyConcept: stepMap.story_concept || null,
    scriptPayload: hasCompleteExistingPayload ? existingPayload : stepMap.script_writer || null,
    artDirection: priorArt
      ? {
          ...priorArt,
          theme: resolveVisualTheme(restoredThemeId),
        }
      : null,
    illustrations: stepMap.custom_illustrator?.illustrations || [],
    voicePlan: stepMap.voice_timing || null,
    thumbnailSpec: stepMap.thumbnail_designer || existingPayload?.thumbnailSpec || null,
    qaReport: stepMap.qa_critic || null,
  };
}

/**
 * Run the full Multi-Format Manager + Specialist Agent Pipeline cleanly.
 */
export async function runMultiFormatAgentPipeline(
  {
    format = 'VIDEO',
    brand,
    pillar,
    topic,
    idea,
    language = 'EN',
    slideCount = 5,
    targetDurationSec = 45,
    aspectRatio = '9:16',
    sceneCount,
    targetPlatform = 'LINKEDIN',
    enableTts = true,
    renderEngine = 'STORY_EXPLAINER',
    existingTrace = null,
    existingPayload = null,
    startFromStep = null,
    stepInstruction = '',
    excludeContentId = null,
    onCheckpoint,
  },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const normalizedFormat = ['VIDEO', 'CAROUSEL', 'GRAPHIC', 'TEXT'].includes(format)
    ? format
    : 'TEXT';
  const systemInstruction = buildBrandSystemInstruction(brand);

  const trace = buildInitialAgentTrace({
    format: normalizedFormat,
    existingTrace,
    startFromStep,
  });

  const priorState = startFromStep
    ? hydratePriorStateFromTrace(existingTrace, existingPayload, targetDurationSec)
    : {};

  const initialState = {
    format: normalizedFormat,
    brand,
    pillar,
    topic,
    idea,
    language,
    slideCount,
    targetDurationSec,
    aspectRatio,
    sceneCount,
    targetPlatform,
    enableTts,
    renderEngine,
    stepInstructions: startFromStep && stepInstruction ? { [startFromStep]: stepInstruction } : {},
    revisionCount: 0,
    maxRevisions: 1,
    antiRepeat: {
      recentTitles: [],
      recentHooks: [],
      bannedAnalogies: [],
      bannedThemes: [],
      bannedEngines: [],
    },
    visualBudget: computeVisualBudget(targetDurationSec),
    ...priorState,
  };

  const nodes = {
    manager_init: async (state) => {
      let recentRows = [];
      if (prisma?.content?.findMany) {
        recentRows = await prisma.content.findMany({
          where: {
            brandId: brand.id,
            ...(excludeContentId ? { id: { not: excludeContentId } } : {}),
          },
          orderBy: { createdAt: 'desc' },
          take: 12,
          select: {
            title: true,
            hook: true,
            contentType: true,
            agentTrace: true,
            mediaAsset: {
              select: { slideData: true },
            },
          },
        });
      }

      const recentTitles = [];
      const recentHooks = [];
      const bannedAnalogies = [];
      const bannedThemes = [];
      const bannedEngines = [];
      const bannedThumbnailStyles = [];

      for (const row of recentRows) {
        if (row.title) recentTitles.push(row.title);
        if (row.hook) recentHooks.push(row.hook);
        const steps = Array.isArray(row.agentTrace?.steps) ? row.agentTrace.steps : [];
        const conceptStep = steps.find((s) => s.id === 'story_concept');
        const artStep = steps.find((s) => s.id === 'art_director');
        const thumbStep = steps.find((s) => s.id === 'thumbnail_designer');
        if (conceptStep?.output?.everydayMetaphor) {
          bannedAnalogies.push(conceptStep.output.everydayMetaphor);
        }
        if (artStep?.output?.themeId) {
          bannedThemes.push(artStep.output.themeId);
        }
        const eng =
          artStep?.output?.chosenEngine || row.mediaAsset?.slideData?.preferredEngine || '';
        if (eng && VALID_DIRECTOR_ENGINES.includes(eng)) {
          bannedEngines.push(eng);
        }
        const thumbStyle =
          thumbStep?.output?.stylePreset || row.mediaAsset?.slideData?.thumbnailSpec?.stylePreset || '';
        if (thumbStyle && THUMBNAIL_STYLE_PRESETS.includes(thumbStyle)) {
          bannedThumbnailStyles.push(thumbStyle);
        }
      }

      const antiRepeat = {
        recentTitles: recentTitles.slice(0, 8),
        recentHooks: recentHooks.slice(0, 8),
        bannedAnalogies: bannedAnalogies.slice(0, 8),
        bannedThemes: bannedThemes.slice(0, 3),
        bannedEngines: bannedEngines.slice(0, 2),
        bannedThumbnailStyles: bannedThumbnailStyles.slice(0, 2),
      };

      const brandIdentity = {
        displayName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
        handle: '@jawadiqbal',
        brandType: brand.brandType,
      };
      const visualBudget = computeVisualBudget(state.targetDurationSec);

      return {
        statePatch: { antiRepeat, brandIdentity, visualBudget },
        tracePatch: {
          antiRepeatSummary: {
            checkedPosts: recentRows.length,
            bannedThemes: antiRepeat.bannedThemes,
            bannedEngines: antiRepeat.bannedEngines,
            bannedAnalogiesCount: antiRepeat.bannedAnalogies.length,
          },
        },
        summary: `Audited ${recentRows.length} prior posts; banned ${antiRepeat.bannedAnalogies.length} analogies, ${antiRepeat.bannedThemes.length} themes & [${antiRepeat.bannedEngines.join(', ')}]. ${visualBudget.rule}.`,
        output: { brandIdentity, antiRepeat, visualBudget },
      };
    },

    novelty_scout: async (state) => {
      const prompt = buildNoveltyScoutPrompt({
        brand: state.brand,
        format: state.format,
        topic: state.topic,
        pillar: state.pillar,
        language: state.language,
        antiRepeat: state.antiRepeat,
        instruction: state.stepInstructions?.novelty_scout || '',
      });
      const { data, model } = await generateStructuredJson(
        {
          systemInstruction,
          prompt,
          responseJsonSchema: NOVELTY_SCOUT_JSON_SCHEMA,
        },
        deps
      );
      const parsed = noveltyBriefSchema.parse({
        chosenAngle: String(data?.chosenAngle || '').slice(0, 320),
        viewerPainPoint: String(data?.viewerPainPoint || '').slice(0, 320),
        keyInsight: String(data?.keyInsight || '').slice(0, 360),
        avoidedTropes: Array.isArray(data?.avoidedTropes) ? data.avoidedTropes.slice(0, 8) : [],
      });
      return {
        statePatch: { noveltyBrief: parsed, lastModel: model },
        summary: `Angle: ${parsed.chosenAngle.slice(0, 120)}`,
        output: parsed,
      };
    },

    story_concept: async (state) => {
      const prompt = buildStoryConceptPrompt({
        brand: state.brand,
        format: state.format,
        language: state.language,
        noveltyBrief: state.noveltyBrief,
        antiRepeat: state.antiRepeat,
        instruction: state.stepInstructions?.story_concept || '',
      });
      const { data, model } = await generateStructuredJson(
        {
          systemInstruction,
          prompt,
          responseJsonSchema: STORY_CONCEPT_JSON_SCHEMA,
        },
        deps
      );
      const parsed = storyConceptSchema.parse({
        everydayMetaphor: String(data?.everydayMetaphor || '').slice(0, 260),
        metaphorProps: (Array.isArray(data?.metaphorProps) ? data.metaphorProps : ['System node'])
          .map((p) => String(p).slice(0, 60))
          .slice(0, 6),
        openingTension: String(data?.openingTension || '').slice(0, 260),
        binaryDebateQuestion: String(data?.binaryDebateQuestion || '').slice(0, 160),
      });
      return {
        statePatch: { storyConcept: parsed, lastModel: model },
        summary: `Metaphor: ${parsed.everydayMetaphor.slice(0, 110)}`,
        output: parsed,
      };
    },

    script_writer: async (state) => {
      const conceptAddendum = [
        `AGENT HANDOFF CONTEXT (follow strictly):`,
        `- Chosen Angle: ${state.noveltyBrief?.chosenAngle || ''}`,
        `- Everyday Metaphor: ${state.storyConcept?.everydayMetaphor || ''}`,
        `- Visual Props: ${(state.storyConcept?.metaphorProps || []).join(', ')}`,
        `- Opening Tension: ${state.storyConcept?.openingTension || ''}`,
        `- Binary Comment Debate: ${state.storyConcept?.binaryDebateQuestion || ''}`,
        state.qaCritiqueForWriter ? `- QA Critic Fix Required: ${state.qaCritiqueForWriter}` : '',
        state.stepInstructions?.script_writer
          ? `- User Step Override: ${state.stepInstructions.script_writer}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      if (state.format === 'VIDEO') {
        const prompt = `${buildVideoScriptPrompt({
          brand: state.brand,
          pillar: state.pillar,
          topic: state.topic || state.noveltyBrief?.chosenAngle,
          sceneCount: state.sceneCount,
          targetDurationSec: state.targetDurationSec,
          aspectRatio: state.aspectRatio,
          language: state.language,
          renderEngine: 'STORY_EXPLAINER',
        })}\n\n${conceptAddendum}`;

        const { data, model } = await generateStructuredJson(
          { systemInstruction, prompt, responseJsonSchema: VIDEO_RESPONSE_SCHEMA },
          deps
        );
        const sanitized = sanitizeRawVideoPayload(data);
        const parsed = generatedVideoSchema.parse(sanitized);
        const video = {
          ...parsed,
          engagementQuestion:
            parsed.engagementQuestion || state.storyConcept?.binaryDebateQuestion || '',
          hashtags: normalizeHashtags(parsed.hashtags),
        };
        return {
          statePatch: { scriptPayload: video, lastModel: model, qaCritiqueForWriter: '' },
          summary: `${video.scenes.length + 2} scenes scripted ("${video.videoTitle}").`,
          output: {
            title: video.title,
            videoTitle: video.videoTitle,
            hook: video.hook,
            sceneCount: video.scenes.length,
            engagementQuestion: video.engagementQuestion,
          },
        };
      }

      if (state.format === 'CAROUSEL') {
        const prompt = `${buildCarouselPrompt({
          brand: state.brand,
          pillar: state.pillar,
          topic: state.topic || state.noveltyBrief?.chosenAngle,
          slideCount: state.slideCount,
          language: state.language,
        })}\n\n${conceptAddendum}`;

        const { data, model } = await generateStructuredJson(
          { systemInstruction, prompt, responseJsonSchema: CAROUSEL_RESPONSE_SCHEMA },
          deps
        );
        const parsed = generatedCarouselSchema.parse(data);
        const carousel = { ...parsed, hashtags: normalizeHashtags(parsed.hashtags) };
        return {
          statePatch: { scriptPayload: carousel, lastModel: model, qaCritiqueForWriter: '' },
          summary: `${carousel.slides.length + 1}-slide carousel scripted ("${carousel.carouselTitle}").`,
          output: {
            title: carousel.title,
            carouselTitle: carousel.carouselTitle,
            slideCount: carousel.slides.length,
          },
        };
      }

      if (state.format === 'GRAPHIC') {
        const platformStyle =
          state.targetPlatform === 'FACEBOOK' ? 'FACEBOOK_NATIVE_QUESTION' : 'DEFAULT';
        const prompt = `${buildGraphicCardPrompt({
          brand: state.brand,
          pillar: state.pillar,
          topic: state.topic || state.noveltyBrief?.chosenAngle,
          language: state.language,
          platformStyle,
        })}\n\n${conceptAddendum}`;

        const { data, model } = await generateStructuredJson(
          { systemInstruction, prompt, responseJsonSchema: GRAPHIC_CARD_RESPONSE_SCHEMA },
          deps
        );
        const parsed = generatedGraphicCardSchema.parse(data);
        const graphic = {
          ...parsed,
          body: platformStyle === 'FACEBOOK_NATIVE_QUESTION' ? stripExternalUrls(parsed.body) : parsed.body,
          hook: platformStyle === 'FACEBOOK_NATIVE_QUESTION' ? stripExternalUrls(parsed.hook) : parsed.hook,
          hashtags: normalizeHashtags(parsed.hashtags),
        };
        return {
          statePatch: { scriptPayload: graphic, lastModel: model, qaCritiqueForWriter: '' },
          summary: `Graphic copy ready ("${graphic.card.headline}").`,
          output: {
            title: graphic.title,
            headline: graphic.card.headline,
            bullets: graphic.card.bullets.length,
          },
        };
      }

      // TEXT format
      const baseTextPrompt =
        state.targetPlatform === 'FACEBOOK'
          ? buildFacebookQuestionPostPrompt({
              brand: state.brand,
              pillar: state.pillar,
              topic: state.topic || state.noveltyBrief?.chosenAngle,
              idea: state.idea,
              language: state.language,
              recentHooks: state.antiRepeat.recentHooks,
              recentTitles: state.antiRepeat.recentTitles,
            })
          : buildPostGenerationPrompt({
              brand: state.brand,
              pillar: state.pillar,
              topic: state.topic || state.noveltyBrief?.chosenAngle,
              idea: state.idea,
              language: state.language,
              recentHooks: state.antiRepeat.recentHooks,
              recentTitles: state.antiRepeat.recentTitles,
            });
      const { data, model } = await generateStructuredJson(
        {
          systemInstruction,
          prompt: `${baseTextPrompt}\n\n${conceptAddendum}`,
          responseJsonSchema: POST_RESPONSE_SCHEMA,
        },
        deps
      );
      const parsed = generatedPostSchema.parse(data);
      const post = {
        ...parsed,
        body: state.targetPlatform === 'FACEBOOK' ? stripExternalUrls(parsed.body) : parsed.body,
        hook: state.targetPlatform === 'FACEBOOK' ? stripExternalUrls(parsed.hook) : parsed.hook,
        hashtags: normalizeHashtags(parsed.hashtags),
      };
      return {
        statePatch: { scriptPayload: post, lastModel: model, qaCritiqueForWriter: '' },
        summary: `Post copy ready ("${post.title}").`,
        output: { title: post.title, hook: post.hook },
      };
    },

    art_director: async (state) => {
      const slotCount =
        state.format === 'VIDEO' ? (state.scriptPayload?.scenes?.length || 4) + 2 : 1;
      const budget = state.visualBudget || computeVisualBudget(state.targetDurationSec);
      const scriptSummary =
        state.format === 'VIDEO'
          ? `${state.scriptPayload.videoTitle} — ${state.scriptPayload.scenes.map((s) => s.headline).join(' | ')}`
          : state.format === 'CAROUSEL'
            ? `${state.scriptPayload.carouselTitle} (${state.scriptPayload.slides.length} slides)`
            : `${state.scriptPayload.card?.headline}`;

      const prompt = buildArtDirectorPrompt({
        format: state.format,
        topic: state.topic,
        storyConcept: state.storyConcept,
        scriptSummary,
        slotCount,
        targetDurationSec: state.targetDurationSec,
        visualBudget: budget,
        antiRepeat: state.antiRepeat,
        instruction: [state.qaCritiqueForArt || '', state.stepInstructions?.art_director || '']
          .filter(Boolean)
          .join(' | '),
      });

      const { data } = await generateStructuredJson(
        {
          systemInstruction,
          prompt,
          responseJsonSchema: ART_DIRECTOR_JSON_SCHEMA,
        },
        deps
      );

      let chosenThemeId = String(data?.themeId || '').trim().toUpperCase();
      if (!VISUAL_THEME_IDS.includes(chosenThemeId)) {
        chosenThemeId = VISUAL_THEME_IDS[0];
      }
      // Guarantee back-to-back theme never repeats recent #1
      if (state.antiRepeat?.bannedThemes?.includes(chosenThemeId)) {
        const freshChoice = VISUAL_THEME_IDS.find(
          (id) => !state.antiRepeat.bannedThemes.includes(id)
        );
        if (freshChoice) chosenThemeId = freshChoice;
      }

      // Dynamic engine choice controlled by Manager/Art Director (rotating across Hybrid/Cartoon/Bang/Remotion/Editorial)
      let chosenEngine = String(data?.chosenEngine || 'HYBRID_STORY').trim().toUpperCase();
      if (!VALID_DIRECTOR_ENGINES.includes(chosenEngine)) {
        chosenEngine = 'HYBRID_STORY';
      }
      if (
        state.format === 'VIDEO' &&
        !state.stepInstructions?.art_director &&
        state.antiRepeat?.bannedEngines?.[0] === chosenEngine
      ) {
        const altEngine = VALID_DIRECTOR_ENGINES.find(
          (e) => !state.antiRepeat.bannedEngines.includes(e)
        );
        if (altEngine) chosenEngine = altEngine;
      }

      const rawRecommended = Number(data?.recommendedVisualCount);
      const targetVisualCount =
        state.format !== 'VIDEO'
          ? 1
          : state.targetDurationSec > 60 && Number.isFinite(rawRecommended)
            ? Math.max(budget.min, Math.min(budget.max, Math.round(rawRecommended)))
            : budget.target;

      const theme = resolveVisualTheme(chosenThemeId);
      const rawDirs = Array.isArray(data?.sceneDirections) ? data.sceneDirections : [];
      const directions = rawDirs.slice(0, Math.max(1, slotCount)).map((d, idx) => ({
        sceneIndex: Number.isInteger(d?.sceneIndex) ? d.sceneIndex : idx,
        layoutStyle: String(d?.layoutStyle || 'CUSTOM_SCENE').toUpperCase(),
        visualSubject: String(
          d?.visualSubject ||
            state.storyConcept?.metaphorProps?.[idx % state.storyConcept.metaphorProps.length] ||
            state.storyConcept?.everydayMetaphor ||
            'Custom diagram'
        ).slice(0, 140),
        animationStyle: String(d?.animationStyle || 'staggered pop-in & directional flow').slice(
          0,
          120
        ),
      }));

      const artDirection = {
        themeId: theme.id,
        themeName: theme.name,
        chosenEngine: state.format === 'VIDEO' ? chosenEngine : 'STORY_EXPLAINER',
        targetVisualCount,
        theme,
        visualRationale: String(data?.visualRationale || theme.mood).slice(0, 240),
        typographyVibe: String(data?.typographyVibe || 'Editorial Bold').slice(0, 80),
        sceneDirections: directions,
      };

      return {
        statePatch: { artDirection, qaCritiqueForArt: '' },
        summary: `Engine: ${artDirection.chosenEngine} | Theme: ${theme.name} | ${targetVisualCount} custom visual(s).`,
        output: {
          themeId: theme.id,
          themeName: theme.name,
          chosenEngine: artDirection.chosenEngine,
          targetVisualCount,
          visualRationale: artDirection.visualRationale,
          typographyVibe: artDirection.typographyVibe,
          sceneDirections: directions,
          palettePreview: {
            bg: theme.bg,
            accent: theme.accent,
            secondary: theme.accentSecondary,
            highlight: theme.highlight,
          },
        },
      };
    },

    custom_illustrator: async (state) => {
      const theme = state.artDirection?.theme || resolveVisualTheme('DARK_BLUEPRINT');
      const directions = state.artDirection?.sceneDirections || [];
      const budgetTarget =
        Number(state.artDirection?.targetVisualCount) ||
        computeVisualBudget(state.targetDurationSec).target;
      const slotRequests = [];

      if (state.format === 'VIDEO') {
        const scenes = state.scriptPayload?.scenes || [];
        slotRequests.push({
          slotKey: 'hook',
          headline: state.scriptPayload.videoTitle,
          keyPoint: state.storyConcept?.everydayMetaphor || state.scriptPayload.subtitle,
          visualSubject:
            directions[0]?.visualSubject ||
            `${state.storyConcept?.everydayMetaphor} (${(state.storyConcept?.metaphorProps || []).join(', ')})`,
        });

        scenes.forEach((sc, idx) => {
          if (slotRequests.length >= budgetTarget) return;
          const dir = directions[idx + 1] || {};
          const layout = String(dir.layoutStyle || sc.storyMode || 'CUSTOM_SCENE').toUpperCase();
          if (
            layout !== 'SPLIT_VS' &&
            layout !== 'PROOF_BROWSER' &&
            layout !== 'INTERACTIVE_CTA' &&
            layout !== 'BANG_CARD' &&
            layout !== 'CHARACTER_STAGE'
          ) {
            slotRequests.push({
              slotKey: `scene-${idx}`,
              headline: sc.headline,
              keyPoint: sc.keyPoint,
              visualSubject:
                dir.visualSubject ||
                `${sc.headline}: ${sc.keyPoint} (${sc.visualCodeOrStat || state.storyConcept?.everydayMetaphor})`,
            });
          }
        });

        // If duration budget calls for >= 2 visuals and middle scenes didn't yield one yet, add scene-0 cleanly
        if (slotRequests.length < budgetTarget && scenes.length > 0 && !slotRequests.some((s) => s.slotKey === 'scene-0')) {
          const sc0 = scenes[0];
          slotRequests.push({
            slotKey: 'scene-0',
            headline: sc0.headline,
            keyPoint: sc0.keyPoint,
            visualSubject:
              directions[1]?.visualSubject || `${sc0.headline}: ${sc0.keyPoint}`,
          });
        }
      } else if (state.format === 'CAROUSEL') {
        const slides = state.scriptPayload?.slides || [];
        const focusSlide = slides[Math.min(1, slides.length - 1)] || slides[0];
        slotRequests.push({
          slotKey: 'carousel-diagram',
          headline: focusSlide?.headline || state.scriptPayload.carouselTitle,
          keyPoint: focusSlide?.takeaway || state.scriptPayload.subtitle,
          visualSubject:
            directions[0]?.visualSubject ||
            `${state.storyConcept?.everydayMetaphor} diagram`,
        });
      } else if (state.format === 'GRAPHIC') {
        slotRequests.push({
          slotKey: 'card-hero',
          headline: state.scriptPayload?.card?.headline || state.scriptPayload?.title,
          keyPoint: state.scriptPayload?.card?.subtext || '',
          visualSubject:
            directions[0]?.visualSubject ||
            `${state.storyConcept?.everydayMetaphor} visual diagram`,
        });
      }

      // Generate in chunks of <= 4 slots so Gemini produces clean, non-truncated SVG XML
      const finalIllustrations = [];
      for (let i = 0; i < slotRequests.length; i += 4) {
        const chunk = slotRequests.slice(i, i + 4);
        const prompt = buildCustomSvgIllustratorPrompt({
          format: state.format,
          theme,
          storyConcept: state.storyConcept,
          slotRequests: chunk,
          instruction: [
            state.qaCritiqueForIllustrator || '',
            state.stepInstructions?.custom_illustrator || '',
          ]
            .filter(Boolean)
            .join(' | '),
        });

        const { data } = await generateStructuredJson(
          {
            systemInstruction,
            prompt,
            responseJsonSchema: CUSTOM_SVG_ILLUSTRATOR_JSON_SCHEMA,
          },
          deps
        );

        const rawList = Array.isArray(data?.illustrations) ? data.illustrations : [];
        for (const req of chunk) {
          const matched = rawList.find((item) => item?.slotKey === req.slotKey) || rawList[chunk.indexOf(req)];
          const checked = sanitizeCustomSvg(matched?.svgMarkup || '');
          const finalSvg = checked.valid
            ? checked.svg
            : buildFallbackMetaphorSvg({
                visualSubject: req.visualSubject,
                props: state.storyConcept?.metaphorProps || [],
                theme,
              });

          finalIllustrations.push({
            slotKey: req.slotKey,
            conceptTitle: String(matched?.conceptTitle || req.headline).slice(0, 60),
            svgMarkup: finalSvg,
            primitiveCount: checked.valid ? checked.primitiveCount : 6,
            fallbackUsed: !checked.valid,
          });
        }
      }

      return {
        statePatch: { illustrations: finalIllustrations, qaCritiqueForIllustrator: '' },
        summary: `Drew ${finalIllustrations.length} bespoke custom SVG illustration(s) (${finalIllustrations.filter((x) => !x.fallbackUsed).length} AI-drawn, ${finalIllustrations.filter((x) => x.fallbackUsed).length} guarded).`,
        output: {
          illustrations: finalIllustrations,
        },
      };
    },

    voice_timing: async (state) => {
      const wordsPerSec = 2.45;
      const hookWords = String(state.scriptPayload?.hookVoiceover || '').trim().split(/\s+/).filter(Boolean).length;
      const sceneTimings = (state.scriptPayload?.scenes || []).map((sc, idx) => {
        const wCount = String(sc.voiceover || '').trim().split(/\s+/).filter(Boolean).length;
        return {
          slotKey: `scene-${idx}`,
          words: wCount,
          estimatedSec: Number(Math.max(2.6, wCount / wordsPerSec).toFixed(1)),
        };
      });
      const outroWords = String(state.scriptPayload?.outroVoiceover || '').trim().split(/\s+/).filter(Boolean).length;
      const totalEstimatedSec = Math.round(
        Math.max(2.6, hookWords / wordsPerSec) +
          sceneTimings.reduce((acc, s) => acc + s.estimatedSec, 0) +
          Math.max(2.4, outroWords / wordsPerSec)
      );

      const voicePlan = {
        language: state.language,
        enableTts: state.enableTts !== false,
        estimatedTotalSec: totalEstimatedSec,
        targetDurationSec: state.targetDurationSec,
        segments: [
          { slotKey: 'hook', words: hookWords, estimatedSec: Number(Math.max(2.6, hookWords / wordsPerSec).toFixed(1)) },
          ...sceneTimings,
          { slotKey: 'outro', words: outroWords, estimatedSec: Number(Math.max(2.4, outroWords / wordsPerSec).toFixed(1)) },
        ],
      };

      return {
        statePatch: { voicePlan },
        summary: `Planned word-sync pacing (~${totalEstimatedSec}s across ${voicePlan.segments.length} voice segments, target ${state.targetDurationSec}s).`,
        output: voicePlan,
      };
    },

    thumbnail_designer: async (state) => {
      const scriptSummary =
        state.format === 'VIDEO'
          ? `${state.scriptPayload?.videoTitle || ''} — ${state.scriptPayload?.subtitle || ''}`
          : `${state.scriptPayload?.carouselTitle || state.scriptPayload?.title || ''}`;

      const prompt = buildThumbnailDesignerPrompt({
        format: state.format,
        language: state.language,
        topic: state.topic,
        storyConcept: state.storyConcept,
        scriptSummary,
        antiRepeat: state.antiRepeat,
        instruction: [state.qaCritiqueForThumbnail || '', state.stepInstructions?.thumbnail_designer || '']
          .filter(Boolean)
          .join(' | '),
      });

      const { data } = await generateStructuredJson(
        {
          systemInstruction,
          prompt,
          responseJsonSchema: THUMBNAIL_DESIGNER_JSON_SCHEMA,
        },
        deps
      );

      let chosenPreset = String(data?.stylePreset || '').trim().toUpperCase();
      if (!THUMBNAIL_STYLE_PRESETS.includes(chosenPreset)) {
        chosenPreset = THUMBNAIL_STYLE_PRESETS[0];
      }
      if (
        !state.stepInstructions?.thumbnail_designer &&
        state.antiRepeat?.bannedThumbnailStyles?.[0] === chosenPreset
      ) {
        const alt = THUMBNAIL_STYLE_PRESETS.find(
          (p) => !state.antiRepeat.bannedThumbnailStyles.includes(p)
        );
        if (alt) chosenPreset = alt;
      }

      const fallbackWords = String(
        state.scriptPayload?.videoTitle || state.scriptPayload?.carouselTitle || state.topic || 'SYSTEM ALERT!'
      )
        .toUpperCase()
        .split(/\s+/)
        .filter(Boolean);
      const mid = Math.max(1, Math.ceil(fallbackWords.length / 2));

      const thumbnailSpec = {
        stylePreset: chosenPreset,
        topLine: String(data?.topLine || fallbackWords.slice(0, mid).join(' ') || 'WAIT A SEC')
          .toUpperCase()
          .slice(0, 22),
        accentLine: String(
          data?.accentLine || fallbackWords.slice(mid).join(' ') || 'SYSTEM DOWN!'
        )
          .toUpperCase()
          .slice(0, 22),
        bottomBanner: String(
          data?.bottomBanner || state.storyConcept?.binaryDebateQuestion || 'WHAT WENT WRONG?'
        ).slice(0, 38),
        leftStamp: String(data?.leftStamp || 'FAILED!').toUpperCase().slice(0, 14),
        rightStamp: String(data?.rightStamp || 'SAFE?').toUpperCase().slice(0, 14),
        phoneTitle: String(data?.phoneTitle || 'LIVE APP').slice(0, 14),
        phoneHeadline: String(data?.phoneHeadline || '10x Load').slice(0, 12),
        phoneAlert: String(data?.phoneAlert || 'App not available').slice(0, 18),
      };

      return {
        statePatch: { thumbnailSpec, qaCritiqueForThumbnail: '' },
        summary: `Cover [${chosenPreset}]: "${thumbnailSpec.topLine} / ${thumbnailSpec.accentLine}" (${thumbnailSpec.bottomBanner})`,
        output: thumbnailSpec,
      };
    },

    qa_critic: async (state) => {
      const detIssues = [];
      let routeBackTo = 'NONE';

      // 1. Deterministic platform rule: zero external URLs on Facebook
      if (state.targetPlatform === 'FACEBOOK') {
        const bodyText = state.scriptPayload?.body || '';
        if (/https?:\/\/|www\./i.test(bodyText)) {
          detIssues.push('Facebook native caption must contain zero external URLs.');
          routeBackTo = 'script_writer';
        }
      }

      // 2. Deterministic Roman Urdu Latin-only voice check (prohibit Arabic/Urdu script in narration)
      if (state.language === 'UR' || state.language === 'BILINGUAL') {
        const narrationDump = [
          state.scriptPayload?.hookVoiceover || '',
          ...(state.scriptPayload?.scenes || []).map((s) => s?.voiceover || ''),
          state.scriptPayload?.outroVoiceover || '',
          state.scriptPayload?.body || '',
        ].join(' ');
        if (/[\u0600-\u06FF]/.test(narrationDump)) {
          detIssues.push('Roman Urdu / Bilingual script must use phonetic Latin script ONLY (never Arabic/Nastaliq script) so voiceover speaks cleanly.');
          routeBackTo = 'script_writer';
        }
      }

      // 3. Deterministic theme anti-repeat
      if (
        state.artDirection?.themeId &&
        state.antiRepeat?.bannedThemes?.[0] === state.artDirection.themeId
      ) {
        detIssues.push(`Theme ${state.artDirection.themeId} repeats the immediately previous post.`);
        routeBackTo = 'art_director';
      }

      let criticResult = {
        passed: detIssues.length === 0,
        diversityScore: detIssues.length === 0 ? 9 : 5,
        hallucinationRisk: 'LOW',
        routeBackTo,
        critique: detIssues.join(' ') || 'Passed deterministic uniqueness & grounding audit.',
      };

      if (detIssues.length === 0 && deps.enableAiCritic !== false) {
        const svgSummaries = (state.illustrations || []).map((ill) => ({
          slotKey: ill.slotKey,
          conceptTitle: ill.conceptTitle,
          primitiveCount: ill.primitiveCount,
        }));
        const prompt = buildQaCriticPrompt({
          format: state.format,
          language: state.language,
          topic: state.topic,
          storyConcept: state.storyConcept,
          themeId: state.artDirection?.themeId || 'TEXT_ONLY',
          scriptPayload: state.scriptPayload,
          svgSummaries,
          targetPlatform: state.targetPlatform,
          antiRepeat: state.antiRepeat,
        });
        try {
          const { data } = await generateStructuredJson(
            {
              systemInstruction,
              prompt,
              responseJsonSchema: QA_CRITIC_JSON_SCHEMA,
            },
            deps
          );
          const candidateRoute = [
            'script_writer',
            'art_director',
            'custom_illustrator',
            'thumbnail_designer',
          ].includes(
            data?.routeBackTo
          )
            ? data.routeBackTo
            : 'NONE';
          criticResult = {
            passed: Boolean(data?.passed !== false),
            diversityScore: Number(data?.diversityScore || 8),
            hallucinationRisk: String(data?.hallucinationRisk || 'LOW').toUpperCase(),
            routeBackTo: data?.passed === false ? candidateRoute : 'NONE',
            critique: String(data?.critique || 'Verified uniqueness and visual variety.').slice(0, 260),
          };
        } catch (err) {
          logger.warn('QA Critic AI audit skipped cleanly on error', { error: err.message });
        }
      }

      // Cap cyclic retries to avoid runaway loops on free tier
      const canRetry =
        !criticResult.passed &&
        criticResult.routeBackTo !== 'NONE' &&
        state.revisionCount < state.maxRevisions;

      const patch = {
        qaReport: criticResult,
      };
      if (canRetry) {
        patch.revisionCount = state.revisionCount + 1;
        if (criticResult.routeBackTo === 'script_writer') {
          patch.qaCritiqueForWriter = criticResult.critique;
        } else if (criticResult.routeBackTo === 'art_director') {
          patch.qaCritiqueForArt = criticResult.critique;
        } else if (criticResult.routeBackTo === 'custom_illustrator') {
          patch.qaCritiqueForIllustrator = criticResult.critique;
        } else if (criticResult.routeBackTo === 'thumbnail_designer') {
          patch.qaCritiqueForThumbnail = criticResult.critique;
        }
      }

      return {
        statePatch: patch,
        tracePatch: {
          revisionCount: patch.revisionCount ?? state.revisionCount,
        },
        summary: canRetry
          ? `Critic requested 1 revision on ${criticResult.routeBackTo}: ${criticResult.critique}`
          : `Passed (Diversity ${criticResult.diversityScore}/10, Risk ${criticResult.hallucinationRisk}): ${criticResult.critique}`,
        output: { ...criticResult, triggeredRevision: canRetry },
      };
    },
  };

  const afterScript = normalizedFormat === 'TEXT' ? 'qa_critic' : 'art_director';
  const afterIllustrator =
    normalizedFormat === 'VIDEO'
      ? 'voice_timing'
      : normalizedFormat === 'CAROUSEL'
        ? 'thumbnail_designer'
        : 'qa_critic';

  const edges = {
    manager_init: 'novelty_scout',
    novelty_scout: 'story_concept',
    story_concept: 'script_writer',
    script_writer: afterScript,
    art_director: 'custom_illustrator',
    custom_illustrator: afterIllustrator,
    voice_timing: 'thumbnail_designer',
    thumbnail_designer: 'qa_critic',
    qa_critic: (state) => {
      if (
        state.qaReport &&
        state.qaReport.passed === false &&
        state.qaReport.routeBackTo !== 'NONE' &&
        state.revisionCount > 0 &&
        state.qaReport._alreadyRouted !== state.revisionCount
      ) {
        state.qaReport._alreadyRouted = state.revisionCount;
        return state.qaReport.routeBackTo;
      }
      return 'END';
    },
  };

  const effectiveStart =
    startFromStep && nodes[startFromStep] && trace.steps.some((s) => s.id === startFromStep)
      ? startFromStep
      : 'manager_init';

  const result = await runAgentGraph({
    nodes,
    edges,
    startNode: effectiveStart,
    initialState,
    trace,
    onCheckpoint,
  });

  return {
    trace: result.trace,
    model: result.state.lastModel || 'gemini-agent-pipeline',
    payload: result.state.scriptPayload,
    theme: result.state.artDirection?.theme || null,
    artDirection: result.state.artDirection || null,
    illustrations: result.state.illustrations || [],
    storyConcept: result.state.storyConcept || null,
    noveltyBrief: result.state.noveltyBrief || null,
    thumbnailSpec: result.state.thumbnailSpec || null,
    qaReport: result.state.qaReport || null,
  };
}
