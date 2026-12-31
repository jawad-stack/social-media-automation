import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

const ACCENT_HEX = {
  CYAN: '#38BDF8',
  EMERALD: '#10B981',
  VIOLET: '#A78BFA',
  AMBER: '#FBBF24',
};

export const AnimatedBackdrop = ({ accent = 'CYAN' }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const primary = ACCENT_HEX[accent] || '#38BDF8';

  const orb1X = 18 + Math.sin(frame / 42) * 14;
  const orb1Y = 22 + Math.cos(frame / 36) * 8;
  const orb2X = 80 - Math.sin(frame / 38) * 16;
  const orb2Y = 72 + Math.cos(frame / 44) * 9;
  const gridOffset = (frame * 2.4) % 72;
  const pulse = interpolate(Math.sin(frame / 20), [-1, 1], [0.22, 0.4]);
  const progress = Math.min(1, frame / Math.max(1, durationInFrames));

  return (
    <AbsoluteFill style={{ backgroundColor: '#040814', overflow: 'hidden' }}>
      {/* Dynamic dual neon spotlights */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `
            radial-gradient(circle at ${orb1X}% ${orb1Y}%, ${primary}38 0%, transparent 48%),
            radial-gradient(circle at ${orb2X}% ${orb2Y}%, #10B98126 0%, transparent 45%),
            radial-gradient(circle at 50% 45%, #1E1B4B55 0%, #040814 75%)
          `,
        }}
      />

      {/* Subtle 3D perspective scrolling cyberpunk floor grid */}
      <div
        style={{
          position: 'absolute',
          left: '-25%',
          right: '-25%',
          bottom: '-8%',
          height: '46%',
          transform: 'perspective(560px) rotateX(64deg)',
          backgroundImage: `
            linear-gradient(to right, rgba(56, 189, 248, 0.14) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(56, 189, 248, 0.14) 1px, transparent 1px)
          `,
          backgroundSize: '72px 72px',
          backgroundPosition: `0px ${gridOffset}px`,
          maskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 45%, black 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 45%, black 100%)',
        }}
      />

      {/* Floating ambient star particles */}
      {Array.from({ length: 12 }).map((_, idx) => {
        const left = ((idx * 79) % 88) + 6;
        const baseTop = ((idx * 137) % 75) + 8;
        const yShift = ((frame * (0.45 + (idx % 4) * 0.15) + idx * 40) % 120) - 60;
        const size = 3 + (idx % 3) * 2;
        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${left}%`,
              top: `${baseTop}%`,
              width: size,
              height: size,
              borderRadius: '999px',
              backgroundColor: idx % 2 === 0 ? primary : '#10B981',
              opacity: pulse * (idx % 2 === 0 ? 1 : 0.75),
              transform: `translateY(${yShift}px)`,
              boxShadow: `0 0 12px ${primary}`,
            }}
          />
        );
      })}

      {/* Smooth live progress ribbon at bottom edge */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 6,
          width: `${Math.round(progress * 1000) / 10}%`,
          background: `linear-gradient(90deg, #10B981, ${primary}, #FACC15)`,
          boxShadow: `0 0 16px ${primary}`,
          zIndex: 50,
        }}
      />
    </AbsoluteFill>
  );
};
