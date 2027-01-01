import React from 'react';
import { AbsoluteFill, Audio, Sequence, useVideoConfig } from 'remotion';
import { AnimatedBackdrop } from './components/AnimatedBackdrop.jsx';
import { KaraokeCaptions } from './components/KaraokeCaptions.jsx';
import { SceneStage } from './components/SceneStage.jsx';

const ACCENT_HEX = {
  CYAN: '#38BDF8',
  EMERALD: '#10B981',
  VIOLET: '#A78BFA',
  AMBER: '#FBBF24',
};

function CreatorWatermark({ brandName, brandSubtitle, isLandscape = false }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: isLandscape ? 30 : 96,
        left: isLandscape ? 48 : 64,
        right: isLandscape ? 48 : 64,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 45,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '6px 14px 6px 8px',
          borderRadius: 999,
          backgroundColor: 'rgba(15, 23, 42, 0.72)',
          border: '1px solid rgba(148, 163, 184, 0.2)',
        }}
      >
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 999,
            backgroundColor: '#10B98128',
            border: '1.5px solid #10B981',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            fontWeight: 800,
            color: '#F8FAFC',
          }}
        >
          {(brandName || 'JI')
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0])
            .join('')
            .toUpperCase()}
        </div>
        <div>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#F8FAFC', lineHeight: 1.1 }}>
            {brandName}
          </div>
          <div style={{ fontSize: 11, color: '#94A3B8', lineHeight: 1.1 }}>
            {String(brandSubtitle || '').slice(0, 34)}
          </div>
        </div>
      </div>
    </div>
  );
}

export const ReelComposition = ({
  brandName = 'Jawad Iqbal',
  brandSubtitle = 'Senior Full-Stack & AI Engineer',
  segments = [],
  audioAssets = {},
}) => {
  const { fps, width, height } = useVideoConfig();
  const isLandscape = width > height;

  let cursorFrame = 0;
  const scheduled = segments.map((seg, idx) => {
    const durationInFrames = Math.max(45, Math.round((seg.durationSec || 3.2) * fps));
    const from = cursorFrame;
    cursorFrame += durationInFrames;
    return { seg, idx, from, durationInFrames };
  });

  return (
    <AbsoluteFill style={{ backgroundColor: '#040814', fontFamily: 'Inter, "DejaVu Sans", sans-serif' }}>
      {/* Continuous subtle synthwave backing bed ducked underneath voiceover */}
      {audioAssets.bgmUrl && <Audio src={audioAssets.bgmUrl} volume={0.14} loop />}

      {scheduled.map(({ seg, idx, from, durationInFrames }) => {
        const accentHex = ACCENT_HEX[seg.visualAccent] || '#38BDF8';
        return (
          <Sequence key={idx} from={from} durationInFrames={durationInFrames}>
            <AnimatedBackdrop accent={seg.visualAccent || 'CYAN'} />

            <CreatorWatermark brandName={brandName} brandSubtitle={brandSubtitle} isLandscape={isLandscape} />

            <SceneStage segment={seg} brandName={brandName} isLandscape={isLandscape} />

            <KaraokeCaptions
              wordTimings={seg.wordTimings}
              accentColor={accentHex}
              isLandscape={isLandscape}
            />

            {/* Spoken EdgeTTS narration */}
            {seg.audioUrl && <Audio src={seg.audioUrl} volume={1.0} />}

            {/* Crisp transition & pop SFX */}
            {idx > 0 && audioAssets.whooshUrl && <Audio src={audioAssets.whooshUrl} volume={0.35} />}
            {audioAssets.popUrl && (
              <Sequence from={5} durationInFrames={15}>
                <Audio src={audioAssets.popUrl} volume={0.22} />
              </Sequence>
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
