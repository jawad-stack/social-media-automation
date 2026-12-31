import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

const ACCENT_COLORS = {
  CYAN: '#38BDF8',
  EMERALD: '#10B981',
  VIOLET: '#A78BFA',
  AMBER: '#FBBF24',
};

function renderThemeIcon(theme, color) {
  switch (theme) {
    case 'PROBLEM_CHAOS':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      );
    case 'CODE_TERMINAL':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </svg>
      );
    case 'GROWTH_METRICS':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
          <polyline points="16 7 22 7 22 13" />
        </svg>
      );
    case 'NEURAL_NETWORK':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v4m0 12v4M2 12h4m12 0h4" />
        </svg>
      );
    case 'AUTOMATION_PIPELINE':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
        </svg>
      );
  }
}

function ProblemChaosVisual({ snippet, frame, fps }) {
  const shakeX = frame < 36 ? Math.sin(frame * 2.1) * 4.5 : Math.sin(frame * 0.4) * 1.2;
  const alerts = [
    { code: 'ERR_TIMEOUT', text: snippet || 'Manual bottleneck blocking workflow', color: '#EF4444', delay: 2 },
    { code: '502 BAD GATEWAY', text: 'Dropped task under load · retry loop', color: '#F97316', delay: 10 },
    { code: 'DEADLINE MISSED', text: '2h+ lost daily on repetitive setup', color: '#F59E0B', delay: 18 },
  ];

  return (
    <div
      style={{
        width: '100%',
        borderRadius: 24,
        background: 'linear-gradient(160deg, rgba(69,10,10,0.85), rgba(15,23,42,0.92))',
        border: '2px solid rgba(239, 68, 68, 0.6)',
        boxShadow: '0 24px 64px rgba(239, 68, 68, 0.25)',
        padding: 22,
        transform: `translateX(${shakeX}px)`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: 99,
              backgroundColor: '#EF4444',
              opacity: frame % 12 < 6 ? 1 : 0.35,
              boxShadow: '0 0 14px #EF4444',
            }}
          />
          <span style={{ fontSize: 13, fontWeight: 900, color: '#FCA5A5', letterSpacing: 1.8 }}>
            SYSTEM BOTTLENECK DETECTED
          </span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 800, color: '#EF4444', fontFamily: 'monospace' }}>
          CRITICAL
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {alerts.map((al, i) => {
          const pop = spring({
            frame: Math.max(0, frame - al.delay),
            fps,
            config: { damping: 11, stiffness: 210, mass: 0.5 },
          });
          return (
            <div
              key={al.code}
              style={{
                borderRadius: 16,
                backgroundColor: 'rgba(10, 15, 29, 0.9)',
                border: `1.5px solid ${al.color}77`,
                padding: '13px 16px',
                transform: `scale(${pop}) translateY(${(1 - pop) * 18}px)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 900, color: al.color, fontFamily: 'monospace' }}>
                  ✕ {al.code}
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#F8FAFC', marginTop: 3 }}>
                  {i === 0 ? al.text : al.text}
                </div>
              </div>
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 99,
                  backgroundColor: `${al.color}25`,
                  border: `1.5px solid ${al.color}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 15,
                  fontWeight: 900,
                  color: al.color,
                  flexShrink: 0,
                }}
              >
                !
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CodeTerminalVisual({ snippet, accent, frame, fps }) {
  const cleanLine = snippet || 'await queue.claimAtomicAndPublish(jobId);';
  const oldLine = '- await worker.processUnprotected(job);  // fragile';
  const newLines = `+ ${cleanLine}\n+ return { ok: true, idempotent: true };`;
  const charsShown = Math.min(newLines.length, Math.floor(frame * 2.8));
  const typed = newLines.slice(0, charsShown);
  const showPass = charsShown >= newLines.length - 4;
  const passPop = showPass
    ? spring({ frame: Math.max(0, frame - 28), fps, config: { damping: 12, stiffness: 210 } })
    : 0;

  return (
    <div
      style={{
        width: '100%',
        borderRadius: 24,
        backgroundColor: 'rgba(10, 15, 29, 0.95)',
        border: `2px solid ${accent}66`,
        boxShadow: `0 26px 68px rgba(0,0,0,0.72), 0 0 38px ${accent}28`,
        padding: 22,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <span style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#EF4444' }} />
          <span style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#F59E0B' }} />
          <span style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#10B981' }} />
        </div>
        <span style={{ fontSize: 12, color: '#94A3B8', fontFamily: 'monospace', fontWeight: 700 }}>
          live-diff.mjs
        </span>
      </div>

      <div
        style={{
          borderRadius: 12,
          padding: '10px 14px',
          backgroundColor: 'rgba(239, 68, 68, 0.14)',
          borderLeft: '4px solid #EF4444',
          fontFamily: '"DejaVu Sans Mono", monospace',
          fontSize: 15,
          color: '#FCA5A5',
          marginBottom: 12,
          textDecoration: frame > 14 ? 'line-through' : 'none',
          opacity: frame > 18 ? 0.55 : 1,
        }}
      >
        {oldLine}
      </div>

      <div
        style={{
          borderRadius: 12,
          padding: '14px 16px',
          backgroundColor: 'rgba(16, 185, 129, 0.11)',
          borderLeft: '4px solid #10B981',
          minHeight: 96,
        }}
      >
        <pre
          style={{
            margin: 0,
            fontFamily: '"DejaVu Sans Mono", monospace',
            fontSize: 17,
            lineHeight: 1.55,
            color: '#6EE7B7',
            whiteSpace: 'pre-wrap',
          }}
        >
          {typed}
          <span style={{ opacity: frame % 14 < 7 ? 1 : 0, color: '#FACC15' }}>|</span>
        </pre>
      </div>

      <div
        style={{
          marginTop: 16,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 16px',
          borderRadius: 999,
          backgroundColor: 'rgba(16, 185, 129, 0.2)',
          border: '1.5px solid #10B981',
          color: '#34D399',
          fontSize: 13,
          fontWeight: 900,
          transform: `scale(${passPop})`,
        }}
      >
        ✓ DEPLOYED & VERIFIED
      </div>
    </div>
  );
}

function NeuralNetworkVisual({ snippet, accent, frame, fps }) {
  const pulse = 1 + Math.sin(frame / 7) * 0.1;
  const dashOffset = -(frame * 3.8);
  const p1 = (frame % 40) / 40;
  const p2 = ((frame + 20) % 40) / 40;

  return (
    <div
      style={{
        width: '100%',
        borderRadius: 24,
        backgroundColor: 'rgba(10, 15, 29, 0.92)',
        border: `2px solid ${accent}55`,
        boxShadow: `0 24px 60px rgba(0,0,0,0.6), 0 0 36px ${accent}20`,
        padding: 20,
      }}
    >
      <svg viewBox="0 0 600 280" width="100%" height="240">
        <path
          d="M 90 80 Q 210 40 300 140 T 510 85"
          fill="none"
          stroke={accent}
          strokeWidth="4"
          strokeDasharray="10 8"
          strokeDashoffset={dashOffset}
          opacity="0.75"
        />
        <path
          d="M 90 205 Q 210 235 300 140 T 510 195"
          fill="none"
          stroke="#10B981"
          strokeWidth="4"
          strokeDasharray="10 8"
          strokeDashoffset={-dashOffset}
          opacity="0.75"
        />
        <circle
          cx={90 + p1 * 420}
          cy={80 + Math.sin(p1 * Math.PI) * 55}
          r="9"
          fill="#FACC15"
        />
        <circle
          cx={90 + p2 * 420}
          cy={205 - Math.sin(p2 * Math.PI) * 55}
          r="9"
          fill="#38BDF8"
        />
        {[
          { x: 90, y: 80, label: 'EVENT', c: accent },
          { x: 90, y: 205, label: 'CONTEXT', c: '#A78BFA' },
          { x: 300, y: 140, label: 'AI CORE', c: '#FACC15', main: true },
          { x: 510, y: 85, label: 'OUTPUT', c: '#10B981' },
          { x: 510, y: 195, label: 'SYNC', c: '#38BDF8' },
        ].map((n, i) => {
          const pop = spring({
            frame: Math.max(0, frame - i * 5),
            fps,
            config: { damping: 12, stiffness: 190 },
          });
          return (
            <g
              key={n.label}
              transform={`translate(${n.x}, ${n.y}) scale(${pop * (n.main ? pulse : 1)})`}
            >
              <circle
                r={n.main ? 44 : 32}
                fill="#0F172A"
                stroke={n.c}
                strokeWidth={n.main ? 5 : 3.5}
              />
              <text
                y="5"
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize={n.main ? 14 : 11}
                fontWeight="900"
                fontFamily="sans-serif"
              >
                {n.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div
        style={{
          marginTop: 6,
          textAlign: 'center',
          fontSize: 15,
          fontWeight: 800,
          color: accent,
          fontFamily: 'monospace',
        }}
      >
        {snippet || 'Real-Time Intelligence Routing'}
      </div>
    </div>
  );
}

function MetricsCounterVisual({ snippet, accent, frame, fps }) {
  const manualPct = Math.round(interpolate(frame, [0, 50], [8, 28], { extrapolateRight: 'clamp' }));
  const autoPct = Math.round(interpolate(frame, [4, 38], [15, 100], { extrapolateRight: 'clamp' }));
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 170 } });

  return (
    <div
      style={{
        width: '100%',
        borderRadius: 24,
        backgroundColor: 'rgba(10, 15, 29, 0.94)',
        border: `2px solid ${accent}55`,
        padding: 22,
        transform: `scale(${pop})`,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 900, color: '#94A3B8', letterSpacing: 1.8, marginBottom: 16 }}>
        LIVE WORKFLOW COMPARISON
      </div>

      {/* BEFORE (Slow) */}
      <div style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: '#FCA5A5' }}>BEFORE · Manual Effort</span>
          <span style={{ fontSize: 14, fontWeight: 900, color: '#EF4444' }}>{manualPct}%</span>
        </div>
        <div style={{ height: 18, borderRadius: 99, backgroundColor: '#1E293B', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${manualPct}%`,
              borderRadius: 99,
              background: 'linear-gradient(90deg, #991B1B, #EF4444)',
            }}
          />
        </div>
      </div>

      {/* AFTER (Fast) */}
      <div style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: '#6EE7B7' }}>AFTER · Automated System</span>
          <span style={{ fontSize: 15, fontWeight: 900, color: '#10B981' }}>{autoPct}%</span>
        </div>
        <div style={{ height: 22, borderRadius: 99, backgroundColor: '#1E293B', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${autoPct}%`,
              borderRadius: 99,
              background: `linear-gradient(90deg, #059669, ${accent}, #34D399)`,
              boxShadow: '0 0 18px rgba(16, 185, 129, 0.55)',
            }}
          />
        </div>
      </div>

      <svg viewBox="0 0 500 90" width="100%" height="78">
        <polyline
          points="10,78 120,66 230,52 340,28 488,10"
          fill="none"
          stroke="#10B981"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="600"
          strokeDashoffset={interpolate(frame, [0, 36], [600, 0], { extrapolateRight: 'clamp' })}
        />
      </svg>

      {snippet && (
        <div style={{ marginTop: 8, textAlign: 'center', fontSize: 15, color: accent, fontWeight: 800 }}>
          {snippet}
        </div>
      )}
    </div>
  );
}

function AutomationGridVisual({ snippet, accent, frame, fps }) {
  const nodes = ['TRIGGER', 'ENRICH', 'GENERATE', 'VALIDATE', 'SCHEDULE', 'PUBLISH'];
  return (
    <div
      style={{
        width: '100%',
        borderRadius: 24,
        backgroundColor: 'rgba(10, 15, 29, 0.94)',
        border: `2px solid ${accent}55`,
        padding: 20,
      }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
        {nodes.map((label, idx) => {
          const activated = frame >= idx * 7 + 6;
          const pop = spring({
            frame: Math.max(0, frame - idx * 5),
            fps,
            config: { damping: 12, stiffness: 200 },
          });
          return (
            <div
              key={label}
              style={{
                borderRadius: 16,
                padding: '16px 14px',
                backgroundColor: activated ? 'rgba(16, 185, 129, 0.16)' : 'rgba(30, 41, 59, 0.65)',
                border: `2px solid ${activated ? '#10B981' : '#334155'}`,
                transform: `scale(${pop})`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 900, color: '#F8FAFC' }}>{label}</span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 900,
                  color: activated ? '#34D399' : '#FBBF24',
                }}
              >
                {activated ? '✓ READY' : '...'}
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 14, textAlign: 'center', fontSize: 15, fontWeight: 800, color: accent }}>
        {snippet || 'Autonomous Pipeline Running'}
      </div>
    </div>
  );
}

function PipelineFlowVisual({ snippet, accent, frame, fps }) {
  const layers = [
    { tag: 'SOURCE', name: 'Event & Context Ingest', color: accent },
    { tag: 'LOGIC', name: snippet || 'Smart Processing Engine', color: '#FACC15' },
    { tag: 'OUTPUT', name: 'Verified Live Delivery', color: '#10B981' },
  ];

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {layers.map((layer, i) => {
        const pop = spring({
          frame: Math.max(0, frame - i * 8),
          fps,
          config: { damping: 12, stiffness: 195 },
        });
        return (
          <div
            key={layer.tag}
            style={{
              borderRadius: 20,
              backgroundColor: 'rgba(10, 15, 29, 0.94)',
              border: `2px solid ${layer.color}88`,
              boxShadow: `0 14px 36px rgba(0,0,0,0.5), 0 0 24px ${layer.color}18`,
              padding: '18px 20px',
              transform: `scale(${pop}) translateY(${(1 - pop) * 24}px)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 900, color: layer.color, letterSpacing: 1.8 }}>
                {layer.tag}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#F8FAFC', marginTop: 4 }}>
                {layer.name}
              </div>
            </div>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: `${layer.color}22`,
                border: `1.5px solid ${layer.color}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                fontWeight: 900,
                color: layer.color,
              }}
            >
              {i === 2 ? '✓' : '↓'}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SpotlightHeroVisual({ snippet, accent, frame, isOutro, brandName }) {
  const pulse = 1 + Math.sin(frame / 10) * 0.04;
  if (isOutro) {
    return (
      <div
        style={{
          width: '100%',
          borderRadius: 26,
          background: 'linear-gradient(155deg, rgba(16,185,129,0.16), rgba(15,23,42,0.95))',
          border: '2px solid rgba(16, 185, 129, 0.55)',
          padding: '30px 24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            margin: '0 auto 14px',
            width: 72,
            height: 72,
            borderRadius: 999,
            backgroundColor: '#10B98128',
            border: '3px solid #10B981',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 26,
            fontWeight: 900,
            color: '#F8FAFC',
            transform: `scale(${pulse})`,
            boxShadow: '0 0 28px rgba(16,185,129,0.45)',
          }}
        >
          {(brandName || 'JI')
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0])
            .join('')
            .toUpperCase()}
        </div>
        <div style={{ fontSize: 22, fontWeight: 900, color: '#F8FAFC' }}>{brandName}</div>
        <div
          style={{
            marginTop: 18,
            display: 'inline-block',
            padding: '12px 28px',
            borderRadius: 999,
            backgroundColor: '#10B981',
            color: '#022C22',
            fontSize: 15,
            fontWeight: 900,
            letterSpacing: 1.2,
          }}
        >
          SAVE & FOLLOW FOR MORE
        </div>
      </div>
    );
  }

  const pills = ['LIVE WORKFLOW', 'ZERO FLUFF', 'REAL SYSTEMS'];
  const likeCount = Math.round(interpolate(frame, [0, 50], [84, 142], { extrapolateRight: 'clamp' }));
  const tapScale = interpolate(Math.sin(frame / 7), [-1, 1], [0.96, 1.07]);
  return (
    <div style={{ width: '100%', textAlign: 'center', padding: '10px 4px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
        {pills.map((pill, i) => {
          const floatY = Math.sin((frame + i * 12) / 11) * 7;
          return (
            <span
              key={pill}
              style={{
                padding: '10px 18px',
                borderRadius: 999,
                backgroundColor: i === 0 ? `${accent}26` : 'rgba(15, 23, 42, 0.88)',
                border: `2px solid ${i === 0 ? accent : '#334155'}`,
                color: i === 0 ? accent : '#E2E8F0',
                fontSize: 13,
                fontWeight: 900,
                letterSpacing: 1.2,
                transform: `translateY(${floatY}px)`,
              }}
            >
              {pill}
            </span>
          );
        })}
      </div>
      <div
        style={{
          marginTop: 18,
          borderRadius: 20,
          backgroundColor: 'rgba(10, 16, 30, 0.88)',
          border: `1.5px solid ${accent}44`,
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 14,
          fontWeight: 800,
          color: '#CBD5E1',
        }}
      >
        <span>♥ {likeCount} reactions</span>
        <span>💬 24 comments</span>
        <span
          style={{
            padding: '6px 14px',
            borderRadius: 999,
            backgroundColor: 'rgba(16, 185, 129, 0.2)',
            border: '1px solid #10B981',
            color: '#34D399',
            transform: `scale(${tapScale})`,
          }}
        >
          ⚡ Watch Next
        </span>
      </div>
      {snippet && (
        <div
          style={{
            marginTop: 14,
            fontSize: 13,
            fontWeight: 800,
            color: '#94A3B8',
            letterSpacing: 1.6,
            textTransform: 'uppercase',
          }}
        >
          {snippet}
        </div>
      )}
    </div>
  );
}

/**
 * Full-canvas animated motion stage designed to feel like a living video story rather than static slides.
 */
export const SceneStage = ({ segment, brandName = 'Jawad Iqbal', isLandscape = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const accent = ACCENT_COLORS[segment.visualAccent] || '#38BDF8';
  const enter = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 195, mass: 0.65 },
  });

  const scale = interpolate(enter, [0, 1], [0.9, 1]);
  const translateY = interpolate(enter, [0, 1], [44, 0]);
  const tiltX = Math.sin(frame / 28) * 1.8;
  const tiltY = Math.cos(frame / 34) * 2.5;

  const words = String(segment.headline || '').split(/\s+/);
  const hlLower = String(segment.highlightPhrase || '').toLowerCase();

  const renderVisualModule = () => {
    switch (segment.visualTheme) {
      case 'PROBLEM_CHAOS':
        return <ProblemChaosVisual snippet={segment.visualCodeOrStat} frame={frame} fps={fps} />;
      case 'CODE_TERMINAL':
        return <CodeTerminalVisual snippet={segment.visualCodeOrStat} accent={accent} frame={frame} fps={fps} />;
      case 'NEURAL_NETWORK':
        return <NeuralNetworkVisual snippet={segment.visualCodeOrStat} accent={accent} frame={frame} fps={fps} />;
      case 'GROWTH_METRICS':
        return <MetricsCounterVisual snippet={segment.visualCodeOrStat} accent={accent} frame={frame} fps={fps} />;
      case 'AUTOMATION_PIPELINE':
        return <AutomationGridVisual snippet={segment.visualCodeOrStat} accent={accent} frame={frame} fps={fps} />;
      case 'ARCHITECTURE_FLOW':
        return <PipelineFlowVisual snippet={segment.visualCodeOrStat} accent={accent} frame={frame} fps={fps} />;
      default:
        return (
          <SpotlightHeroVisual
            snippet={segment.visualCodeOrStat}
            accent={accent}
            frame={frame}
            isOutro={segment.frameType === 'outro'}
            brandName={brandName}
          />
        );
    }
  };

  if (isLandscape) {
    return (
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          top: 96,
          bottom: 118,
          transform: `perspective(950px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateY(${translateY}px) scale(${scale})`,
          transformStyle: 'preserve-3d',
          display: 'grid',
          gridTemplateColumns: '1fr 1.15fr',
          alignItems: 'center',
          gap: 36,
        }}
      >
        <div style={{ textAlign: 'left', padding: '0 8px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 14px',
              borderRadius: 999,
              backgroundColor: `${accent}22`,
              border: `1px solid ${accent}77`,
              color: accent,
              fontSize: 12,
              fontWeight: 900,
              letterSpacing: 1.8,
              textTransform: 'uppercase',
              marginBottom: 12,
            }}
          >
            {renderThemeIcon(segment.visualTheme, accent)}
            <span>{segment.badge}</span>
          </div>

          <h1
            style={{
              margin: 0,
              fontFamily: 'Inter, "DejaVu Sans", Arial, sans-serif',
              fontSize: segment.frameType === 'cover' ? 48 : 40,
              fontWeight: 900,
              lineHeight: 1.12,
              color: '#F8FAFC',
              textShadow: '0 6px 24px rgba(0,0,0,0.85)',
            }}
          >
            {words.map((word, idx) => {
              const clean = word.toLowerCase().replace(/[^a-z0-9]/g, '');
              const isHighlighted = hlLower && clean && hlLower.includes(clean);
              return (
                <span key={idx} style={{ color: isHighlighted ? accent : '#F8FAFC' }}>
                  {word}{' '}
                </span>
              );
            })}
          </h1>

          {segment.keyPoint && (
            <div
              style={{
                marginTop: 12,
                fontSize: 19,
                fontWeight: 600,
                color: '#CBD5E1',
                textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                lineHeight: 1.4,
              }}
            >
              {segment.keyPoint}
            </div>
          )}

          <div
            style={{
              marginTop: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: 6,
              height: 28,
            }}
          >
            {Array.from({ length: 18 }).map((_, i) => {
              const wave = Math.abs(Math.sin(frame / 4.0 + i * 0.65));
              const h = Math.round(6 + wave * 20);
              return (
                <div
                  key={i}
                  style={{
                    width: 5,
                    height: h,
                    borderRadius: 99,
                    backgroundColor: i % 3 === 0 ? '#10B981' : accent,
                    opacity: 0.72,
                  }}
                />
              );
            })}
          </div>
        </div>

        <div>{renderVisualModule()}</div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: 32,
        right: 32,
        top: 148,
        transform: `perspective(950px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateY(${translateY}px) scale(${scale})`,
        transformStyle: 'preserve-3d',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      {/* Minimal Kinetic Headline (No presentation slide card/paragraph) */}
      <div style={{ textAlign: 'center', padding: '0 8px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 14px',
            borderRadius: 999,
            backgroundColor: `${accent}22`,
            border: `1px solid ${accent}77`,
            color: accent,
            fontSize: 12,
            fontWeight: 900,
            letterSpacing: 1.8,
            textTransform: 'uppercase',
            marginBottom: 10,
          }}
        >
          {renderThemeIcon(segment.visualTheme, accent)}
          <span>{segment.badge}</span>
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: 'Inter, "DejaVu Sans", Arial, sans-serif',
            fontSize: segment.frameType === 'cover' ? 46 : 38,
            fontWeight: 900,
            lineHeight: 1.12,
            color: '#F8FAFC',
            textShadow: '0 6px 24px rgba(0,0,0,0.85)',
          }}
        >
          {words.map((word, idx) => {
            const clean = word.toLowerCase().replace(/[^a-z0-9]/g, '');
            const isHighlighted = hlLower && clean && hlLower.includes(clean);
            return (
              <span key={idx} style={{ color: isHighlighted ? accent : '#F8FAFC' }}>
                {word}{' '}
              </span>
            );
          })}
        </h1>

        {segment.keyPoint && (
          <div
            style={{
              marginTop: 8,
              fontSize: 17,
              fontWeight: 600,
              color: '#CBD5E1',
              textShadow: '0 2px 10px rgba(0,0,0,0.9)',
            }}
          >
            {segment.keyPoint}
          </div>
        )}
      </div>

      {/* Main Relatable Animated Scene Visual */}
      {renderVisualModule()}

      {/* Dynamic Rhythm Audio Waveform */}
      <div
        style={{
          marginTop: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          height: 30,
        }}
      >
        {Array.from({ length: 18 }).map((_, i) => {
          const wave = Math.abs(Math.sin(frame / 4.0 + i * 0.65));
          const h = Math.round(6 + wave * 22);
          return (
            <div
              key={i}
              style={{
                width: 5,
                height: h,
                borderRadius: 99,
                backgroundColor: i % 3 === 0 ? '#10B981' : accent,
                opacity: 0.72,
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
