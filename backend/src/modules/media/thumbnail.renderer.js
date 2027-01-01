/**
 * High-CTR Clickbait Thumbnail & Reel Cover Renderer (Resvg PNG + Frame-0 SVG Stage).
 * Faithfully implements 4 rotating viral cover aesthetics:
 * - SUNBURST_ALERT: Crimson radial burst, hooded figure + warning X badges + yellow hazard ribbon
 * - YELLOW_GRID_SHOCK: Electric yellow graph paper, black/red punchy text, tilted phone + danger alert
 * - PLUM_DEBATE_HOOK: Deep plum void, tilted phone action UI + floating badges + shocked dev + yellow pill
 * - VS_STAMP_SPLIT: Deep cosmic void, counter + shocked dev + tilted green/red stamps + center hero prop
 */
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import ffmpegPath from 'ffmpeg-static';
import { normalizeSvgForInlineEmbed } from '../agent-pipeline/svgSanitizer.js';

export const THUMBNAIL_STYLE_PRESETS = [
  'SUNBURST_ALERT',
  'YELLOW_GRID_SHOCK',
  'PLUM_DEBATE_HOOK',
  'VS_STAMP_SPLIT',
];

function esc(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fitFontSize(text = '', baseSize = 112, minSize = 64, maxChars = 14) {
  const len = String(text || '').trim().length;
  if (len <= maxChars) return baseSize;
  const scaled = Math.round(baseSize * (maxChars / len));
  return Math.max(minSize, Math.min(baseSize, scaled));
}

function renderShockedDevSvg(x, y, scale = 1, mood = 'shocked') {
  const mouth =
    mood === 'alert'
      ? '<ellipse cx="140" cy="176" rx="16" ry="20" fill="#1E1B18"/><path d="M128 170 Q140 164 152 170" fill="#FFF"/>'
      : '<ellipse cx="140" cy="176" rx="14" ry="18" fill="#111827"/>';
  return `<g transform="translate(${x},${y}) scale(${scale})">
    <path d="M26 278 C26 218 254 218 254 278 Z" fill="#64748B" stroke="#111827" stroke-width="6"/>
    <path d="M96 226 L140 278 L184 226 Z" fill="#334155" stroke="#111827" stroke-width="4"/>
    <rect x="114" y="196" width="52" height="36" rx="14" fill="#E8B490" stroke="#111827" stroke-width="5"/>
    <ellipse cx="140" cy="128" rx="68" ry="78" fill="#E8B490" stroke="#111827" stroke-width="6"/>
    <path d="M74 134 C72 192 98 220 140 220 C182 220 208 192 206 134 C194 152 176 160 140 160 C104 160 86 152 74 134 Z" fill="#292524" stroke="#111827" stroke-width="5"/>
    <path d="M58 84 C68 38 212 38 222 84 Z" fill="#927E5B" stroke="#111827" stroke-width="5"/>
    <path d="M62 84 Q140 98 218 84 L208 102 Q140 112 72 102 Z" fill="#6B5B40" stroke="#111827" stroke-width="4"/>
    <path d="M94 106 Q112 96 128 104" fill="none" stroke="#111827" stroke-width="6" stroke-linecap="round"/>
    <path d="M152 104 Q168 96 186 106" fill="none" stroke="#111827" stroke-width="6" stroke-linecap="round"/>
    <ellipse cx="112" cy="126" rx="14" ry="11" fill="#FFF" stroke="#111827" stroke-width="3"/>
    <ellipse cx="168" cy="126" rx="14" ry="11" fill="#FFF" stroke="#111827" stroke-width="3"/>
    <circle cx="112" cy="126" r="6" fill="#111827"/>
    <circle cx="168" cy="126" r="6" fill="#111827"/>
    ${mouth}
  </g>`;
}

function renderHoodedAlertSvg(x, y, scale = 1) {
  return `<g transform="translate(${x},${y}) scale(${scale})">
    <path d="M50 560 C50 370 110 220 260 110 C410 220 470 370 470 560 Z" fill="#232B3A" stroke="#0F172A" stroke-width="8"/>
    <ellipse cx="260" cy="270" rx="108" ry="132" fill="#0B0F17" stroke="#334155" stroke-width="6"/>
    <polygon points="185,244 235,260 225,278 182,262" fill="#EF4444"/>
    <polygon points="335,244 285,260 295,278 338,262" fill="#EF4444"/>
  </g>`;
}

function renderSunburstRaysSvg(w, h, cx, cy, c1, c2) {
  const rays = [];
  const count = 24;
  const r = Math.max(w, h) * 1.4;
  for (let i = 0; i < count; i += 1) {
    const a1 = (i * 360) / count;
    const a2 = ((i + 0.5) * 360) / count;
    const rad1 = (a1 * Math.PI) / 180;
    const rad2 = (a2 * Math.PI) / 180;
    const x1 = cx + r * Math.cos(rad1);
    const y1 = cy + r * Math.sin(rad1);
    const x2 = cx + r * Math.cos(rad2);
    const y2 = cy + r * Math.sin(rad2);
    rays.push(`<polygon points="${cx},${cy} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="${i % 2 === 0 ? c1 : c2}" opacity="0.52"/>`);
  }
  return rays.join('\n');
}

function renderPhoneMockupSvg(x, y, tiltDeg, { headerTitle = 'MY APP', mainMetric = 'Rs 5,000', alertText = 'Error / Retry', primaryColor = '#EA580C', isAlert = false, badgeValue = 'PAY' } = {}) {
  return `<g transform="translate(${x},${y}) rotate(${tiltDeg})">
    <rect x="0" y="0" width="320" height="530" rx="34" fill="#FFFFFF" stroke="#0F172A" stroke-width="10"/>
    <rect x="14" y="28" width="292" height="82" rx="12" fill="${primaryColor}"/>
    <text x="160" y="82" text-anchor="middle" fill="#FFFFFF" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="38" font-weight="900">${esc(headerTitle.slice(0, 14))}</text>
    <text x="160" y="176" text-anchor="middle" fill="#64748B" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="700">Live Status</text>
    <text x="160" y="242" text-anchor="middle" fill="#0F172A" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="52" font-weight="900">${esc(mainMetric.slice(0, 12))}</text>
    ${isAlert
      ? `<rect x="26" y="346" width="268" height="140" rx="18" fill="#DC2626"/>
         <polygon points="160,368 192,424 128,424" fill="#FACC15"/>
         <text x="160" y="416" text-anchor="middle" fill="#111827" font-family="DejaVu Sans, sans-serif" font-size="24" font-weight="900">!</text>
         <text x="160" y="466" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, sans-serif" font-size="24" font-weight="900">${esc(alertText.slice(0, 18))}</text>`
      : `<text x="160" y="352" text-anchor="middle" fill="#475569" font-family="DejaVu Sans, sans-serif" font-size="20" font-weight="700">${esc(alertText.slice(0, 18))}</text>
         <rect x="46" y="378" width="228" height="82" rx="18" fill="#EA580C"/>
         <text x="160" y="430" text-anchor="middle" fill="#FFFFFF" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="38" font-weight="900">${esc(badgeValue.slice(0, 10))}</text>
         <circle cx="160" cy="418" r="64" fill="none" stroke="#0F172A" stroke-width="11"/>`
    }
  </g>`;
}

/**
 * Build complete Clickbait Thumbnail SVG (1080x1350 portrait or 1280x720 landscape).
 */
export function buildClickbaitThumbnailSvg({
  thumbnailSpec = {},
  brandName = 'Jawad Iqbal',
  brandType = 'PERSONAL',
  aspectRatio = '9:16',
  customSvg = '',
  videoFrame = false,
} = {}) {
  const isLandscape = aspectRatio === '16:9';
  const W = isLandscape ? 1280 : 1080;
  const H = isLandscape ? 720 : 1350;
  const canvasH = isLandscape ? 720 : videoFrame ? 1920 : 1350;

  const stylePreset = THUMBNAIL_STYLE_PRESETS.includes(String(thumbnailSpec.stylePreset || '').toUpperCase())
    ? String(thumbnailSpec.stylePreset).toUpperCase()
    : 'SUNBURST_ALERT';

  const topLine = String(thumbnailSpec.topLine || 'SYSTEM ALERT').toUpperCase().slice(0, 22);
  const accentLine = String(thumbnailSpec.accentLine || 'ALL STOPPED!').toUpperCase().slice(0, 22);
  const bottomBanner = String(thumbnailSpec.bottomBanner || 'WHAT HAPPENED?').slice(0, 38);
  const leftStamp = String(thumbnailSpec.leftStamp || 'FAILED!').toUpperCase().slice(0, 14);
  const rightStamp = String(thumbnailSpec.rightStamp || 'SAFE!').toUpperCase().slice(0, 14);
  const phoneTitle = String(thumbnailSpec.phoneTitle || 'LIVE APP').slice(0, 14);
  const phoneHeadline = String(thumbnailSpec.phoneHeadline || '10x Load').slice(0, 12);
  const phoneAlert = String(thumbnailSpec.phoneAlert || 'App not available').slice(0, 18);
  const handle =
    brandType === 'PERSONAL'
      ? '@jawadiqbal'
      : `@${String(brandName || 'brand').toLowerCase().replace(/[^a-z0-9]+/g, '')}`;

  const topFont = fitFontSize(topLine, isLandscape ? 82 : 106, 56, 13);
  const accentFont = fitFontSize(accentLine, isLandscape ? 88 : 118, 58, 12);

  let bgSvg = '';
  let headlineSvg = '';
  let centerSvg = '';
  let bottomSvg = '';

  if (stylePreset === 'SUNBURST_ALERT') {
    bgSvg = `
      <rect width="${W}" height="${canvasH}" fill="#2E060B"/>
      ${renderSunburstRaysSvg(W, canvasH, W / 2, canvasH * 0.52, '#7F1D1D', '#2E060B')}
    `;
    headlineSvg = `
      <text x="${W / 2}" y="${isLandscape ? 112 : 178}" text-anchor="middle" fill="#FFFFFF" stroke="#000000" stroke-width="14" paint-order="stroke" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${topFont}" font-weight="900">${esc(topLine)}</text>
      <text x="${W / 2}" y="${isLandscape ? 210 : 322}" text-anchor="middle" fill="#FACC15" stroke="#000000" stroke-width="16" paint-order="stroke" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${accentFont}" font-weight="900">${esc(accentLine)}</text>
    `;
    const embeddedCustom = customSvg
      ? normalizeSvgForInlineEmbed(customSvg, {
          x: isLandscape ? 40 : 190,
          y: isLandscape ? 230 : 410,
          width: isLandscape ? 540 : 700,
          height: isLandscape ? 360 : 440,
        })
      : '';
    centerSvg = `
      ${renderHoodedAlertSvg(isLandscape ? 560 : 280, isLandscape ? 180 : 380, isLandscape ? 0.72 : 1.0)}
      ${embeddedCustom
        ? `<rect x="${isLandscape ? 60 : 170}" y="${isLandscape ? 245 : 730}" width="${isLandscape ? 500 : 740}" height="${isLandscape ? 320 : 390}" rx="28" fill="rgba(15,23,42,0.88)" stroke="#FACC15" stroke-width="5"/>${embeddedCustom}`
        : `<g transform="translate(${isLandscape ? 140 : 120},${isLandscape ? 320 : 770}) rotate(-8)">
             <rect width="260" height="240" rx="44" fill="#FFFFFF" stroke="#0F172A" stroke-width="8"/>
             <text x="130" y="138" text-anchor="middle" fill="#0F172A" font-family="Impact, Arial Black, sans-serif" font-size="44" font-weight="900">${esc(leftStamp)}</text>
             <circle cx="242" cy="18" r="46" fill="#EF4444" stroke="#FFFFFF" stroke-width="8"/>
             <path d="M224,0 L260,36 M260,0 L224,36" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
           </g>
           <g transform="translate(${isLandscape ? 880 : 680},${isLandscape ? 320 : 790}) rotate(8)">
             <rect width="260" height="240" rx="44" fill="#FFFFFF" stroke="#0F172A" stroke-width="8"/>
             <text x="130" y="138" text-anchor="middle" fill="#DC2626" font-family="Impact, Arial Black, sans-serif" font-size="44" font-weight="900">${esc(rightStamp)}</text>
             <circle cx="242" cy="18" r="46" fill="#EF4444" stroke="#FFFFFF" stroke-width="8"/>
             <path d="M224,0 L260,36 M260,0 L224,36" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
           </g>`}
    `;
    bottomSvg = `
      <g transform="translate(${W / 2},${H - (isLandscape ? 66 : 112)}) rotate(-3)">
        <rect x="${-W * 0.54}" y="-44" width="${W * 1.08}" height="88" fill="#FACC15" stroke="#000000" stroke-width="5"/>
        <text x="0" y="18" text-anchor="middle" fill="#111827" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${isLandscape ? 46 : 54}" font-weight="900">${esc(bottomBanner.toUpperCase())}</text>
      </g>
    `;
  } else if (stylePreset === 'YELLOW_GRID_SHOCK') {
    const gridLines = [];
    for (let gx = 0; gx <= W; gx += 48) {
      gridLines.push(`<line x1="${gx}" y1="0" x2="${gx}" y2="${canvasH}" stroke="#EAB308" stroke-width="2" opacity="0.55"/>`);
    }
    for (let gy = 0; gy <= canvasH; gy += 48) {
      gridLines.push(`<line x1="0" y1="${gy}" x2="${W}" y2="${gy}" stroke="#EAB308" stroke-width="2" opacity="0.55"/>`);
    }
    bgSvg = `<rect width="${W}" height="${canvasH}" fill="#FACC15"/>${gridLines.join('')}`;
    headlineSvg = `
      <text x="72" y="${isLandscape ? 110 : 178}" fill="#111827" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${topFont}" font-weight="900">${esc(topLine)}</text>
      <text x="72" y="${isLandscape ? 196 : 296}" fill="#E11D48" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${fitFontSize(accentLine, isLandscape ? 78 : 96, 52, 15)}" font-weight="900">${esc(accentLine)}</text>
    `;
    const embeddedCustom = customSvg
      ? normalizeSvgForInlineEmbed(customSvg, {
          x: isLandscape ? 650 : 480,
          y: isLandscape ? 230 : 620,
          width: isLandscape ? 540 : 530,
          height: isLandscape ? 390 : 480,
        })
      : '';
    centerSvg = `
      ${renderPhoneMockupSvg(isLandscape ? 140 : 100, isLandscape ? 220 : 390, -3, {
        headerTitle: phoneTitle,
        mainMetric: phoneHeadline,
        alertText: phoneAlert,
        primaryColor: '#1E3A5F',
        isAlert: true,
      })}
      ${embeddedCustom
        ? `<rect x="${isLandscape ? 635 : 465}" y="${isLandscape ? 220 : 610}" width="${isLandscape ? 570 : 560}" height="${isLandscape ? 410 : 500}" rx="28" fill="#111827" stroke="#0F172A" stroke-width="6"/>${embeddedCustom}`
        : `${renderShockedDevSvg(isLandscape ? 820 : 625, isLandscape ? 245 : 455, 1.32, 'alert')}
           <g transform="translate(${isLandscape ? 520 : 395},${isLandscape ? 420 : 795})">
             <rect x="0" y="0" width="230" height="86" rx="14" fill="#10B981" stroke="#064E3B" stroke-width="6"/>
             <text x="115" y="54" text-anchor="middle" fill="#FFFFFF" font-family="Impact, sans-serif" font-size="36" font-weight="900">DATA OUT!</text>
             <path d="M220,42 L340,42" stroke="#1E293B" stroke-width="32" stroke-linecap="round"/>
             <circle cx="220" cy="42" r="24" fill="#1E293B"/>
           </g>`}
    `;
    bottomSvg = `
      <rect x="72" y="${H - 126}" width="${W - 144}" height="74" rx="18" fill="#111827"/>
      <text x="${W / 2}" y="${H - 78}" text-anchor="middle" fill="#FACC15" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="900">${esc(bottomBanner)}</text>
    `;
  } else if (stylePreset === 'PLUM_DEBATE_HOOK') {
    bgSvg = `<rect width="${W}" height="${canvasH}" fill="#2E0E4F"/>`;
    headlineSvg = `
      <text x="72" y="${isLandscape ? 108 : 178}" fill="#FFFFFF" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${topFont}" font-weight="900">${esc(topLine)}</text>
      <text x="72" y="${isLandscape ? 204 : 318}" fill="#FDE047" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${accentFont}" font-weight="900">${esc(accentLine)}</text>
    `;
    const embeddedCustom = customSvg
      ? normalizeSvgForInlineEmbed(customSvg, {
          x: isLandscape ? 680 : 520,
          y: isLandscape ? 225 : 420,
          width: isLandscape ? 500 : 480,
          height: isLandscape ? 320 : 320,
        })
      : '';
    centerSvg = `
      ${renderPhoneMockupSvg(isLandscape ? 150 : 120, isLandscape ? 220 : 460, -2, {
        headerTitle: phoneTitle,
        mainMetric: phoneHeadline,
        alertText: phoneAlert,
        primaryColor: '#EA580C',
        isAlert: false,
        badgeValue: leftStamp,
      })}
      ${embeddedCustom
        ? `<rect x="${isLandscape ? 660 : 510}" y="${isLandscape ? 215 : 405}" width="${isLandscape ? 540 : 500}" height="${isLandscape ? 340 : 340}" rx="24" fill="#1E1B4B" stroke="#FDE047" stroke-width="4"/>${embeddedCustom}`
        : `
          <circle cx="${isLandscape ? 660 : 580}" cy="${isLandscape ? 250 : 490}" r="54" fill="#D97706" stroke="#FEF08A" stroke-width="6"/>
          <text x="${isLandscape ? 660 : 580}" y="${isLandscape ? 260 : 500}" text-anchor="middle" fill="#FFFBEB" font-family="Impact, sans-serif" font-size="30" font-weight="900">${esc(rightStamp.slice(0, 6))}</text>
          ${renderShockedDevSvg(isLandscape ? 780 : 535, isLandscape ? 240 : 610, isLandscape ? 1.2 : 1.55, 'shocked')}
        `}
    `;
    bottomSvg = `
      <rect x="96" y="${H - (isLandscape ? 105 : 185)}" width="${W - 192}" height="82" rx="18" fill="#FACC15"/>
      <text x="${W / 2}" y="${H - (isLandscape ? 52 : 132)}" text-anchor="middle" fill="#111827" font-family="DejaVu Sans, Arial, sans-serif" font-size="${isLandscape ? 32 : 40}" font-weight="900">${esc(bottomBanner)}</text>
    `;
  } else {
    // VS_STAMP_SPLIT (Cosmic void + counter + shocked dev + green/red tilted stamps + hero prop)
    const stars = Array.from({ length: 34 }, (_, i) => {
      const sx = ((i * 197 + 43) % (W - 60)) + 30;
      const sy = ((i * 139 + 29) % (canvasH - 120)) + 40;
      return `<circle cx="${sx}" cy="${sy}" r="${i % 3 === 0 ? 3 : 2}" fill="#FFFFFF" opacity="0.65"/>`;
    }).join('');
    bgSvg = `<rect width="${W}" height="${canvasH}" fill="#260A43"/>${stars}`;
    headlineSvg = `
      <text x="72" y="${isLandscape ? 105 : 170}" fill="#FFFFFF" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${topFont}" font-weight="900">${esc(topLine)}</text>
      <text x="72" y="${isLandscape ? 198 : 296}" fill="#FACC15" font-family="Impact, Arial Black, DejaVu Sans, sans-serif" font-size="${accentFont}" font-weight="900">${esc(accentLine)}</text>
    `;
    const embeddedCustom = customSvg
      ? normalizeSvgForInlineEmbed(customSvg, {
          x: isLandscape ? 540 : 210,
          y: isLandscape ? 250 : 730,
          width: isLandscape ? 520 : 660,
          height: isLandscape ? 340 : 380,
        })
      : '';
    centerSvg = `
      ${renderShockedDevSvg(isLandscape ? 140 : 335, isLandscape ? 220 : 340, isLandscape ? 1.15 : 1.5, 'shocked')}
      <rect x="64" y="${isLandscape ? 515 : 725}" width="${W - 128}" height="${isLandscape ? 110 : 210}" rx="12" fill="#FFF1F2" stroke="#111827" stroke-width="5"/>
      <rect x="110" y="${isLandscape ? 520 : 730}" width="44" height="${isLandscape ? 100 : 200}" fill="#F472B6" opacity="0.7"/>
      <rect x="260" y="${isLandscape ? 520 : 730}" width="44" height="${isLandscape ? 100 : 200}" fill="#F472B6" opacity="0.7"/>
      <rect x="${W - 304}" y="${isLandscape ? 520 : 730}" width="44" height="${isLandscape ? 100 : 200}" fill="#F472B6" opacity="0.7"/>
      <rect x="${W - 154}" y="${isLandscape ? 520 : 730}" width="44" height="${isLandscape ? 100 : 200}" fill="#F472B6" opacity="0.7"/>
      <rect x="44" y="${isLandscape ? 495 : 705}" width="${W - 88}" height="28" rx="10" fill="#D97706" stroke="#111827" stroke-width="5"/>
      <g transform="translate(88,${isLandscape ? 260 : 470}) rotate(-8)">
        <rect width="260" height="82" rx="14" fill="#16A34A" stroke="#14532D" stroke-width="5"/>
        <text x="130" y="55" text-anchor="middle" fill="#FFFFFF" font-family="Impact, Arial Black, sans-serif" font-size="40" font-weight="900">${esc(leftStamp)}</text>
      </g>
      <g transform="translate(${W - 348},${isLandscape ? 260 : 470}) rotate(8)">
        <rect width="260" height="82" rx="14" fill="#16A34A" stroke="#14532D" stroke-width="5"/>
        <text x="130" y="55" text-anchor="middle" fill="#FFFFFF" font-family="Impact, Arial Black, sans-serif" font-size="40" font-weight="900">${esc(rightStamp)}</text>
      </g>
      ${embeddedCustom
        ? `<rect x="${isLandscape ? 525 : 190}" y="${isLandscape ? 235 : 720}" width="${isLandscape ? 550 : 700}" height="${isLandscape ? 370 : 410}" rx="28" fill="#1E1B4B" stroke="#FACC15" stroke-width="5"/>${embeddedCustom}`
        : `<g transform="translate(${W / 2 - 120},${isLandscape ? 470 : 760})">
             <rect x="20" y="0" width="200" height="170" rx="22" fill="#EF4444" stroke="#7F1D1D" stroke-width="7"/>
             <rect x="0" y="150" width="240" height="58" rx="16" fill="#DC2626" stroke="#7F1D1D" stroke-width="7"/>
             <rect x="96" y="208" width="48" height="44" fill="#475569" stroke="#0F172A" stroke-width="5"/>
             <ellipse cx="120" cy="258" rx="88" ry="18" fill="#334155" stroke="#0F172A" stroke-width="5"/>
           </g>`}
    `;
    bottomSvg = `
      <rect x="96" y="${H - (isLandscape ? 92 : 170)}" width="${W - 192}" height="74" rx="16" fill="#FACC15"/>
      <text x="${W / 2}" y="${H - (isLandscape ? 44 : 120)}" text-anchor="middle" fill="#111827" font-family="DejaVu Sans, Arial, sans-serif" font-size="${isLandscape ? 30 : 36}" font-weight="900">${esc(bottomBanner)}</text>
    `;
  }

  const safeScale = isLandscape ? 0.92 : videoFrame ? 0.88 : 0.90;
  const safeTx = Math.round((W * (1 - safeScale)) / 2);
  const safeTy = isLandscape
    ? Math.round((canvasH - H * safeScale) / 2)
    : videoFrame
      ? Math.round((canvasH - H * safeScale) / 2)
      : Math.round((H * (1 - safeScale)) / 2);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${canvasH}" viewBox="0 0 ${W} ${canvasH}">
    ${bgSvg}
    <g transform="translate(${safeTx},${safeTy}) scale(${safeScale})">
      ${headlineSvg}
      ${centerSvg}
      ${bottomSvg}
      <text x="56" y="${H - 26}" fill="${stylePreset === 'YELLOW_GRID_SHOCK' ? '#111827' : '#E2E8F0'}" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="800">${esc(handle)}</text>
      <rect x="${W - 110}" y="42" width="66" height="66" rx="18" fill="#FFFFFF" opacity="0.92"/>
      <polygon points="${W - 86},58 ${W - 86},92 ${W - 58},75" fill="#111827"/>
    </g>
  </svg>`;
}

