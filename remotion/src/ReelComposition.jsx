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

function TopHud({ brandName, brandSubtitle, activeIndex, totalSteps, activeAccent }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 36,
        left: 34,
        right: 34,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        zIndex: 45,
      }}
    >
      {/* Segmented progress bar */}
      <div style={{ display: 'flex', gap: 6 }}>
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              height: 5,
              borderRadius: 999,
              backgroundColor: i <= activeIndex ? activeAccent : 'rgba(148, 163, 184, 0.25)',
              boxShadow: i === activeIndex ? `0 0 10px ${activeAccent}` : 'none',
            }}
          />
        ))}
      </div>

      {/* Brand author header pill */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '6px 14px 6px 8px',
            borderRadius: 999,
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(148, 163, 184, 0.22)',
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

        <div
          style={{
            fontSize: 13,
            fontWeight: 800,
            color: activeAccent,
            fontFamily: 'monospace',
            padding: '6px 12px',
            borderRadius: 999,
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            border: `1px solid ${activeAccent}44`,
          }}
        >
          {String(activeIndex + 1).padStart(2, '0')} / {String(totalSteps).padStart(2, '0')}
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
  const { fps } = useVideoConfig();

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

            <TopHud
              brandName={brandName}
              brandSubtitle={brandSubtitle}
              activeIndex={idx}
              totalSteps={segments.length}
              activeAccent={accentHex}
            />

            <SceneStage segment={seg} />

            <KaraokeCaptions wordTimings={seg.wordTimings} accentColor={accentHex} />

            {/* Spoken EdgeTTS narration */}
            {seg.audioUrl && <Audio src={seg.audioUrl} volume={1.0} />}

            {/* Crisp transition & pop SFX */}
            {idx > 0 && audioAssets.whooshUrl && <Audio src={audioAssets.whooshUrl} volume={0.35} />}
            {audioAssets.popUrl && (
              <Sequence from={6} durationInFrames={15}>
                <Audio src={audioAssets.popUrl} volume={0.22} />
              </Sequence>
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
