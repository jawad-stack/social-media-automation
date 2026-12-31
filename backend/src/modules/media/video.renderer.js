import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Resvg } from '@resvg/resvg-js';
import ffmpegPath from 'ffmpeg-static';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const execFileAsync = promisify(execFile);

const DESIGN_WIDTH = 540;
const DESIGN_HEIGHT = 960;
const BG_WIDTH = 648;
const BG_HEIGHT = 1152;
const OUTPUT_WIDTH = 432;
const OUTPUT_HEIGHT = 768;
const STAGE_RENDER_WIDTH = 540;
const VIDEO_FPS = 15;
const DEFAULT_VOICE = 'en-US-BrianNeural';
const ROMAN_URDU_VOICE = 'en-IN-PrabhatNeural';
const DEFAULT_SILENT_DURATION_SEC = 4.2;
const TTS_SEGMENT_TIMEOUT_MS = 8500;
const FFMPEG_SEGMENT_TIMEOUT_MS = 90000;

const ACCENT_MAP = {
  CYAN: '#38BDF8',
  EMERALD: '#10B981',
  VIOLET: '#A78BFA',
  AMBER: '#FBBF24',
};

function getPalette(brandType, visualAccent) {
  const accent = ACCENT_MAP[visualAccent] || (brandType === 'COMPANY' ? '#10B981' : '#38BDF8');
  return {
    bg: '#060D1B',
    surface: '#0F172A',
    emerald: '#10B981',
    emeraldText: '#052E16',
    cyan: '#38BDF8',
    accent,
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    divider: '#1E293B',
    track: '#1E293B',
  };
}

function sanitizeText(text = '') {
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getInitials(name = 'JI') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'JI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function tokenizeHighlightedLines(headline = '', highlightPhrase = '', maxCharsPerLine = 18, maxLines = 4) {
  const cleanHeadline = sanitizeText(headline);
  const words = cleanHeadline.split(/\s+/).filter(Boolean);
  const phraseWords = sanitizeText(highlightPhrase)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const isHighlighted = new Array(words.length).fill(false);
  if (phraseWords.length > 0 && phraseWords.length <= words.length) {
    for (let i = 0; i <= words.length - phraseWords.length; i += 1) {
      let matched = true;
      for (let j = 0; j < phraseWords.length; j += 1) {
        const cleanWord = words[i + j].toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanTarget = phraseWords[j].replace(/[^a-z0-9]/g, '');
        if (!cleanTarget || cleanWord !== cleanTarget) {
          matched = false;
          break;
        }
      }
      if (matched) {
        for (let j = 0; j < phraseWords.length; j += 1) {
          isHighlighted[i + j] = true;
        }
        break;
      }
    }
  }

  const lines = [];
  let currentLine = [];
  let currentLen = 0;

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const nextLen = currentLen === 0 ? word.length : currentLen + 1 + word.length;
    if (nextLen <= maxCharsPerLine) {
      currentLine.push({ text: word, highlight: isHighlighted[i] });
      currentLen = nextLen;
    } else {
      if (currentLine.length > 0) lines.push(currentLine);
      currentLine = [{ text: word, highlight: isHighlighted[i] }];
      currentLen = word.length;
      if (lines.length >= maxLines) break;
    }
  }

  if (currentLine.length > 0 && lines.length < maxLines) {
    lines.push(currentLine);
  }

  return lines;
}

