const BRAND_THEMES = {
  COMPANY: {
    name: 'Cobalt Editorial',
    accent: '#0A66C2',
    accentLit: '#38BDF8',
    accentWarm: '#F59E0B',
    darkBase: '#060D1A',
    darkSurface: '#0F1C33',
    paperBase: '#F4F7FB',
    paperAlt: '#E6EEF8',
    ink: '#0F172A',
  },
  PERSONAL: {
    name: 'Emerald Studio',
    accent: '#059669',
    accentLit: '#34D399',
    accentWarm: '#F97316',
    darkBase: '#040F0E',
    darkSurface: '#0C231E',
    paperBase: '#F4FBF8',
    paperAlt: '#E4F4ED',
    ink: '#0B1F19',
  },
};

const ACCENT_HEX = {
  CYAN: '#38BDF8',
  EMERALD: '#10B981',
  VIOLET: '#A78BFA',
  AMBER: '#FBBF24',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function splitWordsClean(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function renderWordSpans(text) {
  return splitWordsClean(text)
    .map((word) => `<span class="bm-wd"><span class="bm-ch">${escapeHtml(word)}</span></span>`)
    .join(' ');
}

function buildHighlightedHeadline(text, highlightPhrase, tone = 'dark') {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const phrase = String(highlightPhrase || '').trim();
  if (phrase) {
    const idx = raw.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx !== -1) {
      const before = raw.slice(0, idx);
      const match = raw.slice(idx, idx + phrase.length);
      const after = raw.slice(idx + phrase.length);
      return `${renderWordSpans(before)} <span class="hl-pill ${tone}"><i class="hl-bg"></i><span class="hl-txt">${escapeHtml(match)}</span></span> ${renderWordSpans(after)}`.trim();
    }
  }
  return renderWordSpans(raw);
}

function resolveThemeVariant(seg, index) {
  if (seg.type === 'hook') return 'hook';
  if (seg.type === 'outro') return 'outro';
  const theme = String(seg.visualTheme || '').toUpperCase();
  if (
    theme === 'PROBLEM_CHAOS' ||
    theme === 'CODE_TERMINAL' ||
    theme === 'GROWTH_METRICS' ||
    theme === 'AUTOMATION_PIPELINE' ||
    theme === 'NEURAL_NETWORK' ||
    theme === 'ARCHITECTURE_FLOW'
  ) {
    return theme;
  }
  const cycle = ['CODE_TERMINAL', 'GROWTH_METRICS', 'AUTOMATION_PIPELINE', 'NEURAL_NETWORK'];
  return cycle[Math.max(0, index - 1) % cycle.length];
}

function getInitials(name = 'JI') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return String(name || 'JI').slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function buildInlineUiSvg(kind, color = '#94A3B8') {
  if (kind === 'heart') {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="${color}" style="vertical-align:-2px;margin-right:4px"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
  }
  if (kind === 'comment') {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="2.2" style="vertical-align:-2px;margin-right:4px"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="${color}" stroke-width="2.4" style="vertical-align:-2px;margin-right:4px"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
}

function buildThemeIconSvg(variant, color) {
  if (variant === 'PROBLEM_CHAOS') {
    return `<svg viewBox="0 0 24 24" class="ui-ico" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
  }
  if (variant === 'CODE_TERMINAL') {
    return `<svg viewBox="0 0 24 24" class="ui-ico" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>`;
  }
  if (variant === 'GROWTH_METRICS') {
    return `<svg viewBox="0 0 24 24" class="ui-ico" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`;
  }
  if (variant === 'NEURAL_NETWORK') {
    return `<svg viewBox="0 0 24 24" class="ui-ico" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83"/></svg>`;
  }
  if (variant === 'AUTOMATION_PIPELINE') {
    return `<svg viewBox="0 0 24 24" class="ui-ico" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
  }
  if (variant === 'ARCHITECTURE_FLOW') {
    return `<svg viewBox="0 0 24 24" class="ui-ico" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" class="ui-ico" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`;
}

function buildInteractiveModuleMarkup(seg, palette) {
  const accent = ACCENT_HEX[seg.visualAccent] || palette.accentLit;
  const snippet = escapeHtml(seg.visualCodeOrStat || seg.stat || seg.subtext || 'Live Production System');

  if (seg.variant === 'PROBLEM_CHAOS') {
    return `
      <div class="ui-stage chaos-card">
        <div class="ui-top">
          <div class="ui-top-left"><span class="pulse-dot danger"></span><span>BOTTLENECK MONITOR</span></div>
          <span class="tag-pill danger">CRITICAL</span>
        </div>
        <div class="alert-stack">
          <div class="alert-row"><span class="al-ico">✕</span><div><b>ERR_TIMEOUT</b><p>${snippet}</p></div></div>
          <div class="alert-row"><span class="al-ico">!</span><div><b>MANUAL OVERHEAD</b><p>Repetitive steps stalling delivery</p></div></div>
          <div class="alert-row"><span class="al-ico">↺</span><div><b>RETRY LOOP</b><p>Dropped handoffs under peak load</p></div></div>
        </div>
      </div>`;
  }

  if (seg.variant === 'CODE_TERMINAL') {
    return `
      <div class="ui-stage term-card" style="--mod-accent:${accent}">
        <div class="ui-top">
          <div class="dots"><i></i><i></i><i></i></div>
          <span class="mono-tag">runtime-engine.mjs</span>
        </div>
        <div class="code-bad">- await worker.runUnprotected(job); // fragile</div>
        <div class="code-good"><span class="code-type-wrap">+ ${snippet}</span><span class="term-cur"></span></div>
        <div class="ui-actions">
          <span class="check-badge">✓ TESTS PASS · ZERO DUPLICATES</span>
          <span class="cursor-tap">⌖</span>
        </div>
      </div>`;
  }

  if (seg.variant === 'GROWTH_METRICS') {
    return `
      <div class="ui-stage metrics-card" style="--mod-accent:${accent}">
        <div class="ui-top">
          <div class="ui-top-left">${buildThemeIconSvg('GROWTH_METRICS', accent)}<span>WORKFLOW BENCHMARK</span></div>
          <span class="tag-pill ok">LIVE TRACE</span>
        </div>
        <div class="race-row">
          <div class="race-lbl"><span class="bad">BEFORE · Manual</span><b class="race-val-a">24%</b></div>
          <div class="race-track"><div class="race-fill bad" data-target="28"></div></div>
        </div>
        <div class="race-row">
          <div class="race-lbl"><span class="ok">AFTER · Autopilot</span><b class="race-val-b">100%</b></div>
          <div class="race-track"><div class="race-fill ok" data-target="96"></div></div>
        </div>
        <svg viewBox="0 0 460 76" class="spark-svg" fill="none">
          <path class="spark-line" d="M8 66 C 110 60, 180 48, 255 34 S 360 16, 452 8" stroke="${accent}" stroke-width="4.5" stroke-linecap="round"/>
          <circle class="spark-dot" cx="452" cy="8" r="7" fill="#FACC15"/>
        </svg>
        <div class="module-foot">${snippet}</div>
      </div>`;
  }

  if (seg.variant === 'AUTOMATION_PIPELINE') {
    const nodes = ['TRIGGER', 'ENRICH', 'GENERATE', 'VERIFY', 'SCHEDULE', 'PUBLISH'];
    return `
      <div class="ui-stage auto-card" style="--mod-accent:${accent}">
        <div class="ui-top">
          <div class="ui-top-left">${buildThemeIconSvg('AUTOMATION_PIPELINE', accent)}<span>AUTOPILOT QUEUE</span></div>
          <span class="tag-pill ok">ACTIVE</span>
        </div>
        <div class="auto-grid">
          ${nodes
            .map(
              (n) => `<div class="auto-node"><span>${n}</span><b class="auto-state">✓ READY</b></div>`
            )
            .join('')}
        </div>
        <div class="module-foot">${snippet}</div>
      </div>`;
  }

  if (seg.variant === 'NEURAL_NETWORK') {
    return `
      <div class="ui-stage net-card" style="--mod-accent:${accent}">
        <svg viewBox="0 0 560 230" class="net-svg" fill="none">
          <path class="net-wire" d="M84 68 Q 190 36 280 115 T 476 70" stroke="${accent}" stroke-width="3.5" stroke-dasharray="10 8"/>
          <path class="net-wire rev" d="M84 166 Q 190 198 280 115 T 476 164" stroke="#10B981" stroke-width="3.5" stroke-dasharray="10 8"/>
          <circle class="pkt p1" cx="84" cy="68" r="8" fill="#FACC15"/>
          <circle class="pkt p2" cx="84" cy="166" r="8" fill="#38BDF8"/>
          <g class="net-node"><circle cx="84" cy="68" r="28" fill="#0F172A" stroke="${accent}" stroke-width="3"/><text x="84" y="73" text-anchor="middle">INPUT</text></g>
          <g class="net-node"><circle cx="84" cy="166" r="28" fill="#0F172A" stroke="#A78BFA" stroke-width="3"/><text x="84" y="171" text-anchor="middle">DATA</text></g>
          <g class="net-core"><circle cx="280" cy="115" r="40" fill="#0F172A" stroke="#FACC15" stroke-width="4.5"/><text x="280" y="120" text-anchor="middle">AI CORE</text></g>
          <g class="net-node"><circle cx="476" cy="70" r="28" fill="#0F172A" stroke="#10B981" stroke-width="3"/><text x="476" y="75" text-anchor="middle">OUTPUT</text></g>
          <g class="net-node"><circle cx="476" cy="164" r="28" fill="#0F172A" stroke="#38BDF8" stroke-width="3"/><text x="476" y="169" text-anchor="middle">SYNC</text></g>
        </svg>
        <div class="module-foot">${snippet}</div>
      </div>`;
  }

  return `
    <div class="ui-stage flow-card" style="--mod-accent:${accent}">
      <div class="flow-row"><span class="flow-tag">01 · CONTEXT</span><b>${escapeHtml(seg.badge || 'SIGNAL')}</b></div>
      <div class="flow-row mid"><span class="flow-tag">02 · ENGINE</span><b>${snippet}</b></div>
      <div class="flow-row ok"><span class="flow-tag">03 · RESULT</span><b>Verified &amp; Shipped ✓</b></div>
    </div>`;
}

export function buildBangMotionHtml({
  segments = [],
  brandName = 'LinkedIn Autopilot',
  brandSubtitle = '',
  brandType = 'COMPANY',
  eyebrow = 'STRATEGIC INSIGHT',
  videoTitle = '',
  highlightPhrase = '',
  subtitle = '',
  outroCta = 'Follow for more',
  totalDurationSec = 30,
  aspectRatio = '9:16',
  gsapSource = '',
} = {}) {
  const palette = BRAND_THEMES[brandType === 'PERSONAL' ? 'PERSONAL' : 'COMPANY'];
  const safeDuration = Math.max(8, Number(totalDurationSec) || 30);
  const isLandscape = aspectRatio === '16:9';
  const stageWidth = isLandscape ? 1280 : 720;
  const stageHeight = isLandscape ? 720 : 1280;

  const normalizedSegments = segments.map((seg, index) => {
    const type = seg.type || (index === 0 ? 'hook' : index === segments.length - 1 ? 'outro' : 'scene');
    const variant = resolveThemeVariant({ ...seg, type }, index);

    const badge = seg.eyebrow || seg.title || (type === 'hook' ? eyebrow : `BEAT 0${index}`);
    const headline = seg.headline || seg.text || videoTitle || 'Turn ideas into daily impact';
    const subtext = seg.subtext || seg.caption || (type === 'hook' ? subtitle : '');
    const stat = seg.stat || seg.metric || '';
    const bullets = Array.isArray(seg.bullets) ? seg.bullets.slice(0, 3) : [];

    return {
      id: `beat-${index}`,
      index,
      type,
      variant,
      start: Number(seg.start ?? 0),
      end: Number(seg.end ?? safeDuration),
      duration: Math.max(1.2, Number(seg.duration ?? (Number(seg.end ?? safeDuration) - Number(seg.start ?? 0)))),
      badge,
      headline,
      subtext,
      stat,
      visualAccent: seg.visualAccent || 'CYAN',
      visualCodeOrStat: seg.visualCodeOrStat || stat || subtext,
      bullets,
      highlight: seg.highlight || (type === 'hook' ? highlightPhrase : ''),
      wordTimings: Array.isArray(seg.wordTimings) ? seg.wordTimings : [],
    };
  });

  const beatMarkup = normalizedSegments
    .map((seg) => {
      const accent = ACCENT_HEX[seg.visualAccent] || palette.accentLit;
      if (seg.variant === 'hook') {
        return `
          <div class="beat beat-hook" id="${seg.id}" data-variant="hook" data-surface="dark">
            <div class="beat-bg dark-surface">
              <div class="horizon-glow"></div>
              <div class="hook-grid"></div>
            </div>
            <div class="beat-inner hook-inner">
              <div class="hook-orb">${buildThemeIconSvg('SPOTLIGHT_CARD', accent)}</div>
              <div class="step-pill">${escapeHtml(seg.badge)}</div>
              <h1 class="hero-headline">${buildHighlightedHeadline(seg.headline, seg.highlight, 'dark')}</h1>
              ${seg.subtext ? `<p class="hero-sub">${escapeHtml(seg.subtext)}</p>` : ''}
              <div class="hook-engage-card">
                <div class="eng-chips">
                  <span class="eng-chip active">${buildInlineUiSvg('bolt', '#38BDF8')}LIVE SYSTEMS</span>
                  <span class="eng-chip">${buildThemeIconSvg('NEURAL_NETWORK', '#A78BFA')} AI WORKFLOW</span>
                  <span class="eng-chip">${buildThemeIconSvg('GROWTH_METRICS', '#34D399')} REAL IMPACT</span>
                </div>
                <div class="eng-social">
                  <span>${buildInlineUiSvg('heart', '#F43F5E')}124 reactions</span>
                  <span>${buildInlineUiSvg('comment', '#38BDF8')}18 insights</span>
                  <span class="tap-target">${buildInlineUiSvg('bolt', '#34D399')}Watch next</span>
                </div>
              </div>
            </div>
          </div>`;
      }

      if (seg.variant === 'outro') {
        return `
          <div class="beat beat-outro" id="${seg.id}" data-variant="outro" data-surface="dark">
            <div class="beat-bg dark-surface">
              <div class="horizon-glow"></div>
            </div>
            <div class="orbit-rings">
              <div class="ring r1"></div>
              <div class="ring r2"></div>
              <div class="ring r3"></div>
            </div>
            <div class="beat-inner outro-inner">
              <div class="brand-crest">${escapeHtml(getInitials(brandName))}</div>
              <div class="outro-brand">${escapeHtml(brandName)}</div>
              <h2 class="outro-headline">${buildHighlightedHeadline(seg.headline, seg.highlight, 'dark')}</h2>
              <div class="cta-pill">
                <span class="cta-sweep"></span>
                <span>${escapeHtml(outroCta || seg.subtext || 'Follow for more')}</span>
              </div>
              <div class="eng-social outro-social">
                <span>${buildInlineUiSvg('heart', '#F43F5E')}Save post</span>
                <span>${buildThemeIconSvg('AUTOMATION_PIPELINE', '#38BDF8')} Share</span>
                <span>+ Follow</span>
              </div>
            </div>
          </div>`;
      }

      return `
        <div class="beat beat-story" id="${seg.id}" data-variant="${seg.variant}" data-surface="dark" style="--mod-accent:${accent}">
          <div class="beat-bg dark-surface">
            <div class="horizon-glow"></div>
          </div>
          <div class="beat-inner story-inner">
            <div class="step-pill">${buildThemeIconSvg(seg.variant, accent)}<span>${escapeHtml(seg.badge)}</span></div>
            <h2 class="scene-headline">${buildHighlightedHeadline(seg.headline, seg.highlight, 'dark')}</h2>
            ${seg.subtext ? `<p class="scene-sub">${escapeHtml(seg.subtext)}</p>` : ''}
            <div class="perspective-wrap">${buildInteractiveModuleMarkup(seg, palette)}</div>
          </div>
        </div>`;
    })
    .join('\n');

  const safeJson = JSON.stringify({
    duration: safeDuration,
    brandName,
    accent: palette.accent,
    accentLit: palette.accentLit,
    segments: normalizedSegments.map((s) => ({
      id: s.id,
      index: s.index,
      type: s.type,
      variant: s.variant,
      start: s.start,
      end: s.end,
      duration: s.duration,
      wordTimings: s.wordTimings,
    })),
  }).replaceAll('</script>', '<\\/script>');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(videoTitle || brandName)} — Bang Motion</title>
<style>
:root {
  --accent: ${palette.accent};
  --accent-lit: ${palette.accentLit};
  --accent-warm: ${palette.accentWarm};
  --dark-base: ${palette.darkBase};
  --dark-surface: ${palette.darkSurface};
  --mod-accent: ${palette.accentLit};
}
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body {
  width: ${stageWidth}px;
  height: ${stageHeight}px;
  overflow: hidden;
  background: var(--dark-base);
  font-family: "Plus Jakarta Sans", "Inter", "Segoe UI", "DejaVu Sans", system-ui, sans-serif;
  color: #F8FAFC;
}
#svg-filters { position: fixed; width: 0; height: 0; opacity: 0; pointer-events: none; }
#stage {
  position: relative;
  width: ${stageWidth}px;
  height: ${stageHeight}px;
  overflow: hidden;
  background: var(--dark-base);
}
#world {
  position: absolute;
  inset: 0;
  transform-origin: 50% 50%;
  will-change: transform;
}
#bg-canvas {
  position: absolute;
  inset: 0;
  width: ${stageWidth}px;
  height: ${stageHeight}px;
  pointer-events: none;
  z-index: 2;
}
#beats { position: absolute; inset: 0; z-index: 3; }
.beat {
  position: absolute;
  inset: 0;
  opacity: 0;
  visibility: hidden;
  overflow: hidden;
}
.beat-bg { position: absolute; inset: -40px; }
.dark-surface {
  background: radial-gradient(circle at 50% 24%, var(--dark-surface) 0%, var(--dark-base) 78%);
}
.horizon-glow {
  position: absolute;
  left: -10%;
  right: -10%;
  bottom: -120px;
  height: 640px;
  background: radial-gradient(70% 55% at 50% 90%, color-mix(in srgb, var(--accent-lit) 28%, transparent), transparent 72%);
}
.hook-grid {
  position: absolute;
  left: -20%;
  right: -20%;
  bottom: -6%;
  height: 44%;
  transform: perspective(560px) rotateX(62deg);
  background-image:
    linear-gradient(to right, rgba(56, 189, 248, 0.14) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(56, 189, 248, 0.14) 1px, transparent 1px);
  background-size: 64px 64px;
}
#creator-hud {
  position: absolute;
  top: 96px;
  left: 64px;
  right: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 26;
}
.creator-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 7px 14px 7px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.24);
}
.creator-av {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(16, 185, 129, 0.22);
  border: 1.5px solid #10B981;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 900;
}
.creator-meta b { display: block; font-size: 13px; line-height: 1.1; }
.creator-meta span { font-size: 11px; color: #94A3B8; }
.live-eq {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(56, 189, 248, 0.3);
}
.live-eq i {
  display: block;
  width: 4px;
  height: 12px;
  border-radius: 99px;
  background: var(--accent-lit);
}
.beat-inner {
  position: relative;
  z-index: 4;
  height: 100%;
  padding: 162px 68px 320px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.story-inner { justify-content: center; padding-top: 164px; }
.hook-inner { align-items: center; text-align: center; padding-top: 158px; }
.hook-orb {
  width: 78px;
  height: 78px;
  border-radius: 24px;
  background: rgba(56, 189, 248, 0.14);
  border: 2px solid rgba(56, 189, 248, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 18px;
  box-shadow: 0 0 32px rgba(56, 189, 248, 0.28);
}
.ui-ico { width: 22px; height: 22px; flex-shrink: 0; }
.hook-orb .ui-ico { width: 38px; height: 38px; }
.step-pill {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid color-mix(in srgb, var(--mod-accent) 45%, transparent);
  color: var(--mod-accent);
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  margin-bottom: 16px;
}
.hook-inner .step-pill { align-self: center; }
.hero-headline {
  font-size: 46px;
  line-height: 1.08;
  font-weight: 900;
  letter-spacing: -0.025em;
  margin-bottom: 16px;
}
.scene-headline {
  font-size: 38px;
  line-height: 1.1;
  font-weight: 900;
  letter-spacing: -0.02em;
  margin-bottom: 10px;
}
.hero-sub, .scene-sub {
  font-size: 19px;
  line-height: 1.38;
  font-weight: 500;
  color: #CBD5E1;
  margin-bottom: 18px;
}
.bm-wd {
  display: inline-block;
  overflow: hidden;
  vertical-align: bottom;
  padding-bottom: 0.06em;
  margin-right: 0.14em;
}
.bm-ch { display: inline-block; will-change: transform, opacity; }
.hl-pill {
  position: relative;
  display: inline-block;
  padding: 0.03em 0.24em 0.06em;
  border-radius: 0.22em;
}
.hl-pill .hl-bg {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  transform-origin: 0% 50%;
  transform: scaleX(0);
  background: linear-gradient(100deg, var(--accent-lit), var(--accent));
}
.hl-pill .hl-txt { position: relative; color: #FFFFFF; }
.hook-engage-card {
  width: 100%;
  margin-top: 18px;
  border-radius: 22px;
  padding: 20px;
  background: rgba(10, 18, 34, 0.88);
  border: 1.5px solid rgba(56, 189, 248, 0.35);
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.55);
}
.eng-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-bottom: 14px; }
.eng-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 15px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  background: rgba(30, 41, 59, 0.85);
  border: 1.5px solid #334155;
  color: #E2E8F0;
}
.eng-chip.active {
  background: rgba(56, 189, 248, 0.18);
  border-color: #38BDF8;
  color: #38BDF8;
}
.eng-social {
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding-top: 12px;
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  font-size: 14px;
  font-weight: 700;
  color: #94A3B8;
}
.eng-social .tap-target {
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.18);
  border: 1px solid #10B981;
  color: #34D399;
}
.perspective-wrap { perspective: 1200px; margin-top: 6px; }
.ui-stage {
  border-radius: 24px;
  padding: 22px;
  background: rgba(10, 16, 30, 0.92);
  border: 2px solid color-mix(in srgb, var(--mod-accent) 45%, transparent);
  box-shadow: 0 26px 64px rgba(0, 0, 0, 0.65);
}
.ui-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  font-size: 13px;
  font-weight: 800;
  color: #CBD5E1;
  letter-spacing: 0.08em;
}
.ui-top-left { display: flex; align-items: center; gap: 8px; }
.dots { display: flex; gap: 7px; }
.dots i { width: 11px; height: 11px; border-radius: 50%; background: #EF4444; display: block; }
.dots i:nth-child(2) { background: #F59E0B; }
.dots i:nth-child(3) { background: #10B981; }
.mono-tag { font-family: monospace; color: #94A3B8; }
.tag-pill { padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 900; }
.tag-pill.danger { background: rgba(239, 68, 68, 0.2); color: #FCA5A5; border: 1px solid #EF4444; }
.tag-pill.ok { background: rgba(16, 185, 129, 0.2); color: #34D399; border: 1px solid #10B981; }
.pulse-dot { width: 12px; height: 12px; border-radius: 50%; background: #EF4444; box-shadow: 0 0 14px #EF4444; }
.chaos-card { border-color: rgba(239, 68, 68, 0.6); background: linear-gradient(155deg, rgba(69, 10, 10, 0.85), rgba(10, 16, 30, 0.94)); }
.alert-stack { display: flex; flex-direction: column; gap: 11px; }
.alert-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.9);
  border: 1.5px solid rgba(239, 68, 68, 0.48);
}
.al-ico {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(239, 68, 68, 0.22);
  color: #FCA5A5;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  flex-shrink: 0;
}
.alert-row b { font-size: 12px; color: #F87171; font-family: monospace; }
.alert-row p { font-size: 16px; font-weight: 700; color: #F8FAFC; margin-top: 2px; }
.code-bad {
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(239, 68, 68, 0.14);
  border-left: 4px solid #EF4444;
  color: #FCA5A5;
  font-family: monospace;
  font-size: 16px;
  margin-bottom: 12px;
}
.code-good {
  padding: 14px;
  border-radius: 12px;
  background: rgba(16, 185, 129, 0.12);
  border-left: 4px solid #10B981;
  color: #6EE7B7;
  font-family: monospace;
  font-size: 17px;
  font-weight: 700;
  display: flex;
  align-items: center;
}
.code-type-wrap { overflow: hidden; white-space: nowrap; display: inline-block; }
.term-cur { display: inline-block; width: 3px; height: 20px; background: #FACC15; margin-left: 4px; }
.ui-actions { margin-top: 14px; display: flex; align-items: center; justify-content: space-between; }
.check-badge {
  padding: 7px 14px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.2);
  border: 1px solid #10B981;
  color: #34D399;
  font-size: 13px;
  font-weight: 900;
}
.cursor-tap { font-size: 24px; color: #FACC15; }
.race-row { margin-bottom: 14px; }
.race-lbl { display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 6px; }
.race-lbl .bad { color: #FCA5A5; font-weight: 800; }
.race-lbl .ok { color: #6EE7B7; font-weight: 800; }
.race-track { height: 18px; border-radius: 99px; background: #1E293B; overflow: hidden; }
.race-fill { height: 100%; border-radius: 99px; }
.race-fill.bad { width: 28%; background: linear-gradient(90deg, #991B1B, #EF4444); }
.race-fill.ok { width: 96%; background: linear-gradient(90deg, #059669, #38BDF8); }
.spark-svg { width: 100%; height: 76px; margin-top: 4px; }
.auto-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 11px; }
.auto-node {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 15px 14px;
  border-radius: 14px;
  background: rgba(16, 185, 129, 0.14);
  border: 1.5px solid #10B981;
  font-size: 14px;
  font-weight: 900;
}
.auto-state { color: #34D399; font-size: 12px; }
.net-svg { width: 100%; height: 225px; }
.net-svg text { fill: #F8FAFC; font-size: 12px; font-weight: 800; font-family: sans-serif; }
.flow-card { display: flex; flex-direction: column; gap: 12px; }
.flow-row {
  padding: 16px 18px;
  border-radius: 16px;
  background: rgba(15, 23, 42, 0.92);
  border: 1.5px solid rgba(56, 189, 248, 0.5);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.flow-row.mid { border-color: rgba(250, 204, 21, 0.65); }
.flow-row.ok { border-color: rgba(16, 185, 129, 0.7); }
.flow-tag { font-size: 11px; font-weight: 900; color: var(--mod-accent); letter-spacing: 0.12em; }
.flow-row b { font-size: 18px; color: #F8FAFC; }
.module-foot { margin-top: 12px; text-align: center; font-size: 15px; font-weight: 800; color: var(--mod-accent); }
.outro-inner { align-items: center; text-align: center; padding: 158px 68px 320px; }
.orbit-rings { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 1; }
.orbit-rings .ring { position: absolute; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--accent-lit) 28%, transparent); }
.orbit-rings .r1 { width: 340px; height: 340px; }
.orbit-rings .r2 { width: 520px; height: 520px; border-style: dashed; }
.orbit-rings .r3 { width: 700px; height: 700px; opacity: 0.55; }
.brand-crest {
  width: 108px;
  height: 108px;
  border-radius: 30px;
  background: linear-gradient(145deg, var(--accent), var(--accent-lit));
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38px;
  font-weight: 900;
  color: #FFFFFF;
  box-shadow: 0 24px 48px color-mix(in srgb, var(--accent) 45%, transparent);
  margin-bottom: 20px;
}
.outro-brand { font-size: 18px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent-lit); margin-bottom: 14px; }
.outro-headline { font-size: 46px; line-height: 1.12; font-weight: 900; color: #FFFFFF; margin-bottom: 28px; }
.cta-pill {
  position: relative;
  overflow: hidden;
  padding: 18px 36px;
  border-radius: 999px;
  background: linear-gradient(95deg, var(--accent), var(--accent-lit));
  font-size: 22px;
  font-weight: 900;
  color: #FFFFFF;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.35);
}
.outro-social { margin-top: 24px; width: 100%; max-width: 460px; border-top: none; }
.cta-sweep {
  position: absolute;
  inset: 0;
  width: 45%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent);
  transform: translateX(-140%) skewX(-18deg);
}
#progress-bar {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 6px;
  width: 0%;
  background: linear-gradient(90deg, #10B981, #38BDF8, #FACC15);
  box-shadow: 0 0 16px #38BDF8;
  z-index: 40;
}
#light-sweep {
  position: absolute;
  left: -30%;
  top: -20%;
  width: 1100px;
  height: 1100px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--accent-lit) 70%, #fff), transparent 68%);
  mix-blend-mode: screen;
  filter: blur(48px);
  opacity: 0;
  pointer-events: none;
  z-index: 25;
}
#caption-wrap {
  position: absolute;
  left: 64px;
  right: 64px;
  bottom: 245px;
  z-index: 35;
  display: flex;
  justify-content: center;
  pointer-events: none;
  opacity: 0;
}
#caption-pill {
  max-width: 560px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 10px;
}
#caption-pill .cw {
  padding: 5px 10px;
  border-radius: 12px;
  background: rgba(2, 6, 23, 0.8);
  font-size: 28px;
  line-height: 1.15;
  font-weight: 900;
  text-transform: uppercase;
  color: #FFFFFF;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.65);
}
#caption-pill .cw.active {
  background: #FACC15;
  color: #020617;
  transform: scale(1.12);
}
#stage.landscape #creator-hud { top: 28px; left: 48px; right: 48px; }
#stage.landscape .beat-inner { padding: 86px 56px 118px; }
#stage.landscape .hook-inner { padding: 86px 120px 120px; }
#stage.landscape .story-inner {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  grid-template-rows: auto auto 1fr;
  align-items: center;
  align-content: center;
  column-gap: 44px;
  padding: 90px 56px 116px;
}
#stage.landscape .story-inner .step-pill { grid-column: 1; grid-row: 1; align-self: start; }
#stage.landscape .story-inner .scene-headline { grid-column: 1; grid-row: 2; font-size: 40px; }
#stage.landscape .story-inner .scene-sub { grid-column: 1; grid-row: 3; align-self: start; }
#stage.landscape .story-inner .perspective-wrap { grid-column: 2; grid-row: 1 / span 3; align-self: center; margin-top: 0; }
#stage.landscape .hero-headline { font-size: 52px; }
#stage.landscape .outro-inner { padding: 86px 96px 118px; }
#stage.landscape #caption-wrap { bottom: 32px; left: 84px; right: 84px; }
#stage.landscape #caption-pill { max-width: 1020px; }
#stage.landscape #caption-pill .cw { font-size: 28px; padding: 4px 10px; }
</style>
</head>
<body>
<svg id="svg-filters"><defs>
  <filter id="motion-blur" x="-40%" y="-40%" width="180%" height="180%">
    <feGaussianBlur id="motion-blur-node" stdDeviation="0 0" />
  </filter>
</defs></svg>

<div id="stage" class="${isLandscape ? 'landscape' : 'portrait'}">
  <div id="world">
    <div id="beats">${beatMarkup}</div>
    <canvas id="bg-canvas" width="${stageWidth}" height="${stageHeight}"></canvas>
  </div>
  <div id="creator-hud">
    <div class="creator-pill">
      <div class="creator-av">${escapeHtml(getInitials(brandName))}</div>
      <div class="creator-meta">
        <b>${escapeHtml(brandName)}</b>
        <span>${escapeHtml((brandSubtitle || 'AI & Automation').slice(0, 32))}</span>
      </div>
    </div>
    <div class="live-eq"><i></i><i></i><i></i><i></i><i></i></div>
  </div>
  <div id="light-sweep"></div>
  <div id="caption-wrap"><div id="caption-pill"></div></div>
  <div id="progress-bar"></div>
</div>

<script>${gsapSource}</script>
<script>
(() => {
  const DATA = ${safeJson};
  const W = ${stageWidth}, H = ${stageHeight}, DURATION = DATA.duration;
  const world = document.getElementById('world');
  const sweep = document.getElementById('light-sweep');
  const blurNode = document.getElementById('motion-blur-node');
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas.getContext('2d');
  const captionWrap = document.getElementById('caption-wrap');
  const captionPill = document.getElementById('caption-pill');
  const progressBar = document.getElementById('progress-bar');
  const eqBars = document.querySelectorAll('.live-eq i');

  // 56 seeded constellation particles with deterministic velocity & glowing network links
  const particles = Array.from({ length: 56 }, (_, idx) => ({
    baseX: ((idx * 173) % (W - 30)) + 15,
    baseY: ((idx * 251) % (H - 40)) + 20,
    vx: ((idx % 7) - 3) * 14,
    vy: 18 + (idx % 6) * 11,
    r: 3.0 + (idx % 4) * 1.4,
    phase: idx * 0.77,
    hue: idx % 3 === 0 ? '16, 185, 129' : idx % 3 === 1 ? '56, 189, 248' : '250, 204, 21',
  }));

  function drawProceduralAtmosphere(t) {
    ctx.clearRect(0, 0, W, H);
    const pts = particles.map((p) => ({
      x: ((p.baseX + t * p.vx + Math.sin(t * 0.8 + p.phase) * 26) % W + W) % W,
      y: ((p.baseY - t * p.vy) % H + H) % H,
      r: p.r,
      hue: p.hue,
      phase: p.phase,
    }));

    // Connecting constellation edges between neighboring moving nodes
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < 145) {
          const alpha = (1 - dist / 145) * 0.42;
          ctx.strokeStyle = 'rgba(56, 189, 248, ' + alpha.toFixed(3) + ')';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
    }

    for (const pt of pts) {
      const glowAlpha = 0.55 + 0.4 * Math.abs(Math.sin(t * 1.6 + pt.phase));
      ctx.fillStyle = 'rgba(' + pt.hue + ', ' + (glowAlpha * 0.25).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(' + pt.hue + ', ' + glowAlpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live audio equalizer & bottom progress
    progressBar.style.width = ((Math.min(1, t / DURATION) * 100).toFixed(2)) + '%';
    eqBars.forEach((bar, i) => {
      const h = Math.round(6 + Math.abs(Math.sin(t * 7.5 + i * 0.9)) * 16);
      bar.style.height = h + 'px';
    });

    // Continuous SVG network packet motion for active neural nodes
    document.querySelectorAll('.net-wire').forEach((wire, i) => {
      wire.setAttribute('stroke-dashoffset', String((i % 2 === 0 ? -1 : 1) * t * 72));
    });
    document.querySelectorAll('.pkt.p1').forEach((dot) => {
      const u = (t * 0.7) % 1;
      dot.setAttribute('cx', String(84 + u * 392));
      dot.setAttribute('cy', String(68 + Math.sin(u * Math.PI) * 47));
    });
    document.querySelectorAll('.pkt.p2').forEach((dot) => {
      const u = ((t * 0.7) + 0.5) % 1;
      dot.setAttribute('cx', String(84 + u * 392));
      dot.setAttribute('cy', String(166 - Math.sin(u * Math.PI) * 51));
    });
  }

  function renderCaptions(t) {
    const active = DATA.segments.find((s) => t >= s.start && t < s.end - 0.05);
    if (!active || !active.wordTimings || !active.wordTimings.length) {
      captionWrap.style.opacity = '0';
      return;
    }
    const relMs = (t - active.start) * 1000;
    const words = active.wordTimings;
    let activeIdx = words.findIndex((w) => {
      const sMs = w.startMs ?? (w.startSec ?? 0) * 1000;
      const eMs = w.endMs ?? (w.endSec ?? 0) * 1000;
      return relMs >= sMs && relMs < eMs + 120;
    });
    if (activeIdx === -1) {
      activeIdx = words.findLastIndex((w) => relMs >= (w.startMs ?? (w.startSec ?? 0) * 1000));
    }
    if (activeIdx < 0) activeIdx = 0;

    const windowSize = 4;
    const startIdx = Math.floor(activeIdx / windowSize) * windowSize;
    const slice = words.slice(startIdx, startIdx + windowSize);
    if (!slice.length) {
      captionWrap.style.opacity = '0';
      return;
    }
    captionWrap.style.opacity = '1';
    captionPill.innerHTML = slice
      .map((w, i) => {
        const isCurrent = startIdx + i === activeIdx;
        return '<span class="cw' + (isCurrent ? ' active' : '') + '">' +
          String(w.word || '').replace(/&/g, '&amp;').replace(/</g, '&lt;') +
          '</span>';
      })
      .join('');
  }

  const tl = gsap.timeline({ paused: true });

  DATA.segments.forEach((seg, idx) => {
    const el = document.getElementById(seg.id);
    if (!el) return;
    const at = seg.start;
    const dur = seg.duration;
    const words = el.querySelectorAll('.bm-ch');
    const hlBg = el.querySelector('.hl-bg');
    const badge = el.querySelector('.step-pill');
    const sub = el.querySelector('.hero-sub, .scene-sub');
    const stage = el.querySelector('.ui-stage, .hook-engage-card');

    tl.set(el, { autoAlpha: 1, zIndex: 5 + idx }, at);

    const camAngles = [
      { fromScale: 1.07, toScale: 1.0, fromX: 0, fromY: 28, rot: 0.4 },
      { fromScale: 0.94, toScale: 1.02, fromX: -48, fromY: 0, rot: -0.6 },
      { fromScale: 1.05, toScale: 1.0, fromX: 48, fromY: -18, rot: 0.5 },
      { fromScale: 0.96, toScale: 1.03, fromX: 0, fromY: 44, rot: -0.35 },
    ];
    const cam = camAngles[idx % camAngles.length];
    tl.fromTo(
      world,
      { scale: cam.fromScale, x: cam.fromX, y: cam.fromY, rotation: cam.rot },
      { scale: cam.toScale, x: 0, y: 0, rotation: 0, duration: Math.min(1.0, dur * 0.42), ease: 'power3.out' },
      at
    );
    tl.to(
      world,
      { scale: cam.toScale + 0.025, duration: Math.max(0.5, dur - 0.35), ease: 'none' },
      at + 0.35
    );

    if (idx > 0) {
      const blurProxy = { v: 14 };
      tl.set(el, { filter: 'url(#motion-blur)' }, at);
      tl.to(
        blurProxy,
        {
          v: 0,
          duration: 0.36,
          ease: 'power2.out',
          onUpdate() {
            blurNode.setAttribute('stdDeviation', (blurProxy.v * 0.85).toFixed(2) + ' ' + (blurProxy.v * 0.15).toFixed(2));
          },
        },
        at
      );
      tl.set(el, { filter: 'none' }, at + 0.38);

      if (idx % 2 === 1) {
        tl.fromTo(
          sweep,
          { x: -340, y: -60, opacity: 0 },
          { x: 520, y: 220, opacity: 0.38, duration: 0.45, ease: 'sine.out', immediateRender: false },
          Math.max(0, at - 0.12)
        );
        tl.to(sweep, { opacity: 0, duration: 0.45, ease: 'sine.in' }, at + 0.32);
      }
    }

    if (badge) tl.from(badge, { y: -20, opacity: 0, duration: 0.42, ease: 'back.out(1.6)' }, at + 0.05);
    if (words.length) {
      tl.from(words, { yPercent: 110, opacity: 0, duration: 0.5, stagger: 0.04, ease: 'power4.out' }, at + 0.1);
    }
    if (hlBg) tl.fromTo(hlBg, { scaleX: 0 }, { scaleX: 1, duration: 0.48, ease: 'power3.inOut' }, at + 0.35);
    if (sub) tl.from(sub, { y: 20, opacity: 0, duration: 0.48, ease: 'power2.out' }, at + 0.4);

    if (stage) {
      tl.from(stage, { y: 70, rotationX: 18, scale: 0.9, opacity: 0, duration: 0.65, ease: 'back.out(1.4)' }, at + 0.25);
    }

    // Per-module interactive GSAP animations
    if (seg.variant === 'hook') {
      const chips = el.querySelectorAll('.eng-chip');
      const tap = el.querySelector('.tap-target');
      if (chips.length) tl.from(chips, { scale: 0.7, opacity: 0, stagger: 0.1, duration: 0.4, ease: 'back.out(1.7)' }, at + 0.45);
      if (tap) tl.to(tap, { scale: 1.08, duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut' }, at + 1.1);
    } else if (seg.variant === 'PROBLEM_CHAOS') {
      const alerts = el.querySelectorAll('.alert-row');
      if (alerts.length) tl.from(alerts, { x: -34, opacity: 0, stagger: 0.18, duration: 0.45, ease: 'back.out(1.6)' }, at + 0.35);
      if (stage) tl.to(stage, { x: 6, duration: 0.06, repeat: 5, yoyo: true, ease: 'none' }, at + 0.5);
    } else if (seg.variant === 'CODE_TERMINAL') {
      const typeWrap = el.querySelector('.code-type-wrap');
      const passPill = el.querySelector('.check-badge');
      const tap = el.querySelector('.cursor-tap');
      if (typeWrap) tl.from(typeWrap, { width: 0, duration: Math.min(1.8, dur * 0.5), ease: 'steps(28)' }, at + 0.4);
      if (passPill) tl.from(passPill, { scale: 0, opacity: 0, duration: 0.4, ease: 'back.out(2)' }, at + Math.min(1.6, dur * 0.55));
      if (tap) tl.fromTo(tap, { x: 30, y: 20, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.4 }, at + Math.min(1.5, dur * 0.5));
    } else if (seg.variant === 'GROWTH_METRICS') {
      const badFill = el.querySelector('.race-fill.bad');
      const okFill = el.querySelector('.race-fill.ok');
      const spark = el.querySelector('.spark-line');
      if (badFill) tl.fromTo(badFill, { width: '6%' }, { width: '28%', duration: 1.4, ease: 'power1.out' }, at + 0.35);
      if (okFill) tl.fromTo(okFill, { width: '8%' }, { width: '96%', duration: 1.35, ease: 'power3.out' }, at + 0.4);
      if (spark) tl.fromTo(spark, { strokeDasharray: 520, strokeDashoffset: 520 }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.out' }, at + 0.45);
    } else if (seg.variant === 'AUTOMATION_PIPELINE') {
      const nodes = el.querySelectorAll('.auto-node');
      if (nodes.length) tl.from(nodes, { scale: 0.72, opacity: 0, stagger: 0.14, duration: 0.4, ease: 'back.out(1.7)' }, at + 0.35);
    } else if (seg.variant === 'ARCHITECTURE_FLOW') {
      const rows = el.querySelectorAll('.flow-row');
      if (rows.length) tl.from(rows, { y: 36, opacity: 0, stagger: 0.2, duration: 0.48, ease: 'power3.out' }, at + 0.35);
    } else if (seg.variant === 'outro') {
      const rings = el.querySelectorAll('.orbit-rings .ring');
      const crest = el.querySelector('.brand-crest');
      const cta = el.querySelector('.cta-pill');
      const sweepCta = el.querySelector('.cta-sweep');
      if (rings.length) {
        tl.from(rings, { scale: 0.55, opacity: 0, duration: 0.85, stagger: 0.1, ease: 'power3.out' }, at + 0.05);
        tl.to(rings, { rotation: 40, duration: dur, ease: 'none' }, at);
      }
      if (crest) tl.from(crest, { scale: 0.5, rotation: -12, opacity: 0, duration: 0.6, ease: 'back.out(1.9)' }, at + 0.1);
      if (cta) tl.from(cta, { y: 30, scale: 0.88, opacity: 0, duration: 0.55, ease: 'back.out(1.7)' }, at + 0.45);
      if (sweepCta) tl.to(sweepCta, { x: '280%', duration: 0.9, ease: 'power2.inOut' }, at + 0.95);
    }

    if (idx < DATA.segments.length - 1) {
      tl.set(el, { autoAlpha: 0 }, seg.end);
    }
  });

  function seek(t) {
    const clamped = Math.max(0, Math.min(DURATION, Number(t) || 0));
    tl.time(clamped, false);
    drawProceduralAtmosphere(clamped);
    renderCaptions(clamped);
  }

  seek(0);

  window.OPENER = {
    W,
    H,
    DURATION,
    ready: true,
    seek,
  };
})();
</script>
</body>
</html>`;
}
