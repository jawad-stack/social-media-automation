const BRAND_THEMES = {
  COMPANY: {
    name: 'Cobalt Editorial',
    accent: '#0A66C2',
    accentLit: '#38BDF8',
    accentWarm: '#F59E0B',
    darkBase: '#070E1A',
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
    darkBase: '#061311',
    darkSurface: '#0C231E',
    paperBase: '#F4FBF8',
    paperAlt: '#E4F4ED',
    ink: '#0B1F19',
  },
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

function renderWordSpans(text) {
  return splitWordsClean(text)
    .map((word) => `<span class="bm-wd"><span class="bm-ch">${escapeHtml(word)}</span></span>`)
    .join(' ');
}

function pickSceneVariant(index, totalScenes) {
  // Cycle through distinct Bang Motion layouts so no two consecutive scenes look alike.
  const variants = ['card3d', 'split', 'orbit', 'editorial'];
  if (totalScenes <= 1) return 'card3d';
  return variants[index % variants.length];
}

function buildSegmentSvgIcon(variant, accentLit) {
  if (variant === 'card3d') {
    return `<svg viewBox="0 0 64 64" class="motif-svg" fill="none">
      <rect x="8" y="12" width="48" height="40" rx="8" stroke="${accentLit}" stroke-width="2.5" stroke-opacity="0.8"/>
      <path d="M16 40 L27 29 L36 35 L48 21" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="48" cy="21" r="4" fill="${accentLit}"/>
    </svg>`;
  }
  if (variant === 'split') {
    return `<svg viewBox="0 0 64 64" class="motif-svg" fill="none">
      <circle cx="32" cy="32" r="22" stroke="${accentLit}" stroke-width="2.2" stroke-dasharray="6 5"/>
      <path d="M35 16 L23 34 H32 L29 48 L41 30 H32 Z" fill="${accentLit}"/>
    </svg>`;
  }
  if (variant === 'orbit') {
    return `<svg viewBox="0 0 64 64" class="motif-svg" fill="none">
      <circle cx="32" cy="32" r="10" fill="${accentLit}" fill-opacity="0.22" stroke="${accentLit}" stroke-width="2.5"/>
      <ellipse cx="32" cy="32" rx="26" ry="11" transform="rotate(-24 32 32)" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="2"/>
      <circle cx="52" cy="23" r="3.5" fill="#FFFFFF"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 64 64" class="motif-svg" fill="none">
    <path d="M14 20 H50 M14 32 H42 M14 44 H34" stroke="${accentLit}" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="48" cy="44" r="5" fill="${accentLit}"/>
  </svg>`;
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
  gsapSource = '',
} = {}) {
  const palette = BRAND_THEMES[brandType === 'PERSONAL' ? 'PERSONAL' : 'COMPANY'];
  const safeDuration = Math.max(8, Number(totalDurationSec) || 30);

  const normalizedSegments = segments.map((seg, index) => {
    const type = seg.type || (index === 0 ? 'hook' : index === segments.length - 1 ? 'outro' : 'scene');
    const variant =
      type === 'hook'
        ? 'hook'
        : type === 'outro'
          ? 'outro'
          : pickSceneVariant(index - 1, Math.max(1, segments.length - 2));

    const badge = seg.eyebrow || seg.title || (type === 'hook' ? eyebrow : `0${index}`);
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
      bullets,
      highlight: seg.highlight || (type === 'hook' ? highlightPhrase : ''),
      wordTimings: Array.isArray(seg.wordTimings) ? seg.wordTimings : [],
    };
  });

  const beatMarkup = normalizedSegments
    .map((seg) => {
      if (seg.variant === 'hook') {
        return `
          <div class="beat beat-hook" id="${seg.id}" data-variant="hook">
            <div class="beat-bg paper-surface">
              <div class="paper-glow g1"></div>
              <div class="paper-glow g2"></div>
            </div>
            <div class="beat-inner hook-inner">
              <div class="eyebrow-chip">${escapeHtml(seg.badge)}</div>
              <h1 class="hero-headline ink-text">${buildHighlightedHeadline(seg.headline, seg.highlight, 'light')}</h1>
              ${seg.subtext ? `<p class="hero-sub ink-muted">${escapeHtml(seg.subtext)}</p>` : ''}
              <div class="brand-foot-tag">
                <span class="dot"></span>
                <span>${escapeHtml(brandName)}</span>
              </div>
            </div>
          </div>`;
      }

      if (seg.variant === 'outro') {
        return `
          <div class="beat beat-outro" id="${seg.id}" data-variant="outro">
            <div class="beat-bg dark-surface">
              <div class="horizon-glow"></div>
            </div>
            <div class="orbit-rings">
              <div class="ring r1"></div>
              <div class="ring r2"></div>
              <div class="ring r3"></div>
            </div>
            <div class="beat-inner outro-inner">
              <div class="brand-crest">${escapeHtml(brandName.slice(0, 2).toUpperCase())}</div>
              <div class="outro-brand">${escapeHtml(brandName)}</div>
              <h2 class="outro-headline">${buildHighlightedHeadline(seg.headline, seg.highlight, 'dark')}</h2>
              <div class="cta-pill">
                <span class="cta-sweep"></span>
                <span>${escapeHtml(outroCta || seg.subtext || 'Follow for more')}</span>
              </div>
            </div>
          </div>`;
      }

      if (seg.variant === 'card3d') {
        return `
          <div class="beat beat-card3d" id="${seg.id}" data-variant="card3d">
            <div class="beat-bg dark-surface">
              <div class="horizon-glow"></div>
            </div>
            <div class="beat-inner card3d-inner">
              <div class="step-pill">${escapeHtml(seg.badge)}</div>
              <h2 class="scene-headline">${buildHighlightedHeadline(seg.headline, seg.highlight, 'dark')}</h2>
              <div class="perspective-wrap">
                <div class="glass-card">
                  <div class="card-head">
                    ${buildSegmentSvgIcon('card3d', palette.accentLit)}
                    ${seg.stat ? `<span class="card-stat">${escapeHtml(seg.stat)}</span>` : '<span class="card-badge">LIVE SIGNAL</span>'}
                  </div>
                  ${
                    seg.bullets.length
                      ? `<ul class="card-bullets">${seg.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
                      : `<p class="card-copy">${escapeHtml(seg.subtext || seg.headline)}</p>`
                  }
                </div>
              </div>
            </div>
          </div>`;
      }

      if (seg.variant === 'split') {
        return `
          <div class="beat beat-split" id="${seg.id}" data-variant="split">
            <div class="split-top">
              <div class="paper-glow g1"></div>
              <div class="split-top-inner">
                <div class="eyebrow-chip">${escapeHtml(seg.badge)}</div>
                <h2 class="scene-headline ink-text">${buildHighlightedHeadline(seg.headline, seg.highlight, 'light')}</h2>
              </div>
            </div>
            <div class="split-bottom">
              <div class="split-divider"></div>
              <div class="split-bottom-inner">
                <div class="split-icon-badge">${buildSegmentSvgIcon('split', palette.accentLit)}</div>
                ${
                  seg.bullets.length
                    ? `<div class="split-points">${seg.bullets.map((b) => `<div class="split-point"><span></span><p>${escapeHtml(b)}</p></div>`).join('')}</div>`
                    : `<p class="split-copy">${escapeHtml(seg.subtext || brandSubtitle || 'Consistent execution compounds authority.')}</p>`
                }
              </div>
            </div>
          </div>`;
      }

      if (seg.variant === 'orbit') {
        return `
          <div class="beat beat-orbit" id="${seg.id}" data-variant="orbit">
            <div class="beat-bg primary-surface">
              <div class="primary-orb"></div>
            </div>
            <div class="beat-inner orbit-inner">
              <div class="orbit-emblem">${buildSegmentSvgIcon('orbit', '#FFFFFF')}</div>
              <div class="step-pill light">${escapeHtml(seg.badge)}</div>
              <h2 class="scene-headline on-primary">${buildHighlightedHeadline(seg.headline, seg.highlight, 'dark')}</h2>
              ${seg.subtext ? `<p class="scene-sub on-primary-sub">${escapeHtml(seg.subtext)}</p>` : ''}
            </div>
          </div>`;
      }

      return `
        <div class="beat beat-editorial" id="${seg.id}" data-variant="editorial">
          <div class="beat-bg paper-surface">
            <div class="paper-glow g2"></div>
          </div>
          <div class="beat-inner editorial-inner">
            <div class="editorial-rail"></div>
            <div class="eyebrow-chip">${escapeHtml(seg.badge)}</div>
            <h2 class="scene-headline ink-text">${buildHighlightedHeadline(seg.headline, seg.highlight, 'light')}</h2>
            ${
              seg.bullets.length
                ? `<div class="editorial-list">${seg.bullets.map((b) => `<div class="editorial-row"><i></i><span>${escapeHtml(b)}</span></div>`).join('')}</div>`
                : seg.subtext
                  ? `<p class="hero-sub ink-muted">${escapeHtml(seg.subtext)}</p>`
                  : ''
            }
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
  --paper-base: ${palette.paperBase};
  --paper-alt: ${palette.paperAlt};
  --ink: ${palette.ink};
}
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body {
  width: 720px;
  height: 1280px;
  overflow: hidden;
  background: var(--dark-base);
  font-family: "Plus Jakarta Sans", "Inter", "Segoe UI", "DejaVu Sans", system-ui, sans-serif;
  color: #F8FAFC;
}
#svg-filters { position: fixed; width: 0; height: 0; opacity: 0; pointer-events: none; }
#stage {
  position: relative;
  width: 720px;
  height: 1280px;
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
  width: 720px;
  height: 1280px;
  pointer-events: none;
  z-index: 2;
  mix-blend-mode: screen;
}
#beats {
  position: absolute;
  inset: 0;
  z-index: 1;
}
.beat {
  position: absolute;
  inset: 0;
  opacity: 0;
  visibility: hidden;
  overflow: hidden;
}
.beat-bg {
  position: absolute;
  inset: -40px;
}
.paper-surface {
  background: linear-gradient(165deg, var(--paper-base) 0%, var(--paper-alt) 100%);
}
.paper-glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}
.paper-glow.g1 {
  width: 680px;
  height: 680px;
  left: -200px;
  top: -180px;
  background: radial-gradient(circle, color-mix(in srgb, var(--accent-lit) 28%, transparent) 0%, transparent 68%);
}
.paper-glow.g2 {
  width: 620px;
  height: 620px;
  right: -180px;
  bottom: -140px;
  background: radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent) 0%, transparent 68%);
}
.dark-surface {
  background: radial-gradient(circle at 50% 24%, var(--dark-surface) 0%, var(--dark-base) 78%);
}
.horizon-glow {
  position: absolute;
  left: -10%;
  right: -10%;
  bottom: -120px;
  height: 640px;
  background: radial-gradient(70% 55% at 50% 90%, color-mix(in srgb, var(--accent-lit) 32%, transparent), transparent 72%);
}
.primary-surface {
  background: linear-gradient(155deg, color-mix(in srgb, var(--accent) 88%, #020617) 0%, var(--dark-base) 92%);
}
.primary-orb {
  position: absolute;
  width: 640px;
  height: 640px;
  left: 40px;
  top: 220px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--accent-lit) 36%, transparent) 0%, transparent 68%);
}
.beat-inner {
  position: relative;
  z-index: 3;
  height: 100%;
  padding: 120px 52px 260px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.ink-text { color: var(--ink); }
.ink-muted { color: color-mix(in srgb, var(--ink) 74%, transparent); }
.eyebrow-chip {
  align-self: flex-start;
  padding: 10px 18px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  border: 1.5px solid color-mix(in srgb, var(--accent) 32%, transparent);
  color: var(--accent);
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  margin-bottom: 26px;
}
.step-pill {
  align-self: flex-start;
  padding: 9px 18px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: var(--accent-lit);
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  margin-bottom: 22px;
}
.step-pill.light {
  background: rgba(255, 255, 255, 0.14);
  color: #FFFFFF;
}
.hero-headline {
  font-size: 64px;
  line-height: 1.07;
  font-weight: 900;
  letter-spacing: -0.025em;
  margin-bottom: 26px;
}
.scene-headline {
  font-size: 52px;
  line-height: 1.1;
  font-weight: 800;
  letter-spacing: -0.02em;
  margin-bottom: 24px;
}
.on-primary { color: #FFFFFF; }
.on-primary-sub { color: rgba(255, 255, 255, 0.85); }
.hero-sub, .scene-sub {
  font-size: 26px;
  line-height: 1.42;
  font-weight: 500;
  max-width: 590px;
}
.brand-foot-tag {
  margin-top: 44px;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
  opacity: 0.85;
}
.brand-foot-tag .dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--accent);
}
.bm-wd {
  display: inline-block;
  overflow: hidden;
  vertical-align: bottom;
  padding-bottom: 0.06em;
  margin-right: 0.14em;
}
.bm-ch {
  display: inline-block;
  will-change: transform, opacity;
}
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
}
.hl-pill.light .hl-bg {
  background: linear-gradient(100deg, var(--accent), var(--accent-lit));
}
.hl-pill.dark .hl-bg {
  background: linear-gradient(100deg, var(--accent-lit), var(--accent));
}
.hl-pill .hl-txt {
  position: relative;
  color: #FFFFFF;
}
.perspective-wrap {
  perspective: 1400px;
  margin-top: 12px;
}
.glass-card {
  border-radius: 26px;
  padding: 32px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.04));
  border: 1.5px solid rgba(255, 255, 255, 0.22);
  box-shadow: 0 28px 60px rgba(0, 0, 0, 0.45);
  transform-origin: 50% 60%;
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}
.motif-svg { width: 52px; height: 52px; }
.card-stat {
  padding: 8px 16px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--accent-lit) 20%, transparent);
  color: var(--accent-lit);
  font-size: 20px;
  font-weight: 800;
}
.card-badge {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: var(--accent-lit);
}
.card-copy {
  font-size: 27px;
  line-height: 1.42;
  color: rgba(248, 250, 252, 0.92);
  font-weight: 500;
}
.card-bullets {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.card-bullets li {
  font-size: 24px;
  line-height: 1.35;
  color: #F8FAFC;
  padding-left: 24px;
  position: relative;
}
.card-bullets li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 10px;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  background: var(--accent-lit);
}
.beat-split {
  display: flex;
  flex-direction: column;
}
.split-top {
  position: relative;
  height: 56%;
  background: linear-gradient(165deg, var(--paper-base), var(--paper-alt));
  overflow: hidden;
  display: flex;
  align-items: flex-end;
  padding: 96px 52px 44px;
}
.split-top-inner { position: relative; z-index: 2; }
.split-bottom {
  position: relative;
  height: 44%;
  background: linear-gradient(165deg, var(--dark-surface), var(--dark-base));
  padding: 40px 52px 230px;
}
.split-divider {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 6px;
  background: linear-gradient(90deg, var(--accent), var(--accent-lit));
  transform-origin: 0 50%;
}
.split-bottom-inner {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.split-icon-badge {
  width: 68px;
  height: 68px;
  border-radius: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
}
.split-copy {
  font-size: 27px;
  line-height: 1.42;
  color: rgba(248, 250, 252, 0.92);
}
.split-points {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.split-point {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  font-size: 24px;
  line-height: 1.35;
  color: #F8FAFC;
}
.split-point span {
  width: 10px;
  height: 10px;
  margin-top: 10px;
  border-radius: 50%;
  background: var(--accent-lit);
  flex-shrink: 0;
}
.orbit-inner { align-items: flex-start; }
.orbit-emblem {
  width: 92px;
  height: 92px;
  border-radius: 26px;
  background: rgba(255, 255, 255, 0.12);
  border: 1.5px solid rgba(255, 255, 255, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 28px;
}
.editorial-inner { position: relative; padding-left: 72px; }
.editorial-rail {
  position: absolute;
  left: 44px;
  top: 150px;
  bottom: 280px;
  width: 5px;
  border-radius: 4px;
  background: linear-gradient(180deg, var(--accent), var(--accent-lit));
  transform-origin: 50% 0%;
}
.editorial-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 8px;
}
.editorial-row {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 25px;
  line-height: 1.35;
  color: var(--ink);
  font-weight: 600;
}
.editorial-row i {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background: var(--accent);
  flex-shrink: 0;
}
.outro-inner {
  align-items: center;
  text-align: center;
  padding: 120px 52px 240px;
}
.orbit-rings {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 1;
}
.orbit-rings .ring {
  position: absolute;
  border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--accent-lit) 28%, transparent);
}
.orbit-rings .r1 { width: 340px; height: 340px; }
.orbit-rings .r2 { width: 520px; height: 520px; border-style: dashed; }
.orbit-rings .r3 { width: 700px; height: 700px; opacity: 0.55; }
.brand-crest {
  width: 112px;
  height: 112px;
  border-radius: 30px;
  background: linear-gradient(145deg, var(--accent), var(--accent-lit));
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  font-weight: 900;
  color: #FFFFFF;
  box-shadow: 0 24px 48px color-mix(in srgb, var(--accent) 45%, transparent);
  margin-bottom: 24px;
}
.outro-brand {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--accent-lit);
  margin-bottom: 18px;
}
.outro-headline {
  font-size: 48px;
  line-height: 1.12;
  font-weight: 800;
  color: #FFFFFF;
  margin-bottom: 34px;
}
.cta-pill {
  position: relative;
  overflow: hidden;
  padding: 18px 36px;
  border-radius: 999px;
  background: linear-gradient(95deg, var(--accent), var(--accent-lit));
  font-size: 23px;
  font-weight: 800;
  color: #FFFFFF;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.35);
}
.cta-sweep {
  position: absolute;
  inset: 0;
  width: 45%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent);
  transform: translateX(-140%) skewX(-18deg);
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
.vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  background: radial-gradient(ellipse 84% 76% at 50% 48%, transparent 56%, rgba(0, 0, 0, 0.34) 100%);
}
#caption-wrap {
  position: absolute;
  left: 36px;
  right: 36px;
  bottom: 108px;
  z-index: 30;
  display: flex;
  justify-content: center;
  pointer-events: none;
  opacity: 0;
}
#caption-pill {
  max-width: 648px;
  padding: 14px 24px;
  border-radius: 18px;
  background: rgba(7, 14, 26, 0.84);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
  font-size: 27px;
  line-height: 1.3;
  font-weight: 800;
  text-align: center;
  color: rgba(248, 250, 252, 0.85);
}
#caption-pill .cw {
  display: inline-block;
  margin: 0 5px;
  transition: none;
}
#caption-pill .cw.active {
  color: var(--accent-lit);
  transform: scale(1.06);
}
</style>
</head>
<body>
<svg id="svg-filters"><defs>
  <filter id="motion-blur" x="-40%" y="-40%" width="180%" height="180%">
    <feGaussianBlur id="motion-blur-node" stdDeviation="0 0" />
  </filter>
