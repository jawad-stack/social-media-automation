import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

const WORDS_PER_WINDOW = 4;

/**
 * Word-by-word kinetic karaoke captions synced directly to MsEdgeTTS millisecond WordBoundary events.
 */
export const KaraokeCaptions = ({
  wordTimings = [],
  accentColor = '#38BDF8',
  isLandscape = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentMs = (frame / fps) * 1000;

  if (!Array.isArray(wordTimings) || wordTimings.length === 0) {
    return null;
  }

  let activeIdx = wordTimings.findIndex(
    (w) => currentMs >= w.startMs && currentMs <= w.endMs + 140
  );
  if (activeIdx === -1) {
    for (let i = wordTimings.length - 1; i >= 0; i -= 1) {
      if (currentMs >= wordTimings[i].startMs) {
        activeIdx = i;
        break;
      }
    }
  }
  if (activeIdx === -1) activeIdx = 0;

  const chunkIndex = Math.floor(activeIdx / WORDS_PER_WINDOW);
  const start = chunkIndex * WORDS_PER_WINDOW;
  const visibleWords = wordTimings.slice(start, start + WORDS_PER_WINDOW);

  const chunkEnterFrame = Math.floor(((visibleWords[0]?.startMs || 0) / 1000) * fps);
  const chunkPop = spring({
    frame: Math.max(0, frame - chunkEnterFrame),
    fps,
    config: { damping: 14, stiffness: 210, mass: 0.5 },
  });
  const chunkScale = interpolate(chunkPop, [0, 1], [0.9, 1.0]);

  return (
    <div
      style={{
        position: 'absolute',
        left: isLandscape ? 90 : 64,
        right: isLandscape ? 90 : 64,
        bottom: isLandscape ? 36 : 245,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: '8px 12px',
        transform: `scale(${chunkScale})`,
        zIndex: 40,
      }}
    >
      {visibleWords.map((item, localIdx) => {
        const globalIdx = start + localIdx;
        const isActive = globalIdx === activeIdx;
        const isPast = globalIdx < activeIdx;

        const wordFrameStart = Math.floor((item.startMs / 1000) * fps);
        const wordPop = isActive
          ? spring({
              frame: Math.max(0, frame - wordFrameStart),
              fps,
              config: { damping: 12, stiffness: 260, mass: 0.4 },
            })
          : 0;

        const scale = isActive ? interpolate(wordPop, [0, 1], [1.0, 1.15]) : 1;

        return (
          <span
            key={`${globalIdx}-${item.word}`}
            style={{
              display: 'inline-block',
              padding: isActive ? '4px 12px' : '4px 6px',
              borderRadius: 12,
              backgroundColor: isActive ? 'rgba(250, 204, 21, 0.96)' : 'rgba(2, 6, 23, 0.72)',
              color: isActive ? '#020617' : isPast ? '#E2E8F0' : '#FFFFFF',
              fontFamily: 'Inter, "DejaVu Sans", Arial, sans-serif',
              fontWeight: 900,
              fontSize: isLandscape ? 30 : 31,
              lineHeight: 1.15,
              letterSpacing: '-0.02em',
              textTransform: 'uppercase',
              transform: `scale(${scale})`,
              boxShadow: isActive
                ? `0 8px 26px rgba(250, 204, 21, 0.45), 0 4px 12px rgba(0,0,0,0.9)`
                : '0 4px 14px rgba(0,0,0,0.85)',
              border: isActive ? '2px solid #FEF08A' : `1px solid ${accentColor}22`,
              transition: 'background-color 60ms linear',
            }}
          >
            {item.word}
          </span>
        );
      })}
    </div>
  );
};