function wrapTextLines(text = '', maxCharsPerLine = 30, maxLines = 5) {
  const words = sanitizeText(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function buildStageArtworkSvg({
  visualTheme = 'ARCHITECTURE_FLOW',
  visualAccent = 'CYAN',
  visualCodeOrStat = '',
  brandType = 'PERSONAL',
  stepIndex = 0,
}) {
  const palette = getPalette(brandType, visualAccent);
  const snippet = sanitizeText(visualCodeOrStat || 'AI Pipeline Ready').slice(0, 44);
  const cx = 180 + ((stepIndex * 110) % 280);

  let motifSvg = '';
  if (visualTheme === 'CODE_TERMINAL') {
    motifSvg = `
      <rect x="84" y="138" width="480" height="260" rx="22" fill="#0B1220" fill-opacity="0.92" stroke="${palette.accent}" stroke-opacity="0.5" stroke-width="2" />
      <circle cx="122" cy="172" r="7" fill="#EF4444" />
      <circle cx="146" cy="172" r="7" fill="#F59E0B" />
      <circle cx="170" cy="172" r="7" fill="#10B981" />
      <rect x="116" y="212" width="210" height="14" rx="7" fill="${palette.accent}" fill-opacity="0.7" />
      <rect x="116" y="244" width="340" height="12" rx="6" fill="#64748B" fill-opacity="0.45" />
      <rect x="116" y="274" width="290" height="12" rx="6" fill="#10B981" fill-opacity="0.6" />
      <text x="116" y="348" fill="${palette.textPrimary}" font-family="DejaVu Sans, monospace" font-size="20" font-weight="700">&gt; ${escapeXml(snippet)}</text>
    `;
  } else if (visualTheme === 'NEURAL_NETWORK') {
    motifSvg = `
      <line x1="160" y1="220" x2="324" y2="170" stroke="${palette.accent}" stroke-width="2.5" stroke-opacity="0.45" />
      <line x1="160" y1="220" x2="324" y2="290" stroke="${palette.emerald}" stroke-width="2.5" stroke-opacity="0.45" />
      <line x1="324" y1="170" x2="490" y2="230" stroke="${palette.accent}" stroke-width="2.5" stroke-opacity="0.55" />
      <line x1="324" y1="290" x2="490" y2="230" stroke="${palette.emerald}" stroke-width="2.5" stroke-opacity="0.55" />
      <circle cx="160" cy="220" r="24" fill="#0F172A" stroke="${palette.accent}" stroke-width="3" />
      <circle cx="324" cy="170" r="28" fill="#0F172A" stroke="${palette.emerald}" stroke-width="3" />
      <circle cx="324" cy="290" r="24" fill="#0F172A" stroke="${palette.accent}" stroke-width="3" />
      <circle cx="490" cy="230" r="32" fill="${palette.accent}" fill-opacity="0.22" stroke="${palette.accent}" stroke-width="3" />
      <rect x="130" y="346" width="388" height="44" rx="14" fill="#0F172A" fill-opacity="0.85" stroke="${palette.accent}" stroke-opacity="0.45" />
      <text x="324" y="375" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="700">${escapeXml(snippet)}</text>
    `;
  } else if (visualTheme === 'GROWTH_METRICS') {
    motifSvg = `
      <rect x="92" y="142" width="464" height="256" rx="22" fill="#0B1220" fill-opacity="0.88" stroke="${palette.emerald}" stroke-opacity="0.45" stroke-width="2" />
      <rect x="144" y="274" width="48" height="66" rx="8" fill="#334155" />
      <rect x="218" y="240" width="48" height="100" rx="8" fill="#0284C7" />
      <rect x="292" y="208" width="48" height="132" rx="8" fill="${palette.cyan}" />
      <rect x="366" y="176" width="48" height="164" rx="8" fill="${palette.emerald}" />
      <polyline points="168,262 242,228 316,196 390,164 470,154" fill="none" stroke="${palette.accent}" stroke-width="4" stroke-linecap="round" />
      <text x="144" y="374" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="700">${escapeXml(snippet)}</text>
    `;
  } else if (visualTheme === 'AUTOMATION_PIPELINE' || visualTheme === 'ARCHITECTURE_FLOW') {
    motifSvg = `
      <rect x="82" y="196" width="132" height="86" rx="16" fill="#0F172A" stroke="${palette.cyan}" stroke-width="2.5" />
      <rect x="258" y="196" width="132" height="86" rx="16" fill="${palette.accent}" fill-opacity="0.18" stroke="${palette.accent}" stroke-width="3" />
      <rect x="434" y="196" width="132" height="86" rx="16" fill="#0F172A" stroke="${palette.emerald}" stroke-width="2.5" />
      <line x1="214" y1="239" x2="258" y2="239" stroke="${palette.cyan}" stroke-width="3" />
      <line x1="390" y1="239" x2="434" y2="239" stroke="${palette.emerald}" stroke-width="3" />
      <text x="148" y="246" text-anchor="middle" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700">INPUT</text>
      <text x="324" y="246" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700">ENGINE</text>
      <text x="500" y="246" text-anchor="middle" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700">SHIPPED</text>
      <rect x="112" y="324" width="424" height="46" rx="14" fill="#0F172A" fill-opacity="0.88" stroke="${palette.accent}" stroke-opacity="0.4" />
      <text x="324" y="353" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="700">${escapeXml(snippet)}</text>
    `;
  } else {
    motifSvg = `
      <circle cx="324" cy="240" r="126" fill="none" stroke="${palette.accent}" stroke-width="2" stroke-opacity="0.32" />
      <circle cx="324" cy="240" r="84" fill="${palette.accent}" fill-opacity="0.16" stroke="${palette.emerald}" stroke-width="2.5" stroke-opacity="0.5" />
      <rect x="132" y="330" width="384" height="48" rx="16" fill="#0F172A" fill-opacity="0.88" stroke="${palette.accent}" stroke-opacity="0.45" />
      <text x="324" y="360" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="19" font-weight="700">${escapeXml(snippet)}</text>
    `;
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${BG_WIDTH}" height="${BG_HEIGHT}" viewBox="0 0 ${BG_WIDTH} ${BG_HEIGHT}">
      <defs>
        <radialGradient id="nebula" cx="${Math.round((cx / BG_WIDTH) * 100)}%" cy="28%" r="72%">
          <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.45" />
          <stop offset="52%" stop-color="#0F172A" stop-opacity="0.95" />
          <stop offset="100%" stop-color="#020617" />
        </radialGradient>
      </defs>
      <rect width="${BG_WIDTH}" height="${BG_HEIGHT}" fill="#020617" />
      <rect width="${BG_WIDTH}" height="${BG_HEIGHT}" fill="url(#nebula)" />
      <g opacity="0.12" stroke="#94A3B8" stroke-width="1">
        <line x1="0" y1="180" x2="${BG_WIDTH}" y2="180" />
        <line x1="0" y1="360" x2="${BG_WIDTH}" y2="360" />
        <line x1="0" y1="540" x2="${BG_WIDTH}" y2="540" />
        <line x1="162" y1="0" x2="162" y2="${BG_HEIGHT}" />
        <line x1="324" y1="0" x2="324" y2="${BG_HEIGHT}" />
        <line x1="486" y1="0" x2="486" y2="${BG_HEIGHT}" />
      </g>
      ${motifSvg}
    </svg>
  `.trim();
}

function renderStageBackgroundPng(stageOptions) {
  const svg = buildStageArtworkSvg(stageOptions);
  return new Resvg(svg, { fitTo: { mode: 'width', value: STAGE_RENDER_WIDTH } }).render().asPng();
}

function renderProgressBarStripPng(accentColor = '#38BDF8') {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${OUTPUT_WIDTH}" height="5">
      <defs>
        <linearGradient id="pg" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#10B981" />
          <stop offset="100%" stop-color="${accentColor}" />
        </linearGradient>
      </defs>
      <rect width="${OUTPUT_WIDTH}" height="5" fill="url(#pg)" />
    </svg>
  `.trim();
  return new Resvg(svg, { fitTo: { mode: 'width', value: OUTPUT_WIDTH } }).render().asPng();
}

/**
 * Render one vertical 540x960 PNG frame matching the user's editorial dark theme.
 * Supports `transparent: true` for compositing on top of a kinetic zoom/pan background stage.
 */
export function renderVideoSceneFramePng({
  frameType = 'scene',
  eyebrow = 'ENGINEERING REEL',
  badge = '',
  headline,
  highlightPhrase = '',
  bodyText = '',
  subtitleText = '',
  visualTheme = 'ARCHITECTURE_FLOW',
  visualAccent = 'CYAN',
  visualCodeOrStat = '',
  stepIndex = 0,
  totalSteps = 5,
  brandName = 'Jawad Iqbal',
  brandSubtitle = 'Senior Full-Stack & AI Engineer',
  brandType = 'PERSONAL',
  transparent = false,
}) {
  const palette = getPalette(brandType, visualAccent);
  const segmentGap = 8;
  const barWidth = DESIGN_WIDTH - 64;
  const segW = Math.floor((barWidth - segmentGap * (totalSteps - 1)) / totalSteps);

  const progressBarSvg = Array.from({ length: totalSteps })
    .map((_, idx) => {
      const x = 32 + idx * (segW + segmentGap);
      const fill = idx <= stepIndex ? palette.emerald : palette.track;
      return `<rect x="${x}" y="34" width="${segW}" height="5" rx="2.5" fill="${fill}" />`;
    })
    .join('\n');

  const headlineLines = tokenizeHighlightedLines(headline, highlightPhrase, 19, 3);
  const headlineY = frameType === 'cover' ? 430 : frameType === 'outro' ? 440 : 410;
  const lineHeight = frameType === 'cover' ? 44 : 40;
  const headlineFont = frameType === 'cover' ? 35 : 32;

  const headlineSvg = headlineLines
    .map((tokens, lineIdx) => {
      const y = headlineY + lineIdx * lineHeight;
      const tspans = tokens
        .map((t, i) => {
          const text = i < tokens.length - 1 ? `${t.text} ` : t.text;
          const color = t.highlight ? palette.cyan : palette.textPrimary;
          return `<tspan fill="${color}">${escapeXml(text)}</tspan>`;
        })
        .join('');
      return `<text x="46" y="${y}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="${headlineFont}" font-weight="700">${tspans}</text>`;
    })
    .join('\n');

  let bodyBlockSvg = '';
  const contentStartY = headlineY + headlineLines.length * lineHeight + 22;

  if (frameType === 'cover') {
    const subLines = wrapTextLines(bodyText, 32, 3);
    bodyBlockSvg = `
      ${subLines
        .map(
          (line, idx) =>
            `<text x="46" y="${contentStartY + idx * 28}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="19">${escapeXml(line)}</text>`
        )
        .join('\n')}
      <rect x="46" y="${Math.min(contentStartY + subLines.length * 28 + 24, 760)}" width="215" height="40" rx="10" fill="${palette.emerald}" />
      <text x="153" y="${Math.min(contentStartY + subLines.length * 28 + 50, 786)}" text-anchor="middle" fill="${palette.emeraldText}" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="1.2">WATCH TILL END</text>
    `;
  } else if (frameType === 'outro') {
    const subLines = wrapTextLines(bodyText || 'Practical engineering & AI workflows every week.', 32, 3);
    bodyBlockSvg = `
      ${subLines
        .map(
          (line, idx) =>
            `<text x="46" y="${contentStartY + idx * 28}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="19">${escapeXml(line)}</text>`
        )
        .join('\n')}
      <rect x="46" y="${Math.min(contentStartY + subLines.length * 28 + 24, 760)}" width="225" height="42" rx="10" fill="${palette.emerald}" />
      <text x="158" y="${Math.min(contentStartY + subLines.length * 28 + 50, 786)}" text-anchor="middle" fill="${palette.emeraldText}" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="1.2">SAVE &amp; FOLLOW</text>
    `;
  } else {
    const pointLines = wrapTextLines(bodyText, 32, 5);
    const boxHeight = Math.max(96, pointLines.length * 28 + 40);
    bodyBlockSvg = `
      <rect x="46" y="${contentStartY}" width="448" height="${boxHeight}" rx="14" fill="#0B1324" fill-opacity="0.92" />
      <rect x="46" y="${contentStartY}" width="6" height="${boxHeight}" rx="3" fill="${palette.emerald}" />
      ${pointLines
        .map(
          (line, idx) =>
            `<text x="68" y="${contentStartY + 36 + idx * 28}" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="19">${escapeXml(line)}</text>`
        )
        .join('\n')}
      ${
        subtitleText
          ? `<text x="46" y="${contentStartY + boxHeight + 30}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="15">${escapeXml(
              sanitizeText(subtitleText).slice(0, 48)
            )}</text>`
          : ''
      }
    `;
  }

  const kickerText = sanitizeText(badge || eyebrow).toUpperCase();
  const kickerY = frameType === 'cover' ? 392 : frameType === 'outro' ? 402 : 374;
  const stepLabel = `${String(stepIndex + 1).padStart(2, '0')} / ${String(totalSteps).padStart(2, '0')}`;

  const standaloneBg = transparent
    ? ''
    : `<rect width="${DESIGN_WIDTH}" height="${DESIGN_HEIGHT}" fill="${palette.bg}" />`;

  const cardTop = kickerY - 40;
  const cardBackdrop = `
    <rect x="24" y="${cardTop}" width="${DESIGN_WIDTH - 48}" height="${826 - cardTop}" rx="24" fill="#020617" fill-opacity="${transparent ? '0.78' : '0.88'}" stroke="${palette.accent}" stroke-opacity="0.28" stroke-width="1.5" />
  `;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${DESIGN_WIDTH}" height="${DESIGN_HEIGHT}" viewBox="0 0 ${DESIGN_WIDTH} ${DESIGN_HEIGHT}">
      ${standaloneBg}
      ${progressBarSvg}
      ${cardBackdrop}
      <text x="46" y="${kickerY}" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="2">${escapeXml(kickerText)}</text>
      ${headlineSvg}
      ${bodyBlockSvg}
      <line x1="32" y1="846" x2="${DESIGN_WIDTH - 32}" y2="846" stroke="${palette.divider}" stroke-width="1.5" />
      <circle cx="56" cy="888" r="19" fill="${palette.surface}" stroke="${palette.emerald}" stroke-width="2" />
      <text x="56" y="894" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="700">${escapeXml(
        getInitials(brandName)
      )}</text>
      <text x="86" y="883" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700">${escapeXml(
        sanitizeText(brandName)
      )}</text>
      <text x="86" y="904" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, sans-serif" font-size="13">${escapeXml(
        sanitizeText(brandSubtitle).slice(0, 38)
      )}</text>
      <text x="${DESIGN_WIDTH - 32}" y="894" text-anchor="end" fill="${palette.cyan}" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="700">${escapeXml(
        stepLabel
      )}</text>
      ${
        !transparent && visualCodeOrStat
          ? `<text x="${DESIGN_WIDTH / 2}" y="190" text-anchor="middle" fill="${palette.accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700">${escapeXml(sanitizeText(visualCodeOrStat).slice(0, 44))}</text>`
          : ''
      }
      ${transparent || !visualTheme ? '' : ''}
    </svg>
  `.trim();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: transparent ? OUTPUT_WIDTH : DESIGN_WIDTH },
  });
  return resvg.render().asPng();
}