</defs></svg>

<div id="stage">
  <div id="world">
    <div id="beats">${beatMarkup}</div>
    <canvas id="bg-canvas" width="720" height="1280"></canvas>
  </div>
  <div id="light-sweep"></div>
  <div class="vignette"></div>
  <div id="caption-wrap"><div id="caption-pill"></div></div>
</div>

<script>${gsapSource}</script>
<script>
(() => {
  const DATA = ${safeJson};
  const W = 720, H = 1280, DURATION = DATA.duration;
  const world = document.getElementById('world');
  const sweep = document.getElementById('light-sweep');
  const blurNode = document.getElementById('motion-blur-node');
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas.getContext('2d');
  const captionWrap = document.getElementById('caption-wrap');
  const captionPill = document.getElementById('caption-pill');

  // Seeded particles drawn deterministically as f(t) so headless frame stepping is 100% consistent.
  const particles = Array.from({ length: 34 }, (_, idx) => ({
    x: ((idx * 173) % 680) + 20,
    y: ((idx * 251) % 1200) + 40,
    r: 1.8 + (idx % 4) * 0.9,
    speed: 0.4 + (idx % 5) * 0.16,
    phase: idx * 0.77,
  }));

  function drawProceduralAtmosphere(t) {
    ctx.clearRect(0, 0, W, H);
    // Subtle breathing horizon grid lines
    const gridAlpha = 0.055 + 0.025 * Math.sin(t * 0.9);
    ctx.strokeStyle = 'rgba(148, 163, 184, ' + gridAlpha.toFixed(3) + ')';
    ctx.lineWidth = 1;
    const shiftY = (t * 22) % 72;
    for (let y = shiftY; y < H; y += 72) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    for (let x = 36; x < W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    // Floating ambient nodes driven strictly by time t
    for (const p of particles) {
      const py = (p.y - t * 28 * p.speed + H * 4) % H;
      const px = p.x + Math.sin(t * 0.7 + p.phase) * 18;
      const alpha = 0.18 + 0.28 * Math.abs(Math.sin(t * 1.1 + p.phase));
      ctx.fillStyle = 'rgba(56, 189, 248, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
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
      return relMs >= sMs && relMs < eMs;
    });
    if (activeIdx === -1) {
      activeIdx = words.findLastIndex((w) => relMs >= (w.startMs ?? (w.startSec ?? 0) * 1000));
    }
    if (activeIdx < 0) activeIdx = 0;

    const windowSize = 5;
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
    const badge = el.querySelector('.eyebrow-chip, .step-pill');
    const sub = el.querySelector('.hero-sub, .scene-sub');

    tl.set(el, { autoAlpha: 1, zIndex: 5 + idx }, at);

    // Non-repetitive camera rig impulse & directional SVG blur pulse at beat entry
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
      { scale: cam.toScale, x: 0, y: 0, rotation: 0, duration: Math.min(1.1, dur * 0.45), ease: 'power3.out' },
      at
    );

    // Slow camera creep during the hold so every frame breathes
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
          duration: 0.38,
          ease: 'power2.out',
          onUpdate() {
            blurNode.setAttribute('stdDeviation', (blurProxy.v * 0.85).toFixed(2) + ' ' + (blurProxy.v * 0.15).toFixed(2));
          },
        },
        at
      );
      tl.set(el, { filter: 'none' }, at + 0.39);

      // Alternating light-sweep lens pass every other transition
      if (idx % 2 === 1) {
        tl.fromTo(
          sweep,
          { x: -340, y: -60, opacity: 0 },
          { x: 520, y: 220, opacity: 0.42, duration: 0.45, ease: 'sine.out', immediateRender: false },
          Math.max(0, at - 0.12)
        );
        tl.to(sweep, { opacity: 0, duration: 0.45, ease: 'sine.in' }, at + 0.32);
      }
    }

    if (badge) {
      tl.from(badge, { y: -22, opacity: 0, duration: 0.45, ease: 'back.out(1.6)' }, at + 0.06);
    }

    // Distinct text entrance doors (cycled across beats)
    const door = idx % 4;
    if (words.length) {
      if (door === 0) {
        tl.from(words, { yPercent: 115, opacity: 0, duration: 0.55, stagger: 0.045, ease: 'power4.out' }, at + 0.12);
      } else if (door === 1) {
        tl.from(words, { x: -44, opacity: 0, duration: 0.5, stagger: 0.04, ease: 'power3.out' }, at + 0.14);
      } else if (door === 2) {
        tl.from(words, { scale: 0.74, opacity: 0, duration: 0.48, stagger: 0.042, ease: 'back.out(1.7)' }, at + 0.12);
      } else {
        tl.from(words, { yPercent: -110, rotationX: -65, opacity: 0, duration: 0.55, stagger: 0.045, ease: 'power3.out' }, at + 0.12);
      }
    }

    if (hlBg) {
      tl.fromTo(hlBg, { scaleX: 0 }, { scaleX: 1, duration: 0.52, ease: 'power3.inOut' }, at + 0.38);
    }
    if (sub) {
      tl.from(sub, { y: 24, opacity: 0, duration: 0.55, ease: 'power2.out' }, at + 0.45);
    }

    // Layout-specific choreography
    if (seg.variant === 'card3d') {
      const card = el.querySelector('.glass-card');
      const rows = el.querySelectorAll('.card-bullets li');
      if (card) {
        tl.from(card, { y: 80, rotationX: 28, rotationY: -12, scale: 0.9, opacity: 0, duration: 0.7, ease: 'power3.out' }, at + 0.25);
        tl.to(card, { rotationY: 4, rotationX: -3, duration: Math.max(0.8, dur - 0.8), ease: 'sine.inOut' }, at + 0.9);
      }
      if (rows.length) {
        tl.from(rows, { x: -24, opacity: 0, duration: 0.45, stagger: 0.14, ease: 'power2.out' }, at + 0.55);
      }
    } else if (seg.variant === 'split') {
      const top = el.querySelector('.split-top');
      const bot = el.querySelector('.split-bottom');
      const div = el.querySelector('.split-divider');
      const pts = el.querySelectorAll('.split-point');
      if (top) tl.from(top, { yPercent: -25, duration: 0.65, ease: 'power3.out' }, at);
      if (bot) tl.from(bot, { yPercent: 30, duration: 0.65, ease: 'power3.out' }, at + 0.05);
      if (div) tl.from(div, { scaleX: 0, duration: 0.6, ease: 'power3.inOut' }, at + 0.22);
      if (pts.length) tl.from(pts, { x: 32, opacity: 0, duration: 0.45, stagger: 0.14, ease: 'power2.out' }, at + 0.42);
    } else if (seg.variant === 'orbit') {
      const emblem = el.querySelector('.orbit-emblem');
      if (emblem) {
        tl.from(emblem, { scale: 0.4, rotation: -35, opacity: 0, duration: 0.6, ease: 'back.out(1.8)' }, at + 0.08);
      }
    } else if (seg.variant === 'editorial') {
      const rail = el.querySelector('.editorial-rail');
      const rows = el.querySelectorAll('.editorial-row');
      if (rail) tl.from(rail, { scaleY: 0, duration: 0.75, ease: 'power3.out' }, at + 0.08);
      if (rows.length) tl.from(rows, { x: -28, opacity: 0, duration: 0.42, stagger: 0.15, ease: 'power2.out' }, at + 0.42);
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
      if (cta) tl.from(cta, { y: 30, scale: 0.88, opacity: 0, duration: 0.55, ease: 'back.out(1.7)' }, at + 0.5);
      if (sweepCta) tl.to(sweepCta, { x: '280%', duration: 0.9, ease: 'power2.inOut' }, at + 1.05);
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
