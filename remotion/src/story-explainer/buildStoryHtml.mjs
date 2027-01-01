function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Editorial Storyteller HTML/GSAP stage renderer:
 * Real-world analogy scenes -> Blueprint architecture & fanout diagrams ->
 * Analogy distribution -> Split-screen VS trade-off -> Browser proof highlighter ->
 * Rotating comic sunburst interactive cliffhanger + crisp active-word yellow pill captions.
 */
export function buildStoryExplainerHtml({
  segments = [],
  brandName = 'Jawad Iqbal',
  brandSubtitle = '',
  brandType = 'PERSONAL',
  eyebrow = 'TECH STORY',
  videoTitle = '',
  highlightPhrase = '',
  subtitle = '',
  outroCta = '',
  engagementQuestion = '',
  vsTopLabel = 'CENTRALISED',
  vsTopPros = ['FAST', 'SIMPLE'],
  vsTopFailStamp = 'ALL STOPPED',
  vsBottomLabel = 'DISTRIBUTED',
  vsBottomConStamp = 'HARD TO BUILD',
  proofUrl = 'architecture.dev • 2026',
  proofExcerpt = 'Modern resilient apps distribute state and work across independent nodes so a single failure never stops every user.',
  proofHighlight = 'so a single failure never stops every user.',
  themeTokens = null,
  thumbnailSvg = '',
  totalDurationSec = 45,
  aspectRatio = '9:16',
  gsapSource = '',
} = {}) {
  const isLandscape = aspectRatio === '16:9';
  const width = isLandscape ? 1280 : 720;
  const height = isLandscape ? 720 : 1280;
  const safeDuration = Math.max(8, Number(totalDurationSec) || 45);
  const handleText =
    brandType === 'PERSONAL'
      ? '@jawadiqbal'
      : `@${String(brandName || 'brand').toLowerCase().replace(/[^a-z0-9]+/g, '')}`;

  const defaultModes = [
    'ANALOGY_LOCK',
    'SYSTEM_SINGLE',
    'SYSTEM_FANOUT',
    'ANALOGY_DISTRIBUTE',
    'PEER_MESH',
    'SPLIT_VS',
    'PROOF_BROWSER',
    'INTERACTIVE_CTA',
  ];

  const activeTheme = themeTokens && typeof themeTokens === 'object' ? {
    bg: themeTokens.bg || '#0D1117',
    surface: themeTokens.surface || '#111827',
    surfaceAlt: themeTokens.surfaceAlt || '#0F172A',
    gridLine: themeTokens.gridLine || 'rgba(56, 189, 248, 0.08)',
    textPrimary: themeTokens.textPrimary || '#F8FAFC',
    textSecondary: themeTokens.textSecondary || '#94A3B8',
    accent: themeTokens.accent || '#38BDF8',
    accentSecondary: themeTokens.accentSecondary || '#10B981',
    accentText: themeTokens.accentText || '#FFFFFF',
    highlight: themeTokens.highlight || '#FACC15',
    isDark: Boolean(themeTokens.isDark),
  } : null;

  const normalizedSegments = segments.map((seg, idx) => {
    const hasCustomSvg = Boolean(seg.customSvg && String(seg.customSvg).includes('<svg'));
    let mode = hasCustomSvg ? 'CUSTOM_SVG_STAGE' : seg.storyMode;
    if (!mode) {
      if (seg.type === 'hook' || idx === 0) mode = 'ANALOGY_LOCK';
      else if (seg.type === 'outro' || idx === segments.length - 1) mode = 'INTERACTIVE_CTA';
      else {
        const theme = String(seg.visualTheme || '').toUpperCase();
        if (theme === 'PROBLEM_CHAOS') mode = 'SYSTEM_FANOUT';
        else if (theme === 'GROWTH_METRICS') mode = 'SPLIT_VS';
        else if (theme === 'CODE_TERMINAL') mode = 'PROOF_BROWSER';
        else if (theme === 'NEURAL_NETWORK') mode = 'PEER_MESH';
        else mode = defaultModes[((idx - 1) % 5) + 1];
      }
    }
    return {
      index: idx,
      type: seg.type || (idx === 0 ? 'hook' : idx === segments.length - 1 ? 'outro' : 'scene'),
      mode,
      customSvg: hasCustomSvg ? String(seg.customSvg) : '',
      eyebrow: seg.eyebrow || (idx === 0 ? eyebrow : `0${idx}`),
      headline: seg.headline || videoTitle || 'One Point of Failure',
      highlight: seg.highlight || (idx === 0 ? highlightPhrase : ''),
      subtext: seg.subtext || (idx === 0 ? subtitle : ''),
      stat: seg.visualCodeOrStat || seg.stat || '',
      requestLabel: seg.requestLabel || 'request',
      responseLabel: seg.responseLabel || 'response',
      start: Number(seg.start ?? 0),
      end: Number(seg.end ?? safeDuration),
      duration: Math.max(1.5, Number(seg.duration ?? 4)),
      wordTimings: Array.isArray(seg.wordTimings) ? seg.wordTimings : [],
    };
  });

  const payloadJson = JSON.stringify({
    width,
    height,
    isLandscape,
    duration: safeDuration,
    brandName,
    brandSubtitle: brandSubtitle || (brandType === 'COMPANY' ? 'Tech & AI' : 'Software & AI'),
    handleText,
    themeTokens: activeTheme,
    thumbnailSvg: thumbnailSvg && String(thumbnailSvg).includes('<svg') ? String(thumbnailSvg) : '',
    engagementQuestion: engagementQuestion || outroCta || 'Which option wins? Comment A or B!',
    vsTopLabel: vsTopLabel || 'CENTRALISED',
    vsTopPros: Array.isArray(vsTopPros) && vsTopPros.length ? vsTopPros.slice(0, 2) : ['FAST', 'EASY'],
    vsTopFailStamp: vsTopFailStamp || 'ALL STOPPED',
    vsBottomLabel: vsBottomLabel || 'DECENTRALISED',
    vsBottomConStamp: vsBottomConStamp || 'HARD TO BUILD',
    proofUrl: proofUrl || 'engineering-notes.dev • 2026',
    proofExcerpt:
      proofExcerpt ||
      'Systems fail loudly when every user depends on a single hub. Distributed copies keep things running even when one node locks.',
    proofHighlight: proofHighlight || 'Distributed copies keep things running',
    segments: normalizedSegments,
  }).replaceAll('</script>', '<\\/script>');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(videoTitle || brandName)} — Story Explainer</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body {
  width: ${width}px;
  height: ${height}px;
  overflow: hidden;
  font-family: "Arial Narrow", "Plus Jakarta Sans", "Inter", "Segoe UI", "DejaVu Sans", sans-serif;
  background: #FBF7EE;
}
#stage {
  position: relative;
  width: ${width}px;
  height: ${height}px;
  overflow: hidden;
}
.scene-layer {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
  overflow: hidden;
}