/**
 * Render Clickbait Thumbnail PNG buffer via @resvg/resvg-js cleanly.
 */
export function renderClickbaitThumbnailPngBuffer(options = {}) {
  const isLandscape = options.aspectRatio === '16:9';
  const svg = buildClickbaitThumbnailSvg(options);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: isLandscape ? 1280 : 1080 },
  });
  return resvg.render().asPng();
}

/**
 * Encode rendered PNG buffer to baseline sRGB JPEG via ffmpeg-static (for Instagram Graph API Reels cover_url).
 */
export function encodePngBufferToJpegBuffer(pngBuffer) {
  const inputBuf = Buffer.isBuffer(pngBuffer) ? pngBuffer : Buffer.from(pngBuffer || []);
  if (!ffmpegPath || inputBuf.length === 0) {
    return Promise.resolve(inputBuf);
  }
  return new Promise((resolve) => {
    const chunks = [];
    const child = spawn(
      ffmpegPath,
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'png',
        '-i', 'pipe:0',
        '-frames:v', '1',
        '-pix_fmt', 'yuvj420p',
        '-q:v', '2',
        '-f', 'image2',
        '-vcodec', 'mjpeg',
        'pipe:1',
      ],
      { stdio: ['pipe', 'pipe', 'ignore'] }
    );

    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore
      }
      resolve(inputBuf);
    }, 6000);

    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.on('error', () => {
      clearTimeout(timer);
      resolve(inputBuf);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const out = Buffer.concat(chunks);
      if (code === 0 && out.length > 1000 && out[0] === 0xff && out[1] === 0xd8) {
        resolve(out);
      } else {
        resolve(inputBuf);
      }
    });

    child.stdin.end(inputBuf);
  });
}