async function synthesizeTtsBatch(lines, destDir, voice = DEFAULT_VOICE) {
  return Promise.all(
    lines.map(async (rawLine, idx) => {
      const text = sanitizeText(rawLine);
      if (!text) return null;

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const tts = new MsEdgeTTS({ connectionTimeoutMs: 12000, synthesisTimeoutMs: 25000 });
        const segDir = path.join(destDir, `tts_${idx}_${attempt}`);
        await fs.mkdir(segDir, { recursive: true });
        const activeVoice =
          attempt === 1
            ? voice
            : attempt === 2
              ? 'en-US-AndrewNeural'
              : 'en-US-GuyNeural';
        try {
          await tts.setMetadata(activeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
          const { audioFilePath } = await tts.toFile(segDir, text);
          const buf = await fs.readFile(audioFilePath);
          if (buf.length < 500) {
            throw new Error(`Truncated TTS audio (${buf.length} bytes)`);
          }
          const mp3Path = path.join(destDir, `voice_${idx}.mp3`);
          await fs.writeFile(mp3Path, buf);
          return { path: mp3Path, estDurationSec: Math.max(2.6, Math.min(10.5, buf.length / 6000)) };
        } catch (segErr) {
          if (attempt === 3) {
            logger.warn('TTS scene fallback to ambient audio after retries', {
              sceneIndex: idx,
              error: segErr.message,
            });
          } else {
            await new Promise((r) => setTimeout(r, 200 * attempt));
          }
        } finally {
          try {
            tts.close();
          } catch {
            // Ignore socket close failure
          }
        }
      }
      return null;
    })
  );
}