/* Editorial backgrounds */
.bg-cream-grid {
  background-color: #FBF7EE;
  background-image:
    linear-gradient(to right, rgba(168, 152, 128, 0.16) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(168, 152, 128, 0.16) 1px, transparent 1px);
  background-size: 32px 32px;
}
.bg-blueprint {
  background-color: #0D1117;
  background-image:
    linear-gradient(to right, rgba(56, 189, 248, 0.08) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(56, 189, 248, 0.08) 1px, transparent 1px);
  background-size: 32px 32px;
}
.bg-split-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.split-top {
  height: ${isLandscape ? '48%' : '46%'};
  flex-shrink: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background-color: #FDF2F0;
  background-image:
    linear-gradient(to right, rgba(225, 29, 72, 0.07) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(225, 29, 72, 0.07) 1px, transparent 1px);
  background-size: 28px 28px;
  border-bottom: 4px solid #1E293B;
  padding: ${isLandscape ? '18px 48px 18px' : '136px 68px 22px'};
}
.split-bot {
  height: ${isLandscape ? '52%' : '54%'};
  flex-shrink: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: #0F766E;
  padding: ${isLandscape ? '22px 48px 86px' : '24px 68px 320px'};
}
.bg-sunburst {
  background: #BE185D;
}
.sunburst-rays {
  position: absolute;
  left: 50%;
  top: 44%;
  width: ${width * 2}px;
  height: ${width * 2}px;
  margin-left: -${width}px;
  margin-top: -${width}px;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(244, 63, 94, 0.55) 0deg 12deg,
    rgba(190, 24, 93, 0.35) 12deg 24deg
  );
}

/* Headlines & stamps */
.ed-head {
  font-weight: 900;
  text-transform: uppercase;
  line-height: 0.98;
  letter-spacing: -0.02em;
}
.ed-head-dark { color: #1E1B18; }
.ed-head-light { color: #F8FAFC; }
.hl-red { color: #E11D48; }
.hl-yellow { color: #FACC15; }
.hl-cyan { color: #38BDF8; }

.stamp-pill {
  display: inline-block;
  padding: 8px 18px;
  border-radius: 10px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  box-shadow: 0 8px 0 rgba(0,0,0,0.28);
}

/* Lower-third editorial caption bar + subtle handle pill */
#caption-dock {
  position: absolute;
  left: ${isLandscape ? 48 : 68}px;
  right: ${isLandscape ? 48 : 68}px;
  bottom: ${isLandscape ? 22 : 240}px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  z-index: 60;
  pointer-events: none;
}
#caption-bar {
  background: #111827;
  border-radius: 14px;
  padding: 7px 14px;
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 6px 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
  opacity: 0;
  max-width: ${isLandscape ? 820 : 550}px;
}
#caption-bar .cw {
  display: inline-block;
  padding: 2px 5px;
  border-radius: 7px;
  font-family: "Inter", "Plus Jakarta Sans", "DejaVu Sans", sans-serif;
  font-size: ${isLandscape ? 25 : 24}px;
  font-weight: 900;
  line-height: 1.15;
  color: #FFFFFF;
}
#caption-bar .cw.active {
  background: #FACC15;
  color: #111827;
  padding: 2px 9px;
}
#handle-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 12px 4px 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  border: 1.5px solid #1E293B;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}
#handle-av {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #111827;
  color: #FACC15;
  font-size: 9px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
}
#handle-txt {
  font-family: "Inter", "DejaVu Sans", sans-serif;
  font-size: 11px;
  font-weight: 800;
  color: #111827;
}
#prog-strip {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 4px;
  width: 0%;
  background: #FACC15;
  z-index: 70;
}
</style>
</head>
<body>
<div id="stage">
  <div id="scenes-host"></div>
  <div id="cover-flash" style="position:absolute;inset:0;z-index:85;pointer-events:none;opacity:0;display:flex;align-items:center;justify-content:center;background:#0D1117;"></div>
  <div id="caption-dock">
    <div id="caption-bar"></div>
    <div id="handle-pill">
      <div id="handle-av">JI</div>
      <span id="handle-txt">${escapeHtml(handleText)}</span>
    </div>
  </div>
  <div id="prog-strip"></div>
</div>

