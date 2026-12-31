import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

const ACCENT_COLORS = {
  CYAN: '#38BDF8',
  EMERALD: '#10B981',
  VIOLET: '#A78BFA',
  AMBER: '#FBBF24',
};

function CodeTerminalVisual({ snippet, accent, frame, fps }) {
  const clean = snippet || 'await worker.lockAndPublish(jobId);';
  const lines = [
    'import { queue, lock } from "./engine";',
    clean,
    'return { status: "VERIFIED_OK", ms: 42 };',
  ];
  const fullText = lines.join('\n');
  const charsShown = Math.min(fullText.length, Math.floor(frame * 1.9));
  const typed = fullText.slice(0, charsShown);
  const showPass = charsShown >= fullText.length - 4;
  const passPop = showPass
    ? spring({ frame: Math.max(0, frame - 36), fps, config: { damping: 12, stiffness: 200 } })
    : 0;

  return (
    <div
      style={{
        width: '100%',
        borderRadius: 20,
        backgroundColor: 'rgba(10, 15, 29, 0.94)',
        border: `2px solid ${accent}66`,
        boxShadow: `0 24px 60px rgba(0,0,0,0.65), 0 0 32px ${accent}25`,
        padding: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <span style={{ width: 11, height: 11, borderRadius: 99, backgroundColor: '#EF4444' }} />
          <span style={{ width: 11, height: 11, borderRadius: 99, backgroundColor: '#F59E0B' }} />
          <span style={{ width: 11, height: 11, borderRadius: 99, backgroundColor: '#10B981' }} />
        </div>
        <span style={{ fontSize: 12, color: '#94A3B8', fontFamily: 'monospace', fontWeight: 700 }}>
          autopilot-runtime.mjs
        </span>
      </div>

      <pre
        style={{
          margin: 0,
          fontFamily: '"DejaVu Sans Mono", monospace',
          fontSize: 18,
          lineHeight: 1.55,
          color: '#E2E8F0',
          whiteSpace: 'pre-wrap',
          minHeight: 112,
        }}
      >
        <span style={{ color: accent }}>{typed}</span>
        <span style={{ opacity: frame % 16 < 8 ? 1 : 0, color: '#FACC15' }}>|</span>
      </pre>

      <div
        style={{
          marginTop: 12,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 999,
          backgroundColor: 'rgba(16, 185, 129, 0.18)',
          border: '1px solid #10B981',
          color: '#34D399',
          fontSize: 13,
          fontWeight: 800,
          transform: `scale(${passPop})`,
        }}
      >
        ● EXECUTION VERIFIED
      </div>
    </div>
  );
}

function NeuralNetworkVisual({ snippet, accent, frame, fps }) {
  const pulse = 1 + Math.sin(frame / 8) * 0.08;
  const dashOffset = -(frame * 3.2);
  const dotProgress = (frame % 45) / 45;
  const dotX = 95 + dotProgress * 410;
  const dotY = 120 + Math.sin(dotProgress * Math.PI) * -48;

  return (
    <div
      style={{
        width: '100%',
        borderRadius: 20,
        backgroundColor: 'rgba(10, 15, 29, 0.9)',
        border: `2px solid ${accent}55`,
        padding: 16,
      }}
    >
      <svg viewBox="0 0 600 220" width="100%" height="190">
        <path
          d="M 95 120 Q 220 35 300 110 T 505 110"
          fill="none"
          stroke={accent}
          strokeWidth="4"
          strokeDasharray="10 8"
          strokeDashoffset={dashOffset}
          opacity="0.7"
        />
        <path
          d="M 95 120 Q 220 195 300 110 T 505 110"
          fill="none"
          stroke="#10B981"
          strokeWidth="3"
          strokeDasharray="8 8"
          strokeDashoffset={-dashOffset}
          opacity="0.6"
        />
        <circle cx={dotX} cy={dotY} r="9" fill="#FACC15" />
        {[
          { x: 95, y: 120, label: 'TRIGGER', c: accent },
          { x: 300, y: 110, label: 'AI CORE', c: '#FACC15' },
          { x: 505, y: 110, label: 'RESULT', c: '#10B981' },
        ].map((n, i) => {
          const pop = spring({
            frame: Math.max(0, frame - i * 8),
            fps,
            config: { damping: 12, stiffness: 180 },
          });
          return (
            <g key={n.label} transform={`translate(${n.x}, ${n.y}) scale(${pop * (i === 1 ? pulse : 1)})`}>
              <circle r="34" fill="#0F172A" stroke={n.c} strokeWidth="4" />
              <text
                y="5"
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="13"
                fontWeight="800"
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
          textAlign: 'center',
          fontSize: 15,
          fontWeight: 700,
          color: accent,
          fontFamily: 'monospace',
        }}
      >
        {snippet || 'Real-Time Agent Graph Execution'}
      </div>
    </div>
  );
}

function MetricsCounterVisual({ snippet, accent, frame, fps }) {
  const count = Math.round(interpolate(frame, [0, 35], [12, 96], { extrapolateRight: 'clamp' }));
  const bars = [
    { label: 'MANUAL', h: 42, color: '#475569' },
    { label: 'SCRIPT', h: 68, color: '#0284C7' },
    { label: 'QUEUE', h: 98, color: accent },
    { label: 'AUTOPILOT', h: 138, color: '#10B981' },
  ];

  return (
    <div
      style={{
        width: '100%',
        borderRadius: 20,
        backgroundColor: 'rgba(10, 15, 29, 0.92)',
        border: `2px solid ${accent}55`,
        padding: 20,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: '#94A3B8', letterSpacing: 1.5 }}>
          THROUGHPUT EFFICIENCY
        </span>
        <span style={{ fontSize: 32, fontWeight: 900, color: '#10B981', fontFamily: 'sans-serif' }}>
          {count}%
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: 150, gap: 14 }}>
        {bars.map((bar, idx) => {
          const grow = spring({
            frame: Math.max(0, frame - idx * 6),
            fps,
            config: { damping: 14, stiffness: 160 },
          });
          return (
            <div key={bar.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <div
                style={{
                  width: '100%',
                  height: Math.round(bar.h * grow),
                  borderRadius: '10px 10px 4px 4px',
                  background: `linear-gradient(180deg, ${bar.color}, ${bar.color}55)`,
                  boxShadow: idx === 3 ? `0 0 24px ${bar.color}66` : 'none',
                }}
              />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#CBD5E1' }}>{bar.label}</span>
            </div>
          );
        })}
      </div>
      {snippet && (
        <div style={{ marginTop: 12, textAlign: 'center', fontSize: 14, color: accent, fontWeight: 700 }}>
          {snippet}
        </div>
      )}
    </div>
  );
}

function AutomationGridVisual({ snippet, accent, frame, fps }) {
  const nodes = ['INGEST', 'SCORE', 'DRAFT', 'LOCK', 'VERIFY', 'SHIP'];
  return (
    <div
      style={{
        width: '100%',
        borderRadius: 20,
        backgroundColor: 'rgba(10, 15, 29, 0.92)',
        border: `2px solid ${accent}55`,
        padding: 18,
      }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {nodes.map((label, idx) => {
          const activated = frame >= idx * 8 + 6;
          const pop = spring({
            frame: Math.max(0, frame - idx * 6),
            fps,
            config: { damping: 12, stiffness: 200 },
          });
          return (
            <div
              key={label}
              style={{
                borderRadius: 12,
                padding: '14px 10px',
                backgroundColor: activated ? 'rgba(16, 185, 129, 0.16)' : 'rgba(30, 41, 59, 0.65)',
                border: `1.5px solid ${activated ? '#10B981' : '#334155'}`,
                transform: `scale(${pop})`,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 800, color: '#F8FAFC' }}>{label}</div>
              <div
                style={{
                  marginTop: 6,
                  fontSize: 11,
                  fontWeight: 700,
                  color: activated ? '#34D399' : '#FBBF24',
                }}
              >
                {activated ? 'DONE ✓' : 'WAIT...'}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 12, textAlign: 'center', fontSize: 14, fontWeight: 700, color: accent }}>
        {snippet || 'Parallel Autonomous Execution'}
      </div>
    </div>
  );
}

function PipelineFlowVisual({ snippet, accent, frame, fps }) {
  const steps = ['INPUT', 'ENGINE', 'PUBLISHED'];
  return (
    <div
      style={{
        width: '100%',
        borderRadius: 20,
        backgroundColor: 'rgba(10, 15, 29, 0.92)',
        border: `2px solid ${accent}55`,
        padding: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        {steps.map((step, i) => {
          const pop = spring({
            frame: Math.max(0, frame - i * 10),
            fps,
            config: { damping: 12, stiffness: 200 },
          });
          return (
            <React.Fragment key={step}>
              <div
                style={{
                  flex: 1,
                  padding: '22px 10px',
                  borderRadius: 16,
                  backgroundColor: i === 1 ? `${accent}24` : 'rgba(15, 23, 42, 0.9)',
                  border: `2px solid ${i === 2 ? '#10B981' : accent}`,
                  textAlign: 'center',
                  transform: `scale(${pop})`,
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 900, color: '#F8FAFC' }}>{step}</div>
              </div>
              {i < 2 && (
                <div style={{ fontSize: 22, fontWeight: 900, color: accent }}>→</div>
              )}
            </React.Fragment>
          );
        })}
      </div>
      <div style={{ marginTop: 14, textAlign: 'center', fontSize: 15, fontWeight: 700, color: '#E2E8F0' }}>
        {snippet || 'Deterministic End-to-End Flow'}
      </div>
    </div>
  );
}

function SpotlightHeroVisual({ snippet, accent, frame, isOutro }) {
  const pills = isOutro
    ? ['FOLLOW', 'SAVE POST', 'SHARE']
    : ['AI AGENTS', 'NEXT.JS', 'NODE.JS', 'AUTOMATION'];
  return (
    <div style={{ width: '100%', textAlign: 'center', padding: '10px 4px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
        {pills.map((pill, i) => {
          const floatY = Math.sin((frame + i * 14) / 14) * 5;
          return (
            <span
              key={pill}
              style={{
                padding: '9px 16px',
                borderRadius: 999,
                backgroundColor: i === 0 ? `${accent}26` : 'rgba(15, 23, 42, 0.85)',
                border: `1.5px solid ${i === 0 ? accent : '#334155'}`,
                color: i === 0 ? accent : '#E2E8F0',
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: 1,
                transform: `translateY(${floatY}px)`,
              }}
            >
              {pill}
            </span>
          );
        })}
      </div>
      {snippet && (
        <div
          style={{
            marginTop: 16,
            fontSize: 15,
            fontWeight: 700,
            color: '#94A3B8',
            letterSpacing: 1.2,
            textTransform: 'uppercase',
          }}
        >
          {snippet}
        </div>
      )}
    </div>
  );
}

export const SceneStage = ({ segment }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const accent = ACCENT_COLORS[segment.visualAccent] || '#38BDF8';
  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 185, mass: 0.7 },
  });

  const scale = interpolate(enter, [0, 1], [0.88, 1]);
  const translateY = interpolate(enter, [0, 1], [54, 0]);
  const tiltX = Math.sin(frame / 28) * 2.2;
  const tiltY = Math.cos(frame / 34) * 3.0;

  const words = String(segment.headline || '').split(/\s+/);
  const hlLower = String(segment.highlightPhrase || '').toLowerCase();

  const renderVisualModule = () => {
    switch (segment.visualTheme) {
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
          />
        );
    }
  };

  return (
    <div
      style={{
        position: 'absolute',
        left: 34,
        right: 34,
        top: 132,
        transform: `perspective(950px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateY(${translateY}px) scale(${scale})`,
        transformStyle: 'preserve-3d',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      {/* Glassmorphic Header & Headline Card */}
      <div
        style={{
          borderRadius: 24,
          backgroundColor: 'rgba(11, 18, 34, 0.86)',
          backdropFilter: 'blur(12px)',
          border: `1.5px solid ${accent}44`,
          padding: '24px 26px',
          boxShadow: '0 22px 60px rgba(0,0,0,0.6)',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '5px 12px',
            borderRadius: 999,
            backgroundColor: `${accent}20`,
            border: `1px solid ${accent}66`,
            color: accent,
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: 1.8,
            textTransform: 'uppercase',
            marginBottom: 12,
          }}
        >
          {segment.badge}
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: 'Inter, "DejaVu Sans", Arial, sans-serif',
            fontSize: segment.frameType === 'cover' ? 44 : 38,
            fontWeight: 900,
            lineHeight: 1.15,
            color: '#F8FAFC',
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
          <p
            style={{
              margin: '12px 0 0',
              fontSize: 20,
              lineHeight: 1.4,
              color: '#CBD5E1',
              fontFamily: 'Inter, "DejaVu Sans", Arial, sans-serif',
              fontWeight: 500,
            }}
          >
            {segment.keyPoint}
          </p>
        )}
      </div>

      {/* Dynamic Animated Motion Graphic Module */}
      {renderVisualModule()}

      {/* Dynamic Rhythm Audio Waveform Bar */}
      <div
        style={{
          marginTop: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          height: 36,
        }}
      >
        {Array.from({ length: 18 }).map((_, i) => {
          const wave = Math.abs(Math.sin(frame / 4.2 + i * 0.65));
          const h = Math.round(8 + wave * 24);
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
