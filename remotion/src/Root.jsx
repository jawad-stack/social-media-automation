import React from 'react';
import { Composition } from 'remotion';
import { ReelComposition } from './ReelComposition.jsx';

export const FPS = 30;
export const REEL_WIDTH = 720;
export const REEL_HEIGHT = 1280;
export const WIDE_WIDTH = 1280;
export const WIDE_HEIGHT = 720;

const DEFAULT_PROPS = {
  brandName: 'Jawad Iqbal',
  brandSubtitle: 'Senior Full-Stack & AI Engineer',
  brandType: 'PERSONAL',
  eyebrow: 'AI ENGINEERING',
  videoTitle: 'Why Most AI Agents Break in Production',
  highlightPhrase: 'Break in Production',
  subtitle: 'Three reliability rules every team needs.',
  outroCta: 'Follow for practical AI systems',
  audioAssets: {
    bgmUrl: '',
    whooshUrl: '',
    popUrl: '',
  },
  segments: [
    {
      frameType: 'cover',
      badge: 'AI ENGINEERING',
      headline: 'Why Most AI Agents Break in Production',
      highlightPhrase: 'Break in Production',
      keyPoint: 'Three reliability rules every team needs.',
      visualTheme: 'SPOTLIGHT_CARD',
      visualAccent: 'CYAN',
      visualCodeOrStat: '3 Production Rules',
      durationSec: 3.2,
      audioUrl: '',
      wordTimings: [
        { word: 'Why', startMs: 100, endMs: 280 },
        { word: 'most', startMs: 280, endMs: 520 },
        { word: 'AI', startMs: 520, endMs: 780 },
        { word: 'agents', startMs: 780, endMs: 1120 },
        { word: 'break', startMs: 1120, endMs: 1450 },
        { word: 'in', startMs: 1450, endMs: 1620 },
        { word: 'production', startMs: 1620, endMs: 2200 },
      ],
    },
    {
      frameType: 'scene',
      badge: 'STEP 01',
      headline: 'Lock Every Background Job',
      highlightPhrase: 'Lock Every',
      keyPoint: 'Atomic database claims prevent duplicate runs under load.',
      visualTheme: 'CODE_TERMINAL',
      visualAccent: 'EMERALD',
      visualCodeOrStat: 'await db.claimJob(id);',
      durationSec: 3.6,
      audioUrl: '',
      wordTimings: [
        { word: 'Lock', startMs: 100, endMs: 360 },
        { word: 'every', startMs: 360, endMs: 650 },
        { word: 'background', startMs: 650, endMs: 1100 },
        { word: 'job', startMs: 1100, endMs: 1400 },
        { word: 'atomically', startMs: 1400, endMs: 2050 },
      ],
    },
  ],
};

export const RemotionRoot = () => {
  return (
    <Composition
      id="ShortReel"
      component={ReelComposition}
      width={REEL_WIDTH}
      height={REEL_HEIGHT}
      fps={FPS}
      durationInFrames={210}
      defaultProps={DEFAULT_PROPS}
      calculateMetadata={({ props }) => {
        const segments = props?.segments || [];
        const isLandscape = props?.aspectRatio === '16:9';
        const totalFrames = segments.reduce(
          (sum, seg) => sum + Math.max(45, Math.round((seg.durationSec || 3.2) * FPS)),
          0
        );
        return {
          durationInFrames: Math.max(90, totalFrames),
          fps: FPS,
          width: isLandscape ? WIDE_WIDTH : REEL_WIDTH,
          height: isLandscape ? WIDE_HEIGHT : REEL_HEIGHT,
        };
      }}
    />
  );
};