<script>${gsapSource}</script>
<script>
(function () {
  const DATA = ${payloadJson};
  const W = DATA.width;
  const H = DATA.height;
  const L = DATA.isLandscape;
  const host = document.getElementById('scenes-host');
  const coverFlash = document.getElementById('cover-flash');
  if (DATA.thumbnailSvg && coverFlash) {
    coverFlash.innerHTML = DATA.thumbnailSvg;
    const covSvg = coverFlash.querySelector('svg');
    if (covSvg) {
      covSvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      covSvg.style.width = '100%';
      covSvg.style.height = '100%';
    }
  }
  const capBar = document.getElementById('caption-bar');
  const progStrip = document.getElementById('prog-strip');
  const av = document.getElementById('handle-av');
  av.textContent = (DATA.brandName || 'JI').split(/\\s+/).slice(0,2).map(s => s[0] || '').join('').toUpperCase() || 'JI';

  function esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlightHeadline(text, phrase, hlClass) {
    const raw = String(text || '');
    if (!phrase) {
      const parts = raw.trim().split(/\\s+/);
      if (parts.length <= 2) return esc(raw);
      const cut = Math.max(1, parts.length - 2);
      return esc(parts.slice(0, cut).join(' ')) + ' <span class="' + hlClass + '">' + esc(parts.slice(cut).join(' ')) + '</span>';
    }
    const idx = raw.toLowerCase().indexOf(String(phrase).toLowerCase());
    if (idx === -1) return esc(raw);
    const before = raw.slice(0, idx);
    const match = raw.slice(idx, idx + phrase.length);
    const after = raw.slice(idx + phrase.length);
    return esc(before) + '<span class="' + hlClass + '">' + esc(match) + '</span>' + esc(after);
  }

  function houseSvg(x, y, scale, roofColor, wallColor, hasDoc) {
    const w = 88 * scale;
    const h = 76 * scale;
    return '<g transform="translate(' + x + ',' + y + ')">' +
      '<polygon points="0,' + (34*scale) + ' ' + (w/2) + ',0 ' + w + ',' + (34*scale) + '" fill="' + roofColor + '" stroke="#1E1B18" stroke-width="' + (4*scale) + '" stroke-linejoin="round"/>' +
      '<rect x="' + (10*scale) + '" y="' + (32*scale) + '" width="' + (w-20*scale) + '" height="' + (h-32*scale) + '" fill="' + wallColor + '" stroke="#1E1B18" stroke-width="' + (4*scale) + '" stroke-linejoin="round"/>' +
      (hasDoc
        ? '<rect x="' + (w/2 - 12*scale) + '" y="' + (40*scale) + '" width="' + (24*scale) + '" height="' + (28*scale) + '" rx="3" fill="#FFFBEB" stroke="#1E1B18" stroke-width="' + (2.5*scale) + '"/>' +
          '<line x1="' + (w/2 - 7*scale) + '" y1="' + (48*scale) + '" x2="' + (w/2 + 7*scale) + '" y2="' + (48*scale) + '" stroke="#E11D48" stroke-width="' + (2.5*scale) + '"/>' +
          '<line x1="' + (w/2 - 7*scale) + '" y1="' + (56*scale) + '" x2="' + (w/2 + 5*scale) + '" y2="' + (56*scale) + '" stroke="#1E1B18" stroke-width="' + (2*scale) + '"/>'
        : '<rect x="' + (w/2 - 11*scale) + '" y="' + (46*scale) + '" width="' + (22*scale) + '" height="' + (h-46*scale) + '" fill="#1E1B18" rx="3"/>') +
      '</g>';
  }

  function characterBustSvg(mood) {
    const mouth = mood === 'shocked'
      ? '<ellipse cx="70" cy="86" rx="7" ry="10" fill="#1E1B18"/>'
      : mood === 'happy'
        ? '<path d="M56 83 Q70 96 84 83" fill="none" stroke="#1E1B18" stroke-width="4" stroke-linecap="round"/>'
        : '<line x1="60" y1="86" x2="80" y2="86" stroke="#1E1B18" stroke-width="4" stroke-linecap="round"/>';
    return '<svg viewBox="0 0 140 155" width="100%" height="100%">' +
      '<path d="M22 152 C22 112 118 112 118 152 Z" fill="#EC4899" stroke="#1E1B18" stroke-width="5"/>' +
      '<path d="M30 68 C30 22 110 22 110 68 L114 114 C96 122 44 122 26 114 Z" fill="#F472B6" stroke="#1E1B18" stroke-width="5"/>' +
      '<ellipse cx="70" cy="70" rx="28" ry="30" fill="#FDE6D0" stroke="#1E1B18" stroke-width="4.5"/>' +
      '<circle cx="58" cy="67" r="7.5" fill="none" stroke="#1E1B18" stroke-width="3.2"/>' +
      '<circle cx="82" cy="67" r="7.5" fill="none" stroke="#1E1B18" stroke-width="3.2"/>' +
      '<line x1="65.5" y1="67" x2="74.5" y2="67" stroke="#1E1B18" stroke-width="3"/>' +
      '<circle cx="58" cy="67" r="2.6" fill="#1E1B18"/>' +
      '<circle cx="82" cy="67" r="2.6" fill="#1E1B18"/>' +
      mouth +
      '</svg>';
  }

  function padlockSvg() {
    return '<svg viewBox="0 0 120 140" width="100%" height="100%">' +
      '<path d="M34 62 V38 C34 18 86 18 86 38 V62" fill="none" stroke="#1E1B18" stroke-width="12" stroke-linecap="round"/>' +
      '<path d="M34 62 V38 C34 18 86 18 86 38 V62" fill="none" stroke="#E2E8F0" stroke-width="6" stroke-linecap="round"/>' +
      '<rect x="18" y="56" width="84" height="72" rx="14" fill="#F8FAFC" stroke="#1E1B18" stroke-width="7"/>' +
      '<circle cx="60" cy="86" r="10" fill="#1E1B18"/>' +
      '<path d="M55 92 L52 112 H68 L65 92 Z" fill="#1E1B18"/>' +
      '</svg>';
  }

  const masterTl = gsap.timeline({ paused: true });

  DATA.segments.forEach((seg, idx) => {
    const el = document.createElement('div');
    el.className = 'scene-layer';
    el.id = 'sc-' + idx;
    const dur = seg.duration;
    const t0 = seg.start;

    if (seg.mode === 'CUSTOM_SVG_STAGE' && seg.customSvg) {
      const th = DATA.themeTokens || {
        bg: idx === 0 ? '#FBF7EE' : '#0D1117',
        surface: idx === 0 ? '#FFFFFF' : '#111827',
        gridLine: idx === 0 ? 'rgba(168,152,128,0.16)' : 'rgba(56,189,248,0.08)',
        textPrimary: idx === 0 ? '#1E1B18' : '#F8FAFC',
        textSecondary: idx === 0 ? '#475569' : '#94A3B8',
        accent: idx === 0 ? '#E11D48' : '#38BDF8',
        accentSecondary: '#10B981',
        highlight: '#FACC15',
      };
      el.style.backgroundColor = th.bg;
      el.style.backgroundImage =
        'linear-gradient(to right, ' + th.gridLine + ' 1px, transparent 1px),' +
        'linear-gradient(to bottom, ' + th.gridLine + ' 1px, transparent 1px)';
      el.style.backgroundSize = '32px 32px';

      el.innerHTML =
        '<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:' + (L ? '28px 54px 96px' : '140px 68px 320px') + ';">' +
          '<div style="display:flex;flex-direction:column;align-items:flex-start;gap:12px;">' +
            '<div style="font-family:monospace;font-size:15px;font-weight:900;letter-spacing:0.12em;color:' + th.accent + ';">' + esc(seg.eyebrow) + '</div>' +
            '<div class="cs-head ed-head" style="color:' + th.textPrimary + ';font-size:' + (L ? 38 : 40) + 'px;">' +
              highlightHeadline(seg.headline, seg.highlight, 'hl-custom') +
            '</div>' +
            (seg.subtext
              ? '<div style="display:inline-block;padding:6px 14px;border-radius:8px;background:' + th.surface + ';border:1.5px solid ' + th.accent + ';color:' + th.textPrimary + ';font-size:15px;font-weight:700;">' + esc(seg.subtext) + '</div>'
              : '') +
          '</div>' +
          '<div class="cs-svg-wrap" style="flex:1;display:flex;align-items:center;justify-content:center;padding:8px 0;">' +
            '<div style="width:100%;max-width:' + (L ? 680 : 560) + 'px;max-height:' + (L ? 360 : 440) + 'px;">' +
              seg.customSvg +
            '</div>' +
          '</div>' +
          (seg.stat
            ? '<div style="display:flex;justify-content:center;">' +
                '<div class="cs-stat stamp-pill" style="background:' + th.highlight + ';color:#111827;font-size:' + (L ? 17 : 19) + 'px;">' + esc(seg.stat) + '</div>' +
              '</div>'
            : '') +
        '</div>';

      const hlEl = el.querySelector('.hl-custom');
      if (hlEl) hlEl.style.color = th.accent;
      const svgRoot = el.querySelector('.cs-svg-wrap svg');
      if (svgRoot) {
        svgRoot.style.width = '100%';
        svgRoot.style.height = 'auto';
        svgRoot.style.maxHeight = L ? '350px' : '500px';
      }

      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelector('.cs-head'), { y: -22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.38, ease: 'back.out(1.6)' }, t0);
      const animIns = el.querySelectorAll('.anim-in');
      if (animIns.length) {
        masterTl.fromTo(animIns, { y: 20, scale: 0.88, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.42, stagger: 0.14, ease: 'back.out(1.7)' }, t0 + 0.15);
      } else {
        masterTl.fromTo(el.querySelector('.cs-svg-wrap'), { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'power3.out' }, t0 + 0.12);
      }
      const animFlows = el.querySelectorAll('.anim-flow');
      if (animFlows.length) {
        masterTl.fromTo(animFlows, { x: -12, opacity: 0 }, { x: 0, opacity: 1, duration: 0.48, stagger: 0.18, ease: 'power2.out' }, t0 + 0.38);
      }
      const animPulses = el.querySelectorAll('.anim-pulse');
      if (animPulses.length) {
        masterTl.fromTo(animPulses, { scale: 0.92 }, { scale: 1.05, duration: 0.55, yoyo: true, repeat: 1, ease: 'sine.inOut', transformOrigin: 'center center' }, t0 + 0.65);
      }
      const statEl = el.querySelector('.cs-stat');
      if (statEl) {
        masterTl.fromTo(statEl, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' }, t0 + Math.min(1.6, dur * 0.48));
      }
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    if (seg.mode === 'ANALOGY_LOCK' || seg.mode === 'ANALOGY_DISTRIBUTE') {
      const isDist = seg.mode === 'ANALOGY_DISTRIBUTE';
      el.classList.add('bg-cream-grid');
      const groundTop = L ? 410 : 540;
      const neighborColors = ['#F87171', '#38BDF8', '#86EFAC', '#C4B5FD'];
      el.innerHTML =
        '<div style="position:absolute;inset:0;top:' + groundTop + 'px;background:#C89457;border-top:4px solid #1E1B18;"></div>' +
        '<div style="position:absolute;top:' + (L?34:138) + 'px;left:' + (L?48:68) + 'px;right:' + (L?48:68) + 'px;display:flex;flex-direction:column;align-items:flex-start;gap:14px;z-index:5;">' +
          '<div class="an-head ed-head ed-head-dark" style="font-size:' + (L?42:40) + 'px;">' +
            highlightHeadline(seg.headline, seg.highlight, 'hl-red') +
          '</div>' +
          (seg.subtext
            ? '<div style="display:inline-block;padding:7px 14px;border-radius:8px;background:#1E1B18;color:#FEF3C7;font-size:15px;font-weight:800;">' + esc(seg.subtext) + '</div>'
            : '') +
        '</div>' +
        '<svg class="an-village" viewBox="0 0 720 680" style="position:absolute;left:' + (L?'0':'52px') + ';right:' + (L?'0':'52px') + ';top:' + (L?180:290) + 'px;width:' + (L?'100%':'calc(100% - 104px)') + ';height:' + (L?470:590) + 'px;">' +
          '<g class="nh-group">' +
            neighborColors.map((col, ni) =>
              '<g class="nh-' + ni + '" style="transition:filter 0.3s">' +
                houseSvg(68 + ni * 154, 175, 1.05, col, '#FEF3C7', false) +
                '<g class="copy-in-' + ni + '" style="opacity:0">' +
                  '<rect x="' + (96 + ni*154) + '" y="220" width="32" height="36" rx="4" fill="#FACC15" stroke="#1E1B18" stroke-width="3"/>' +
                '</g>' +
              '</g>'
            ).join('') +
          '</g>' +
          '<g class="hub-group">' +
            houseSvg(246, 290, 2.45, '#FACC15', '#FEF08A', true) +
          '</g>' +
          '<g class="fly-docs" style="opacity:' + (isDist ? 1 : 0) + '">' +
            [0,1,2,3].map((fi) =>
              '<rect class="fly-doc-' + fi + '" x="342" y="370" width="36" height="44" rx="5" fill="#FACC15" stroke="#1E1B18" stroke-width="3.5"/>'
            ).join('') +
          '</g>' +
        '</svg>' +
        '<div class="an-lock" style="position:absolute;left:' + (isDist ? '26%' : '50%') + ';top:' + (isDist ? (L?'42%':'44%') : (L?'54%':'53%')) + ';width:' + (isDist?84:124) + 'px;height:' + (isDist?98:144) + 'px;transform:translate(-50%,-50%) scale(0);z-index:12;">' +
          padlockSvg() +
        '</div>' +
        '<div class="an-char" style="position:absolute;right:' + (L?54:64) + 'px;bottom:' + (L?110:305) + 'px;width:112px;height:124px;z-index:15;">' +
          characterBustSvg(isDist ? 'happy' : 'shocked') +
        '</div>';

      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelector('.an-head'), { y: -26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'back.out(1.6)' }, t0);
      masterTl.fromTo(el.querySelector('.an-char'), { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power3.out' }, t0 + 0.15);

      if (isDist) {
        [0, 1, 2, 3].forEach((fi) => {
          const targets = [-240, -90, 65, 220];
          masterTl.fromTo(
            el.querySelector('.fly-doc-' + fi),
            { x: 0, y: 0, scale: 0.6, opacity: 1 },
            { x: targets[fi], y: -155, scale: 0.9, opacity: 0, duration: 0.65, ease: 'power2.out' },
            t0 + 0.35 + fi * 0.15
          );
          masterTl.to(el.querySelector('.copy-in-' + fi), { opacity: 1, duration: 0.25 }, t0 + 0.85 + fi * 0.15);
        });
        masterTl.to(el.querySelector('.nh-1'), { filter: 'grayscale(1) brightness(0.65)', duration: 0.35 }, t0 + Math.min(2.1, dur * 0.55));
        masterTl.to(el.querySelector('.an-lock'), { scale: 1, duration: 0.38, ease: 'back.out(2.1)' }, t0 + Math.min(2.15, dur * 0.58));
      } else {
        const lockTime = t0 + Math.min(1.65, dur * 0.48);
        masterTl.to(el.querySelectorAll('.nh-group, .hub-group'), { filter: 'grayscale(1) brightness(0.58)', duration: 0.4 }, lockTime);
        masterTl.to(el.querySelector('.an-lock'), { scale: 1, duration: 0.42, ease: 'back.out(2.2)' }, lockTime + 0.18);
      }
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    if (seg.mode === 'SYSTEM_SINGLE' || seg.mode === 'SYSTEM_FANOUT') {
      const isFan = seg.mode === 'SYSTEM_FANOUT';
      el.classList.add('bg-blueprint');
      const phoneGrid = isFan
        ? Array.from({ length: 10 }, (_, pi) => {
            const col = pi % 5;
            const row = Math.floor(pi / 5);
            const px = (L ? 320 : 88) + col * 116;
            const py = (L ? 110 : 210) + row * 124;
            return '<g class="fan-phone fan-p-' + pi + '">' +
              '<rect x="' + px + '" y="' + py + '" width="56" height="86" rx="8" fill="#0F172A" stroke="#38BDF8" stroke-width="3.5"/>' +
              '<rect x="' + (px+7) + '" y="' + (py+12) + '" width="42" height="58" rx="3" fill="#1E293B"/>' +
              '<line x1="' + (px+28) + '" y1="' + (py+92) + '" x2="360" y2="540" stroke="#F59E0B" stroke-width="2.5" stroke-dasharray="6 4"/>' +
            '</g>';
          }).join('')
        : '<g class="single-phone">' +
            '<rect x="296" y="135" width="128" height="205" rx="18" fill="#0F172A" stroke="#38BDF8" stroke-width="5"/>' +
            '<rect x="312" y="156" width="96" height="156" rx="6" fill="#1E293B"/>' +
            '<rect x="328" y="212" width="64" height="44" rx="8" fill="#0EA5E9"/>' +
            '<text x="360" y="241" text-anchor="middle" fill="#FFF" font-size="22" font-weight="900">APP</text>' +
          '</g>' +
          '<line class="req-line" x1="335" y1="355" x2="335" y2="520" stroke="#38BDF8" stroke-width="4"/>' +
          '<polygon points="325,512 345,512 335,530" fill="#38BDF8"/>' +
          '<text x="275" y="445" fill="#7DD3FC" font-size="22" font-weight="800">' + esc(seg.requestLabel) + '</text>' +
          '<circle class="req-dot" cx="335" cy="360" r="8" fill="#38BDF8"/>' +
          '<line class="res-line" x1="385" y1="530" x2="385" y2="365" stroke="#10B981" stroke-width="4"/>' +
          '<polygon points="375,373 395,373 385,355" fill="#10B981"/>' +
          '<text x="402" y="445" fill="#34D399" font-size="22" font-weight="800">' + esc(seg.responseLabel) + '</text>' +
          '<circle class="res-dot" cx="385" cy="525" r="8" fill="#10B981"/>';

      el.innerHTML =
        '<div style="position:absolute;top:' + (L?26:134) + 'px;left:' + (L?36:68) + 'px;display:flex;align-items:center;gap:10px;font-family:monospace;font-size:15px;font-weight:800;">' +
          '<span style="color:#94A3B8;">SYSTEM</span><span style="color:#334155;">|</span><span style="color:#38BDF8;">' + esc(seg.eyebrow) + '</span>' +
        '</div>' +
        '<div class="sy-head ed-head ed-head-light" style="position:absolute;top:' + (L?60:168) + 'px;left:' + (L?36:68) + 'px;right:' + (L?36:68) + 'px;font-size:' + (L?38:38) + 'px;">' +
          highlightHeadline(seg.headline, seg.highlight, 'hl-yellow') +
        '</div>' +
        '<svg viewBox="0 0 720 820" style="position:absolute;left:' + (L?'0':'52px') + ';right:' + (L?'0':'52px') + ';top:' + (L?90:215) + 'px;width:' + (L?'100%':'calc(100% - 104px)') + ';height:' + (L?540:715) + 'px;">' +
          phoneGrid +
          '<g class="srv-box">' +
            '<rect x="190" y="540" width="340" height="190" rx="18" fill="rgba(16,185,129,0.08)" stroke="#10B981" stroke-width="3.5"/>' +
            '<text x="360" y="576" text-anchor="middle" fill="#34D399" font-size="21" font-weight="800">' + esc(seg.keyPoint || 'Central Server') + '</text>' +
            [0,1,2].map((ri) =>
              '<g transform="translate(275,' + (596 + ri*38) + ')">' +
                '<rect width="170" height="28" rx="6" fill="#0F172A" stroke="#38BDF8" stroke-width="2.5"/>' +
                '<circle cx="20" cy="14" r="4" fill="#10B981"/>' +
                '<circle cx="34" cy="14" r="4" fill="#38BDF8"/>' +
              '</g>'
            ).join('') +
            (seg.stat
              ? '<text x="360" y="758" text-anchor="middle" fill="#FACC15" font-size="22" font-weight="900">' + esc(seg.stat) + '</text>'
              : '') +
          '</g>' +
          (isFan
            ? '<g class="crash-x" style="opacity:0;transform-origin:360px 635px;">' +
                '<circle cx="360" cy="635" r="56" fill="#DC2626" stroke="#FEE2E2" stroke-width="5"/>' +
                '<line x1="336" y1="611" x2="384" y2="659" stroke="#FFF" stroke-width="11" stroke-linecap="round"/>' +
                '<line x1="384" y1="611" x2="336" y2="659" stroke="#FFF" stroke-width="11" stroke-linecap="round"/>' +
              '</g>'
            : '') +
        '</svg>';

      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelector('.sy-head'), { y: -18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35 }, t0);
      if (isFan) {
        masterTl.fromTo(el.querySelectorAll('.fan-phone'), { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, stagger: 0.04, ease: 'back.out(1.6)' }, t0 + 0.15);
        masterTl.fromTo(el.querySelector('.crash-x'), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.38, ease: 'back.out(2.2)' }, t0 + Math.min(2.2, dur * 0.58));
      } else {
        masterTl.to(el.querySelector('.req-dot'), { attr: { cy: 520 }, duration: Math.min(1.4, dur * 0.4), ease: 'power1.inOut' }, t0 + 0.25);
        masterTl.to(el.querySelector('.res-dot'), { attr: { cy: 365 }, duration: Math.min(1.4, dur * 0.4), ease: 'power1.inOut' }, t0 + 0.45 + Math.min(1.1, dur * 0.3));
      }
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    if (seg.mode === 'PEER_MESH') {
      el.classList.add('bg-blueprint');
      const coords = [
        [360, 170, '#EF4444'],
        [185, 290, '#38BDF8'], [535, 290, '#10B981'],
        [120, 460, '#F59E0B'], [360, 420, '#A78BFA'], [600, 460, '#EC4899'],
        [200, 620, '#10B981'], [520, 620, '#38BDF8'],
        [360, 725, '#FACC15'],
      ];
      const edges = [
        [0,1],[0,2],[1,3],[1,4],[2,4],[2,5],[3,6],[4,6],[4,7],[5,7],[6,8],[7,8],[1,2],[6,7]
      ];
      el.innerHTML =
        '<div style="position:absolute;top:' + (L?26:134) + 'px;left:' + (L?36:68) + 'px;font-family:monospace;font-size:15px;font-weight:800;color:#10B981;">MESH TOPOLOGY | ' + esc(seg.eyebrow) + '</div>' +
        '<div class="pm-head ed-head ed-head-light" style="position:absolute;top:' + (L?60:168) + 'px;left:' + (L?36:68) + 'px;right:' + (L?36:68) + 'px;font-size:' + (L?38:38) + 'px;">' +
          highlightHeadline(seg.headline, seg.highlight, 'hl-cyan') +
        '</div>' +
        '<svg viewBox="0 0 720 820" style="position:absolute;left:' + (L?'0':'52px') + ';right:' + (L?'0':'52px') + ';top:' + (L?100:220) + 'px;width:' + (L?'100%':'calc(100% - 104px)') + ';height:' + (L?520:700) + 'px;">' +
          edges.map(([a,b]) =>
            '<line class="mesh-edge" x1="' + coords[a][0] + '" y1="' + coords[a][1] + '" x2="' + coords[b][0] + '" y2="' + coords[b][1] + '" stroke="#06B6D4" stroke-width="3" stroke-opacity="0.65"/>'
          ).join('') +
          coords.map(([cx, cy, col], ni) =>
            '<g class="mesh-node" style="transform-origin:' + cx + 'px ' + cy + 'px;">' +
              houseSvg(cx - 44, cy - 38, 1.0, col, '#F8FAFC', true) +
            '</g>'
          ).join('') +
        '</svg>';

      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelectorAll('.mesh-edge'), { strokeDasharray: '300', strokeDashoffset: 300 }, { strokeDashoffset: 0, duration: 0.7, stagger: 0.03 }, t0 + 0.15);
      masterTl.fromTo(el.querySelectorAll('.mesh-node'), { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.42, stagger: 0.05, ease: 'back.out(1.8)' }, t0 + 0.1);
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    if (seg.mode === 'SPLIT_VS') {
      el.innerHTML =
        '<div class="bg-split-wrap">' +
          '<div class="split-top">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">' +
              '<div class="ed-head hl-red" style="font-size:' + (L?32:40) + 'px;max-width:52%;">' + esc(DATA.vsTopLabel) + '</div>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">' +
                DATA.vsTopPros.map((p, pi) =>
                  '<span class="vs-pro vs-pro-' + pi + '" style="padding:5px 12px;border-radius:999px;background:#DCFCE7;border:2px solid #166534;color:#166534;font-size:14px;font-weight:900;">✓ ' + esc(p) + '</span>'
                ).join('') +
              '</div>' +
            '</div>' +
            '<div style="position:relative;flex:1;display:flex;align-items:center;justify-content:center;">' +
              '<svg viewBox="0 0 640 210" style="width:100%;max-height:' + (L?155:230) + 'px;">' +
                '<rect x="70" y="28" width="38" height="58" rx="6" fill="#0F172A" stroke="#1E293B" stroke-width="3"/>' +
                '<rect x="70" y="124" width="38" height="58" rx="6" fill="#0F172A" stroke="#1E293B" stroke-width="3"/>' +
                '<rect x="530" y="28" width="38" height="58" rx="6" fill="#0F172A" stroke="#1E293B" stroke-width="3"/>' +
                '<rect x="530" y="124" width="38" height="58" rx="6" fill="#0F172A" stroke="#1E293B" stroke-width="3"/>' +
                '<line x1="108" y1="58" x2="290" y2="105" stroke="#475569" stroke-width="3"/>' +
                '<line x1="108" y1="152" x2="290" y2="105" stroke="#475569" stroke-width="3"/>' +
                '<line x1="530" y1="58" x2="350" y2="105" stroke="#475569" stroke-width="3"/>' +
                '<line x1="530" y1="152" x2="350" y2="105" stroke="#475569" stroke-width="3"/>' +
                '<rect x="282" y="65" width="76" height="80" rx="10" fill="#1E293B"/>' +
              '</svg>' +
              '<div class="vs-lock" style="position:absolute;left:50%;top:50%;width:64px;height:74px;transform:translate(-50%,-50%) scale(0);">' + padlockSvg() + '</div>' +
            '</div>' +
            '<div style="display:flex;justify-content:center;padding-bottom:6px;">' +
              '<div class="vs-fail stamp-pill" style="transform:rotate(-2.5deg) scale(0);background:#E11D48;color:#FFF;font-size:19px;">' + esc(DATA.vsTopFailStamp) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="split-bot">' +
            '<div class="ed-head hl-yellow" style="font-size:' + (L?32:40) + 'px;">' + esc(DATA.vsBottomLabel) + '</div>' +
            '<div style="flex:1;display:flex;align-items:center;justify-content:center;">' +
              '<svg viewBox="0 0 640 205" style="width:100%;max-height:' + (L?140:205) + 'px;">' +
                '<line x1="150" y1="54" x2="320" y2="54" stroke="#A7F3D0" stroke-width="3"/>' +
                '<line x1="320" y1="54" x2="490" y2="54" stroke="#A7F3D0" stroke-width="3"/>' +
                '<line x1="150" y1="54" x2="235" y2="144" stroke="#A7F3D0" stroke-width="3"/>' +
                '<line x1="320" y1="54" x2="235" y2="144" stroke="#A7F3D0" stroke-width="3"/>' +
                '<line x1="320" y1="54" x2="405" y2="144" stroke="#A7F3D0" stroke-width="3"/>' +
                '<line x1="490" y1="54" x2="405" y2="144" stroke="#A7F3D0" stroke-width="3"/>' +
                houseSvg(114, 18, 0.85, '#F87171', '#FEF3C7', false) +
                houseSvg(284, 18, 0.85, '#38BDF8', '#FEF3C7', false) +
                houseSvg(454, 18, 0.85, '#C4B5FD', '#FEF3C7', false) +
                houseSvg(199, 110, 0.85, '#FACC15', '#FEF3C7', false) +
                houseSvg(369, 110, 0.85, '#86EFAC', '#FEF3C7', false) +
              '</svg>' +
            '</div>' +
            '<div style="display:flex;justify-content:center;">' +
              '<div class="vs-con stamp-pill" style="transform:rotate(2deg) scale(0);background:#111827;color:#F8FAFC;font-size:18px;border:2px solid #FACC15;">' + esc(DATA.vsBottomConStamp) + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div style="position:absolute;left:50%;top:' + (L?'48%':'46%') + ';transform:translate(-50%,-50%);padding:6px 16px;border-radius:999px;background:#111827;color:#FACC15;font-size:21px;font-weight:900;border:3px solid #FFF;z-index:10;box-shadow:0 4px 12px rgba(0,0,0,0.35);">VS</div>';

      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelectorAll('.vs-pro'), { scale: 0 }, { scale: 1, duration: 0.3, stagger: 0.14, ease: 'back.out(2)' }, t0 + 0.15);
      masterTl.to(el.querySelector('.vs-lock'), { scale: 1, duration: 0.32, ease: 'back.out(2.2)' }, t0 + Math.min(1.1, dur * 0.3));
      masterTl.to(el.querySelector('.vs-fail'), { scale: 1, duration: 0.32, ease: 'back.out(2)' }, t0 + Math.min(1.35, dur * 0.38));
      masterTl.to(el.querySelector('.vs-con'), { scale: 1, duration: 0.35, ease: 'back.out(2)' }, t0 + Math.min(2.0, dur * 0.55));
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    if (seg.mode === 'PROOF_BROWSER') {
      el.classList.add('bg-blueprint');
      const fullTxt = String(DATA.proofExcerpt || '');
      const hlTxt = String(DATA.proofHighlight || '');
      const hlIdx = hlTxt ? fullTxt.toLowerCase().indexOf(hlTxt.toLowerCase()) : -1;
      let renderedText = esc(fullTxt);
      if (hlIdx !== -1) {
        const before = fullTxt.slice(0, hlIdx);
        const mid = fullTxt.slice(hlIdx, hlIdx + hlTxt.length);
        const after = fullTxt.slice(hlIdx + hlTxt.length);
        renderedText =
          esc(before) +
          '<span class="marker-bg" style="background-image:linear-gradient(#FDE047,#FDE047);background-repeat:no-repeat;background-position:0 55%;background-size:0% 90%;padding:2px 5px;border-radius:4px;color:#111827;font-weight:900;">' +
            esc(mid) +
          '</span>' +
          esc(after);
      }

      el.innerHTML =
        '<div class="pr-head ed-head ed-head-light" style="position:absolute;top:' + (L?34:140) + 'px;left:' + (L?36:68) + 'px;right:' + (L?36:68) + 'px;font-size:' + (L?42:42) + 'px;">' +
          highlightHeadline(seg.headline, seg.highlight, 'hl-yellow') +
        '</div>' +
        '<div class="browser-card" style="position:absolute;left:' + (L?'14%':'68px') + ';right:' + (L?'14%':'68px') + ';top:' + (L?165:335) + 'px;background:#F8FAFC;border-radius:16px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.55);transform:rotate(-1.2deg);">' +
          '<div style="background:#E2E8F0;padding:10px 16px;display:flex;align-items:center;gap:8px;border-bottom:1px solid #CBD5E1;">' +
            '<span style="width:11px;height:11px;border-radius:50%;background:#EF4444;"></span>' +
            '<span style="width:11px;height:11px;border-radius:50%;background:#F59E0B;"></span>' +
            '<span style="width:11px;height:11px;border-radius:50%;background:#10B981;"></span>' +
            '<span style="margin-left:8px;font-family:monospace;font-size:13px;font-weight:700;color:#475569;">' + esc(DATA.proofUrl) + '</span>' +
          '</div>' +
          '<div style="padding:' + (L?'22px 26px':'24px 24px') + ';font-family:Georgia, serif;font-size:' + (L?20:21) + 'px;line-height:1.45;color:#1E293B;">' +
            renderedText +
          '</div>' +
        '</div>' +
        '<div class="pr-stamp stamp-pill" style="position:absolute;left:50%;bottom:' + (L?120:335) + 'px;transform:translateX(-50%) rotate(2.5deg) scale(0);background:#FACC15;color:#111827;font-size:' + (L?22:24) + 'px;">' + esc(seg.stat || seg.keyPoint || 'VERIFIED PROOF') + '</div>';

      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelector('.browser-card'), { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out' }, t0 + 0.1);
      const marker = el.querySelector('.marker-bg');
      if (marker) {
        masterTl.to(marker, { backgroundSize: '100% 90%', duration: Math.min(1.4, dur * 0.42), ease: 'power2.out' }, t0 + 0.55);
      }
      masterTl.to(el.querySelector('.pr-stamp'), { scale: 1, duration: 0.35, ease: 'back.out(2)' }, t0 + Math.min(1.8, dur * 0.52));
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    if (seg.mode === 'BANG_CARD') {
      const th = DATA.themeTokens || { bg: '#090D16', surface: '#111827', accent: '#38BDF8', highlight: '#FACC15', textPrimary: '#F8FAFC' };
      el.classList.add('bg-blueprint');
      const particles = Array.from({ length: 14 }, (_, pi) => {
        const px = ((pi * 173) % 90) + 5;
        const py = ((pi * 97) % 80) + 10;
        const ps = 4 + (pi % 4) * 2;
        return '<div class="bk-dot" style="position:absolute;left:' + px + '%;top:' + py + '%;width:' + ps + 'px;height:' + ps + 'px;border-radius:50%;background:' + th.accent + ';opacity:0.45;"></div>';
      }).join('');
      el.innerHTML =
        particles +
        '<div style="position:relative;z-index:2;height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:' + (L ? '32px 60px 100px' : '140px 68px 320px') + ';">' +
          '<div class="bk-card" style="width:100%;max-width:' + (L ? 680 : 560) + 'px;background:rgba(15,23,42,0.9);border:2.5px solid ' + th.accent + ';border-radius:24px;padding:' + (L ? '28px 34px' : '30px 26px') + ';box-shadow:0 28px 70px rgba(0,0,0,0.6), 0 0 36px rgba(56,189,248,0.18);">' +
            '<div style="font-family:monospace;font-size:15px;font-weight:900;letter-spacing:0.14em;color:' + th.accent + ';">' + esc(seg.eyebrow) + '</div>' +
            '<div class="ed-head ed-head-light" style="margin-top:12px;font-size:' + (L ? 42 : 42) + 'px;">' +
              highlightHeadline(seg.headline, seg.highlight, 'hl-yellow') +
            '</div>' +
            (seg.subtext ? '<p style="margin-top:14px;font-size:21px;line-height:1.4;color:#CBD5E1;font-weight:600;">' + esc(seg.subtext) + '</p>' : '') +
            (seg.stat ? '<div style="margin-top:20px;display:inline-block;padding:10px 18px;border-radius:10px;background:#FACC15;color:#111827;font-family:monospace;font-size:20px;font-weight:900;">' + esc(seg.stat) + '</div>' : '') +
          '</div>' +
        '</div>';
      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelector('.bk-card'), { y: 42, scale: 0.9, rotationX: 12, opacity: 0 }, { y: 0, scale: 1, rotationX: 0, opacity: 1, duration: 0.48, ease: 'back.out(1.7)' }, t0 + 0.08);
      masterTl.to(el.querySelectorAll('.bk-dot'), { y: -26, opacity: 0.85, duration: dur, stagger: 0.04, ease: 'none' }, t0);
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    if (seg.mode === 'CHARACTER_STAGE') {
      el.classList.add('bg-cream-grid');
      el.innerHTML =
        '<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:' + (L ? '28px 54px 96px' : '140px 68px 320px') + ';">' +
          '<div class="cs-head ed-head ed-head-dark" style="font-size:' + (L ? 42 : 42) + 'px;">' +
            highlightHeadline(seg.headline, seg.highlight, 'hl-red') +
          '</div>' +
          '<div style="display:flex;flex-direction:column;align-items:center;gap:18px;">' +
            '<div class="ch-bubble" style="max-width:580px;background:#FFF;border:4px solid #1E1B18;border-radius:20px;padding:18px 24px;font-size:22px;font-weight:800;color:#1E1B18;box-shadow:0 8px 0 #1E1B18;">' + esc(seg.subtext || seg.stat || seg.headline) + '</div>' +
            '<div style="display:flex;align-items:flex-end;gap:28px;">' +
              '<div class="ch-left" style="width:155px;height:175px;">' + characterBustSvg('shocked') + '</div>' +
              '<div class="ch-right" style="width:155px;height:175px;">' + characterBustSvg('happy') + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="height:8px;"></div>' +
        '</div>';
      host.appendChild(el);
      masterTl.set(el, { opacity: 1 }, t0);
      masterTl.fromTo(el.querySelector('.ch-bubble'), { scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.38, ease: 'back.out(2)' }, t0 + 0.1);
      masterTl.fromTo(el.querySelector('.ch-left'), { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.42, ease: 'back.out(1.6)' }, t0 + 0.2);
      masterTl.fromTo(el.querySelector('.ch-right'), { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.42, ease: 'back.out(1.6)' }, t0 + 0.35);
      masterTl.set(el, { opacity: 0 }, t0 + dur);
      return;
    }

    // INTERACTIVE_CTA (Rotating crimson-magenta sunburst + debate prompt)
    el.classList.add('bg-sunburst');
    el.innerHTML =
      '<div class="sunburst-rays"></div>' +
      '<div style="position:relative;z-index:2;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:' + (L?'24px 64px 100px':'136px 68px 315px') + ';text-align:center;">' +
        '<div class="cta-head ed-head ed-head-light" style="font-size:' + (L?46:46) + 'px;text-shadow:0 5px 0 rgba(0,0,0,0.3);">' +
          highlightHeadline(seg.headline, seg.highlight, 'hl-yellow') +
        '</div>' +
        '<div class="cta-card" style="margin-top:18px;width:100%;max-width:' + (L?480:480) + 'px;background:#0D1117;border:4px solid #F8FAFC;border-radius:18px;padding:14px 18px;box-shadow:0 18px 40px rgba(0,0,0,0.45);">' +
          '<svg viewBox="0 0 420 130" style="width:100%;height:' + (L?110:155) + 'px;">' +
            '<line x1="70" y1="32" x2="210" y2="32" stroke="#10B981" stroke-width="3"/>' +
            '<line x1="210" y1="32" x2="350" y2="32" stroke="#10B981" stroke-width="3"/>' +
            '<line x1="70" y1="32" x2="140" y2="100" stroke="#10B981" stroke-width="3"/>' +
            '<line x1="210" y1="32" x2="140" y2="100" stroke="#10B981" stroke-width="3"/>' +
            '<line x1="210" y1="32" x2="280" y2="100" stroke="#10B981" stroke-width="3"/>' +
            '<line x1="350" y1="32" x2="280" y2="100" stroke="#10B981" stroke-width="3"/>' +
            [
              [70,32,'#F59E0B'],[210,32,'#38BDF8'],[350,32,'#F97316'],
              [140,100,'#10B981'],[280,100,'#A78BFA']
            ].map(([nx, ny, col]) =>
              '<rect x="' + (nx-18) + '" y="' + (ny-13) + '" width="36" height="24" rx="4" fill="' + col + '" stroke="#FFF" stroke-width="2"/>'
            ).join('') +
          '</svg>' +
        '</div>' +
        '<div class="cta-pill-1 stamp-pill" style="margin-top:16px;background:#111827;color:#FFF;border:2px solid #FFF;font-size:' + (L?20:24) + 'px;transform:rotate(-2deg);">▶ ' + esc(DATA.engagementQuestion) + '</div>' +
        '<div class="cta-pill-2 stamp-pill" style="margin-top:12px;background:#FACC15;color:#111827;font-size:' + (L?18:22) + 'px;">FOLLOW &amp; COMMENT BELOW</div>' +
      '</div>';

    host.appendChild(el);
    masterTl.set(el, { opacity: 1 }, t0);
    masterTl.fromTo(el.querySelector('.sunburst-rays'), { rotation: 0 }, { rotation: 28, duration: dur, ease: 'none' }, t0);
    masterTl.fromTo(el.querySelector('.cta-head'), { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(1.8)' }, t0);
    masterTl.fromTo(el.querySelector('.cta-pill-1'), { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' }, t0 + 0.35);
    masterTl.fromTo(el.querySelector('.cta-pill-2'), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.32, ease: 'back.out(1.8)' }, t0 + 0.65);
    masterTl.set(el, { opacity: 0 }, t0 + dur + 0.5);
  });

  function renderCaptions(tSec) {
    const seg =
      DATA.segments.find((s) => tSec >= s.start && tSec < s.end) ||
      DATA.segments[DATA.segments.length - 1];
    if (!seg || !seg.wordTimings || !seg.wordTimings.length) {
      capBar.style.opacity = '0';
      return;
    }
    const relMs = (tSec - seg.start) * 1000;
    const words = seg.wordTimings;
    let activeIdx = words.findIndex((w) => relMs >= w.startMs && relMs < w.endMs + 130);
    if (activeIdx === -1) {
      activeIdx = words.findLastIndex((w) => relMs >= w.startMs);
    }
    if (activeIdx < 0) activeIdx = 0;

    const win = 3;
    const start = Math.floor(activeIdx / win) * win;
    const slice = words.slice(start, start + win);
    if (!slice.length) {
      capBar.style.opacity = '0';
      return;
    }
    capBar.style.opacity = '1';
    capBar.innerHTML = slice
      .map((w, i) => {
        const cls = start + i === activeIdx ? 'cw active' : 'cw';
        return '<span class="' + cls + '">' + esc(w.word) + '</span>';
      })
      .join('');
  }

  function seekStory(tSec) {
    const t = Math.max(0, Math.min(DATA.duration, Number(tSec) || 0));
    if (DATA.thumbnailSvg && coverFlash) {
      coverFlash.style.opacity = t < 0.28 ? '1' : '0';
    }
    masterTl.time(t);
    progStrip.style.width = ((t / DATA.duration) * 100).toFixed(2) + '%';
    renderCaptions(t);
  }

  window.STORY_EXPLAINER = { seek: seekStory };
  seekStory(0);
})();
</script>
</body>
</html>`;
}
