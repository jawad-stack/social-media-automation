/**
 * Focused Gemini Structured Output JSON Schemas + Zod sanitizers for each Agent in the funnel.
 */
import { z } from 'zod';
import { VISUAL_THEME_IDS } from './themes.js';

export const NOVELTY_SCOUT_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    chosenAngle: { type: 'STRING', description: 'Fresh contrarian or practical insight not in recent posts' },
    viewerPainPoint: { type: 'STRING', description: 'Specific real-world frustration the audience recognizes instantly' },
    keyInsight: { type: 'STRING', description: 'Core technical or practical truth (no invented fake stats)' },
    avoidedTropes: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['chosenAngle', 'viewerPainPoint', 'keyInsight', 'avoidedTropes'],
};

export const STORY_CONCEPT_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    everydayMetaphor: {
      type: 'STRING',
      description: 'Concrete real-world physical scene (NEVER repeat banned analogies — e.g. kitchen tickets, toll plaza, airport runway, hotel keycards, postal sorting)',
    },
    metaphorProps: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '3 to 4 visual objects from this metaphor (e.g. ["Espresso machine", "Receipt printer", "Ticket rail"])',
    },
    openingTension: { type: 'STRING', description: 'What breaks or causes surprise in the first 2 seconds' },
    binaryDebateQuestion: { type: 'STRING', description: 'Crisp A/B question for comments to drive discussion' },
  },
  required: ['everydayMetaphor', 'metaphorProps', 'openingTension', 'binaryDebateQuestion'],
};

export const ART_DIRECTOR_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    themeId: {
      type: 'STRING',
      description: `Choose ONE visual universe strictly avoiding banned recent themes: ${VISUAL_THEME_IDS.join(', ')}`,
    },
    chosenEngine: {
      type: 'STRING',
      description:
        'Pick ONE rendering engine best suited for this story & NOT in bannedEngines: HYBRID_STORY (combination of cartoon cutout characters + custom drawn SVGs + Bang Motion 3D glass cards + editorial VS/browser proof), STORY_EXPLAINER (editorial graph paper + blueprint diagrams), CARTOON_3D (3D courtyard diorama + paper cutout characters), BANG_MOTION (cinematic GSAP 3D kinetic typography), or REMOTION (UI dashboard + karaoke)',
    },
    recommendedVisualCount: {
      type: 'INTEGER',
      description: 'Number of bespoke custom SVGs to draw (strictly 1-2 for <=30s, 2 for 31-60s, or 3-5 for >60s long-form)',
    },
    visualRationale: { type: 'STRING', description: 'Why this visual world & engine combination fit this topic mood' },
    typographyVibe: { type: 'STRING', description: 'Headline energy (e.g. "Bold Ink Stamp", "Clean Geometric Technical", "Monospace Log Contrast")' },
    sceneDirections: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          sceneIndex: { type: 'INTEGER' },
          layoutStyle: {
            type: 'STRING',
            description:
              'Visual composition: CUSTOM_SCENE (bespoke illustrated metaphor SVG), BANG_CARD (Bang Motion 3D glowing kinetic card + particles), CHARACTER_STAGE (expressive cartoon character reaction + diagram), SPLIT_VS (top Old Way vs bottom New Way), PROOF_BROWSER (browser quote card with yellow marker), or INTERACTIVE_CTA (sunburst debate close)',
          },
          visualSubject: { type: 'STRING', description: 'Exact object/scene the Illustrator Agent must draw uniquely for this beat' },
          animationStyle: { type: 'STRING', description: 'Entrance & motion rhythm (e.g. "pop-in queue packets + pulse bottleneck", "slam stamp + shake")' },
        },
        required: ['sceneIndex', 'layoutStyle', 'visualSubject', 'animationStyle'],
      },
    },
  },
  required: ['themeId', 'chosenEngine', 'recommendedVisualCount', 'visualRationale', 'typographyVibe', 'sceneDirections'],
};