/**
 * Render a free vertical 540x960 kinetic H.264 + AAC MP4 motion video using @resvg/resvg-js,
 * a single reused MsEdgeTTS session (ambient synth fallback), and ffmpeg-static zoompan + slide-in motion.
 */
export async function renderShortVideoMp4Buffer(
  {
    videoScript,
    brandName = 'Jawad Iqbal',
    authorSubtitle = 'Senior Full-Stack & AI Engineer',
    brandType = 'PERSONAL',
    language = 'EN',
    enableTts = true,
    ffmpegBin = ffmpegPath,
  },
  deps = {}
) {
  if (!ffmpegBin) {
    throw new AppError('ffmpeg binary path is unavailable', 500, 'FFMPEG_UNAVAILABLE');
  }

  const runExec = deps.execFileAsync || execFileAsync;
  const rawScenes = Array.isArray(videoScript?.scenes) ? videoScript.scenes : [];
  const requestedTotal = Number(videoScript?.targetSceneCount) || 0;
  const includeOutro = requestedTotal !== 2;
  const scenes =
    requestedTotal >= 3
      ? rawScenes.slice(0, Math.max(1, requestedTotal - 2))
      : requestedTotal === 2
        ? rawScenes.slice(0, 1)
        : rawScenes;

  const frameSpecs = [
    {
      frameType: 'cover',
      eyebrow: videoScript.eyebrow || 'ENGINEERING REEL',
      badge: videoScript.eyebrow || 'ENGINEERING REEL',
      headline: videoScript.videoTitle,
      highlightPhrase: videoScript.highlightPhrase || '',
      bodyText: videoScript.subtitle || '',
      visualTheme: 'SPOTLIGHT_CARD',
      visualAccent: scenes[0]?.visualAccent || 'CYAN',
      visualCodeOrStat: videoScript.eyebrow || 'KEY INSIGHTS',
      voiceover: videoScript.hookVoiceover || videoScript.videoTitle,
    },
    ...scenes.map((scene, idx) => ({
      frameType: 'scene',
      eyebrow: videoScript.eyebrow || 'ENGINEERING REEL',
      badge: scene.badge || `STEP 0${idx + 1}`,
      headline: scene.headline,
      highlightPhrase: scene.highlightPhrase || '',
      bodyText: scene.keyPoint,
      visualTheme: scene.visualTheme || 'ARCHITECTURE_FLOW',
      visualAccent: scene.visualAccent || 'CYAN',
      visualCodeOrStat: scene.visualCodeOrStat || scene.badge || `STEP 0${idx + 1}`,
      voiceover: scene.voiceover || `${scene.headline}. ${scene.keyPoint}`,
    })),
    ...(includeOutro
      ? [
          {
            frameType: 'outro',
            eyebrow: videoScript.eyebrow || 'KEY TAKEAWAY',
            badge: 'NEXT STEP',
            headline: videoScript.outroCta || 'Follow for more practical engineering notes',
            highlightPhrase: 'practical engineering',
            bodyText: brandSubtitleForType(brandType, authorSubtitle),
            visualTheme: 'SPOTLIGHT_CARD',
            visualAccent: 'EMERALD',
            visualCodeOrStat: brandName,
            voiceover: videoScript.outroVoiceover || videoScript.outroCta || 'Follow for more insights.',
          },
        ]
      : []),
  ];

  const workDir = path.join(os.tmpdir(), `reel-${crypto.randomBytes(6).toString('hex')}`);
  await fs.mkdir(workDir, { recursive: true });

  const totalSteps = frameSpecs.length;
  const segmentPaths = [];
  let estimatedTotalDuration = 0;

  try {
    let voiceClips = new Array(totalSteps).fill(null);
    if (enableTts) {
      if (deps.synthesizeTts) {
        voiceClips = await Promise.all(
          frameSpecs.map(async (spec, idx) => {
            const p = path.join(workDir, `voice_${idx}.mp3`);
            try {
              await deps.synthesizeTts(spec.voiceover, p);
              return { path: p, estDurationSec: DEFAULT_SILENT_DURATION_SEC };
            } catch {
              return null;
            }
          })
        );
      } else {
        const activeVoice =
          language === 'UR' || language === 'BILINGUAL' ? ROMAN_URDU_VOICE : DEFAULT_VOICE;
        voiceClips = await synthesizeTtsBatch(
          frameSpecs.map((s) => s.voiceover),
          workDir,
          activeVoice
        );
      }
    }

    const barPath = path.join(workDir, 'progress_bar.png');
    await fs.writeFile(barPath, renderProgressBarStripPng());

    for (let idx = 0; idx < totalSteps; idx += 1) {
      const spec = frameSpecs[idx];
      const voiceInfo = voiceClips[idx];
      const segDuration = voiceInfo ? voiceInfo.estDurationSec : DEFAULT_SILENT_DURATION_SEC;
      estimatedTotalDuration += segDuration;

      const stagePng = renderStageBackgroundPng({
        visualTheme: spec.visualTheme,
        visualAccent: spec.visualAccent,
        visualCodeOrStat: spec.visualCodeOrStat,
        brandType,
        stepIndex: idx,
      });
      const overlayPng = renderVideoSceneFramePng({
        ...spec,
        stepIndex: idx,
        totalSteps,
        brandName,
        brandSubtitle: brandSubtitleForType(brandType, authorSubtitle),
        brandType,
        transparent: true,
      });

      const bgPath = path.join(workDir, `bg_${idx}.png`);
      const ovPath = path.join(workDir, `ov_${idx}.png`);
      const segPath = path.join(workDir, `seg_${idx}.mp4`);
      await fs.writeFile(bgPath, stagePng);
      await fs.writeFile(ovPath, overlayPng);

      const zoomFrames = Math.ceil((segDuration + 0.8) * VIDEO_FPS);
      const durStr = segDuration.toFixed(2);
      const panSign = idx % 2 === 0 ? '+' : '-';

      const videoChain =
        `[0:v]zoompan=z='min(zoom+0.0024,1.15)':x='iw/2-(iw/zoom/2)${panSign}sin(on/12)*10':y='ih/2-(ih/zoom/2)':d=${zoomFrames}:s=${OUTPUT_WIDTH}x${OUTPUT_HEIGHT}:fps=${VIDEO_FPS},format=rgba[bg];` +
        `[bg][1:v]overlay=0:y='if(lt(t,0.35),36*(1-t/0.35),0)':shortest=1[fg];` +
        `[fg][2:v]overlay=x='-${OUTPUT_WIDTH}+${OUTPUT_WIDTH}*min(t/${durStr},1)':y=${OUTPUT_HEIGHT - 5}:shortest=1[v]`;

      const args = voiceInfo
        ? [
            '-y',
            '-loop',
            '1',
            '-i',
            bgPath,
            '-loop',
            '1',
            '-i',
            ovPath,
            '-loop',
            '1',
            '-i',
            barPath,
            '-i',
            voiceInfo.path,
            '-f',
            'lavfi',
            '-t',
            String(segDuration + 1),
            '-i',
            'sine=frequency=130.81:sample_rate=24000',
            '-filter_complex',
            `${videoChain};[4:a]volume=0.02,aresample=24000[pad];[3:a]aresample=24000[vo];[vo][pad]amix=inputs=2:duration=first:dropout_transition=1[a]`,
            '-map',
            '[v]',
            '-map',
            '[a]',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-tune',
            'zerolatency',
            '-threads',
            '0',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '64k',
            '-ar',
            '24000',
            '-ac',
            '1',
            '-shortest',
            segPath,
          ]
        : [
            '-y',
            '-loop',
            '1',
            '-i',
            bgPath,
            '-loop',
            '1',
            '-i',
            ovPath,
            '-loop',
            '1',
            '-i',
            barPath,
            '-f',
            'lavfi',
            '-t',
            durStr,
            '-i',
            'sine=frequency=130.81:sample_rate=24000',
            '-filter_complex',
            `${videoChain};[3:a]volume=0.025,afade=t=in:st=0:d=0.3,afade=t=out:st=${Math.max(0.5, segDuration - 0.5).toFixed(2)}:d=0.4[a]`,
            '-map',
            '[v]',
            '-map',
            '[a]',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-tune',
            'zerolatency',
            '-threads',
            '0',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '64k',
            '-ar',
            '24000',
            '-ac',
            '1',
            '-t',
            durStr,
            segPath,
          ];

      await runExec(ffmpegBin, args, { timeout: FFMPEG_SEGMENT_TIMEOUT_MS });
      segmentPaths.push(segPath);
    }

    const concatListPath = path.join(workDir, 'concat.txt');
    const concatContent = segmentPaths
      .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
      .join('\n');
    await fs.writeFile(concatListPath, concatContent, 'utf8');

    const finalMp4Path = path.join(workDir, 'final.mp4');
    await runExec(
      ffmpegBin,
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatListPath,
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        finalMp4Path,
      ],
      { timeout: 25000 }
    );

    const mp4Buffer = await fs.readFile(finalMp4Path);
    return {
      buffer: mp4Buffer,
      sceneCount: totalSteps,
      estimatedDurationSec: Math.round(estimatedTotalDuration),
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.error('Short video rendering failed', { error: err.message, stderr: err.stderr });
    throw new AppError(
      `Video rendering failed: ${err.message || 'FFmpeg processing error'}`,
      502,
      'VIDEO_RENDER_FAILED'
    );
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

function brandSubtitleForType(brandType, authorSubtitle) {
  return brandType === 'COMPANY'
    ? 'Technology & Business Automation'
    : authorSubtitle || 'Senior Full-Stack & AI Engineer';
}
