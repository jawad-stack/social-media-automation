import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

const ACCENT_HEX = {
  CYAN: '#38BDF8',
  EMERALD: '#10B981',
  VIOLET: '#A78BFA',
  AMBER: '#FBBF24',
};

const PARTICLES = Array.from({ length: 34 }, (_, idx) => ({
  baseX: ((idx * 173) % 690) + 15,
  baseY: ((idx * 251) % 1240) + 20,
  vx: ((idx % 7) - 3) * 0.48,
  vy: 0.65 + (idx % 6) * 0.35,
  r: 3.0 + (idx % 4) * 1.3,
  phase: idx * 0.77,
  color: idx % 3 === 0 ? '#10B981' : idx % 3 === 1 ? '#38BDF8' : '#FACC15',
}));

export const AnimatedBackdrop = ({ accent = 'CYAN' }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const primary = ACCENT_HEX[accent] || '#38BDF8';

  const orb1X = 18 + Math.sin(frame / 36) * 15;
  const orb1Y = 22 + Math.cos(frame / 32) * 9;
  const orb2X = 80 - Math.sin(frame / 34) * 17;
  const orb2Y = 72 + Math.cos(frame / 38) * 10;
  const gridOffset = (frame * 2.6) % 72;
  const pulse = interpolate(Math.sin(frame / 18), [-1, 1], [0.55, 0.92]);
  const progress = Math.min(1, frame / Math.max(1, durationInFrames));

  const points = PARTICLES.map((p) => {
    const x = (((p.baseX + frame * p.vx + Math.sin(frame / 22 + p.phase) * 24) % 720) + 720) % 720;
    const y = (((p.baseY - frame * p.vy) % 1280) + 1280) % 1280;
    return { ...p, x, y };
  });

  const links = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const dist = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
      if (dist < 145) {
        links.push({
          x1: points[i].x,
          y1: points[i].y,
          x2: points[j].x,
          y2: points[j].y,
          opacity: ((1 - dist / 145) * 0.46).toFixed(2),
        });
      }
    }
  }

  return (
    <AbsoluteFill style={{ backgroundColor: '#040814', overflow: 'hidden' }}>
      {/* Dynamic dual neon spotlights */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `
            radial-gradient(circle at ${orb1X}% ${orb1Y}%, ${primary}3B 0%, transparent 48%),
            radial-gradient(circle at ${orb2X}% ${orb2Y}%, #10B9812A 0%, transparent 45%),
            radial-gradient(circle at 50% 45%, #1E1B4B55 0%, #040814 75%)
          `,
        }}
      />

      {/* Subtle 3D perspective scrolling floor grid */}
      <div
        style={{
          position: 'absolute',
          left: '-25%',
          right: '-25%',
          bottom: '-8%',
          height: '46%',
          transform: 'perspective(560px) rotateX(64deg)',
          backgroundImage: `
            linear-gradient(to right, rgba(56, 189, 248, 0.16) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(56, 189, 248, 0.16) 1px, transparent 1px)
          `,
          backgroundSize: '72px 72px',
          backgroundPosition: `0px ${gridOffset}px`,
          maskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 45%, black 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 45%, black 100%)',
        }}
      />

      {/* Interactive moving particle constellation + glowing edges */}
      <svg
        viewBox="0 0 720 1280"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        {links.map((l, idx) => (
          <line
            key={`l-${idx}`}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke={primary}
            strokeWidth="1.4"
            strokeOpacity={l.opacity}
          />
        ))}
        {points.map((pt, idx) => (
          <circle
            key={`p-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={pt.r}
            fill={pt.color}
            fillOpacity={pulse * (idx % 2 === 0 ? 1 : 0.72)}
          />
        ))}
      </svg>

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