export const CUSTOM_SVG_ILLUSTRATOR_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    illustrations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          slotKey: { type: 'STRING', description: 'Identifier matching the requested slot (e.g., "hook", "scene-0", "card-hero", "slide-2")' },
          conceptTitle: { type: 'STRING', description: 'Short name of the custom artwork drawn' },
          svgMarkup: {
            type: 'STRING',
            description:
              'Complete valid <svg viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg">...</svg> artwork drawn with crisp rects, circles, paths, lines, polygons, and short labels (<g class="anim-in"> / <g class="anim-pulse"> / <g class="anim-flow">). Use high contrast strokes and theme colors. NO <script>, NO <foreignObject>, NO external URLs.',
          },
        },
        required: ['slotKey', 'conceptTitle', 'svgMarkup'],
      },
    },
  },
  required: ['illustrations'],
};

export const QA_CRITIC_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    passed: { type: 'BOOLEAN' },
    diversityScore: { type: 'INTEGER', description: '1 to 10 rating for uniqueness vs recent posts' },
    hallucinationRisk: { type: 'STRING', description: 'LOW, MEDIUM, or HIGH' },
    routeBackTo: {
      type: 'STRING',
      description: 'If passed=false, exactly which agent to re-run: NONE, script_writer, art_director, custom_illustrator, or thumbnail_designer',
    },
    critique: { type: 'STRING', description: 'Concise actionable audit summary' },
  },
  required: ['passed', 'diversityScore', 'hallucinationRisk', 'routeBackTo', 'critique'],
};

export const THUMBNAIL_DESIGNER_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    stylePreset: {
      type: 'STRING',
      description:
        'Pick ONE viral cover preset strictly NOT in bannedThumbnailStyles: SUNBURST_ALERT, YELLOW_GRID_SHOCK, PLUM_DEBATE_HOOK, or VS_STAMP_SPLIT',
    },
    topLine: {
      type: 'STRING',
      description: 'Short massive punchy top line (2-3 uppercase words max, <= 18 chars, e.g. "I TAPPED" or "2 CUSTOMERS.")',
    },
    accentLine: {
      type: 'STRING',
      description: 'Giant contrasting second line (2-3 uppercase words max, <= 18 chars, e.g. "PAY 3 TIMES." or "ALERT!")',
    },
    bottomBanner: {
      type: 'STRING',
      description: 'High-curiosity question or hazard ribbon matching output language (<= 34 chars, e.g. "How much money is gone?" or "PAISA KHATRE MEIN?")',
    },
    leftStamp: { type: 'STRING', description: 'Tilted 1-2 word stamp badge (e.g. "BOOKED!" or "CRASHED")' },
    rightStamp: { type: 'STRING', description: 'Second tilted 1-2 word stamp badge (e.g. "BOOKED!" or "SAFE?")' },
    phoneTitle: { type: 'STRING', description: 'Short app header inside phone mockup (e.g. "APP A" or "MY BANK")' },
    phoneHeadline: { type: 'STRING', description: 'Big central number/metric inside phone screen (e.g. "Rs 5,000" or "503 ERROR")' },
    phoneAlert: { type: 'STRING', description: 'Short status inside phone card (e.g. "App not available" or "Waiting...")' },
  },
  required: ['stylePreset', 'topLine', 'accentLine', 'bottomBanner', 'leftStamp', 'rightStamp', 'phoneTitle', 'phoneHeadline', 'phoneAlert'],
};

export const noveltyBriefSchema = z.object({
  chosenAngle: z.string().trim().min(4).max(320),
  viewerPainPoint: z.string().trim().min(4).max(320),
  keyInsight: z.string().trim().min(4).max(360),
  avoidedTropes: z.array(z.string().trim()).max(8).default([]),
});

export const storyConceptSchema = z.object({
  everydayMetaphor: z.string().trim().min(4).max(260),
  metaphorProps: z.array(z.string().trim()).min(1).max(6),
  openingTension: z.string().trim().min(4).max(260),
  binaryDebateQuestion: z.string().trim().min(4).max(160),
});
