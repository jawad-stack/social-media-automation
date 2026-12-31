import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Resvg } from '@resvg/resvg-js';
import ffmpegPath from 'ffmpeg-static';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { logger } from '../../utils/logger.js';

const execFileAsync = promisify(execFile);

const VIDEO_WIDTH = 720;
const VIDEO_HEIGHT = 1280;
const DEFAULT_VOICE = 'en-US-AndrewMultilingualNeural';
const DEFAULT_SILENT_DURATION_SEC = 4.2;

function getPalette(brandType) {
  return {
    bg: '#0A0E17',
    surface: '#111827',
    emerald: '#10B981',
    emeraldText: '#052E16',
    cyan: '#38BDF8',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    divider: '#1E293B',
    track: '#1E293B',
    border: brandType === 'COMPANY' ? '#10B981' : '#38BDF8',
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

function wrapTextLines(text = '', maxCharsPerLine = 32, maxLines = 5) {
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

/**
 * Render one vertical 720x1280 PNG frame matching the user's editorial dark theme.
 */
export function renderVideoSceneFramePng({
  frameType = 'scene',
  eyebrow = 'ENGINEERING REEL',
  badge = '',
  headline,
  highlightPhrase = '',
  bodyText = '',
  subtitleText = '',
  stepIndex = 0,
  totalSteps = 5,
  brandName = 'Jawad Iqbal',
  brandSubtitle = 'Senior Full-Stack & AI Engineer',
  brandType = 'PERSONAL',
}) {
  const palette = getPalette(brandType);
  const segmentGap = 10;
  const barWidth = VIDEO_WIDTH - 96;
  const segW = Math.floor((barWidth - segmentGap * (totalSteps - 1)) / totalSteps);

  const progressBarSvg = Array.from({ length: totalSteps })
    .map((_, idx) => {
      const x = 48 + idx * (segW + segmentGap);
      const fill = idx <= stepIndex ? palette.emerald : palette.track;
      return `<rect x="${x}" y="52" width="${segW}" height="6" rx="3" fill="${fill}" />`;
    })
    .join('\n');

  const headlineLines = tokenizeHighlightedLines(headline, highlightPhrase, 17, 4);
  const headlineY = frameType === 'cover' ? 280 : frameType === 'outro' ? 350 : 250;
  const lineHeight = frameType === 'cover' ? 62 : 56;
  const headlineFont = frameType === 'cover' ? 50 : 44;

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
      return `<text x="56" y="${y}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="${headlineFont}" font-weight="700">${tspans}</text>`;
    })
    .join('\n');

  let bodyBlockSvg = '';
  const contentStartY = headlineY + headlineLines.length * lineHeight + 36;

  if (frameType === 'cover') {
    const subLines = wrapTextLines(bodyText, 30, 4);
    bodyBlockSvg = `
      ${subLines
        .map(
          (line, idx) =>
            `<text x="56" y="${contentStartY + idx * 38}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="25">${escapeXml(line)}</text>`
        )
        .join('\n')}
      <rect x="56" y="${Math.min(contentStartY + subLines.length * 38 + 44, 880)}" width="270" height="52" rx="10" fill="${palette.emerald}" />
      <text x="191" y="${Math.min(contentStartY + subLines.length * 38 + 77, 913)}" text-anchor="middle" fill="${palette.emeraldText}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="1.5">WATCH TILL END</text>
    `;
  } else if (frameType === 'outro') {
    const subLines = wrapTextLines(bodyText || 'Practical engineering & AI workflows every week.', 30, 3);
    bodyBlockSvg = `
      ${subLines
        .map(
          (line, idx) =>
            `<text x="56" y="${contentStartY + idx * 38}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="25">${escapeXml(line)}</text>`
        )
        .join('\n')}
      <rect x="56" y="${Math.min(contentStartY + subLines.length * 38 + 40, 880)}" width="310" height="54" rx="10" fill="${palette.emerald}" />
      <text x="211" y="${Math.min(contentStartY + subLines.length * 38 + 74, 914)}" text-anchor="middle" fill="${palette.emeraldText}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="1.2">SAVE &amp; FOLLOW</text>
    `;
  } else {
    const pointLines = wrapTextLines(bodyText, 29, 6);
    const boxHeight = Math.max(150, pointLines.length * 38 + 64);
    bodyBlockSvg = `
      <rect x="56" y="${contentStartY}" width="608" height="${boxHeight}" rx="16" fill="${palette.surface}" />
      <rect x="56" y="${contentStartY}" width="8" height="${boxHeight}" rx="4" fill="${palette.emerald}" />
      ${pointLines
        .map(
          (line, idx) =>
            `<text x="86" y="${contentStartY + 52 + idx * 38}" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="25">${escapeXml(line)}</text>`
        )
        .join('\n')}
      ${
        subtitleText
          ? `<text x="56" y="${contentStartY + boxHeight + 48}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20">${escapeXml(
              sanitizeText(subtitleText).slice(0, 48)
            )}</text>`
          : ''
      }
    `;
  }

  const kickerText = sanitizeText(badge || eyebrow).toUpperCase();
  const kickerY = frameType === 'cover' ? 230 : frameType === 'outro' ? 300 : 200;
  const stepLabel = `${String(stepIndex + 1).padStart(2, '0')} / ${String(totalSteps).padStart(2, '0')}`;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${VIDEO_WIDTH}" height="${VIDEO_HEIGHT}" viewBox="0 0 ${VIDEO_WIDTH} ${VIDEO_HEIGHT}">
      <rect width="${VIDEO_WIDTH}" height="${VIDEO_HEIGHT}" fill="${palette.bg}" />
      ${progressBarSvg}
      <text x="56" y="${kickerY}" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="2.5">${escapeXml(kickerText)}</text>
      ${headlineSvg}
      ${bodyBlockSvg}
      <line x1="56" y1="1120" x2="664" y2="1120" stroke="${palette.divider}" stroke-width="2" />
      <circle cx="84" cy="1178" r="24" fill="${palette.surface}" stroke="${palette.emerald}" stroke-width="2.5" />
      <text x="84" y="1185" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="16" font-weight="700">${escapeXml(
        getInitials(brandName)
      )}</text>
      <text x="122" y="1172" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20" font-weight="700">${escapeXml(
        sanitizeText(brandName)
      )}</text>
      <text x="122" y="1198" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="16">${escapeXml(
        sanitizeText(brandSubtitle).slice(0, 38)
      )}</text>
      <text x="664" y="1184" text-anchor="end" fill="${palette.cyan}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="700">${escapeXml(
        stepLabel
      )}</text>
    </svg>
  `.trim();

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: VIDEO_WIDTH } });
  return resvg.render().asPng();
}

async function synthesizeTtsSegment(text, destMp3Path, voice = DEFAULT_VOICE) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(sanitizeText(text));
  const chunks = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('tts_timeout')), 8000);
    audioStream.on('data', (chunk) => chunks.push(chunk));
    audioStream.on('end', () => {
      clearTimeout(timer);
      resolve();
    });
    audioStream.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
  const buf = Buffer.concat(chunks);
  if (buf.length < 100) {
    throw new Error('Empty TTS audio stream');
  }
  await fs.writeFile(destMp3Path, buf);
}

/**
 * Render an H.264 + AAC 720x1280 vertical MP4 video completely free using @resvg/resvg-js,
 * optional free msedge-tts voiceover (with automatic silent-audio fallback), and ffmpeg-static.
 */
export async function renderShortVideoMp4Buffer(
  {
    videoScript,
    brandName = 'Jawad Iqbal',
    authorSubtitle = 'Senior Full-Stack & AI Engineer',
    brandType = 'PERSONAL',
    enableTts = true,
    ffmpegBin = ffmpegPath,
  },
  deps = {}
) {
  if (!ffmpegBin) {
    throw new Error('ffmpeg binary path is unavailable');
  }

  const runExec = deps.execFileAsync || execFileAsync;
  const synthesizeVoice = deps.synthesizeTts || synthesizeTtsSegment;
  const scenes = videoScript?.scenes || [];

  const frameSpecs = [
    {
      frameType: 'cover',
      eyebrow: videoScript.eyebrow || 'ENGINEERING REEL',
      badge: videoScript.eyebrow || 'ENGINEERING REEL',
      headline: videoScript.videoTitle,
      highlightPhrase: videoScript.highlightPhrase || '',
      bodyText: videoScript.subtitle || '',
      voiceover: videoScript.hookVoiceover || videoScript.videoTitle,
    },
    ...scenes.map((scene, idx) => ({
      frameType: 'scene',
      eyebrow: videoScript.eyebrow || 'ENGINEERING REEL',
      badge: scene.badge || `STEP 0${idx + 1}`,
      headline: scene.headline,
      highlightPhrase: scene.highlightPhrase || '',
      bodyText: scene.keyPoint,
      subtitleText: '',
      voiceover: scene.voiceover || `${scene.headline}. ${scene.keyPoint}`,
    })),
    {
      frameType: 'outro',
      eyebrow: videoScript.eyebrow || 'KEY TAKEAWAY',
      badge: 'NEXT STEP',
      headline: videoScript.outroCta || 'Follow for more practical engineering notes',
      highlightPhrase: 'practical engineering',
      bodyText: brandSubtitleForType(brandType, authorSubtitle),
      voiceover: videoScript.outroVoiceover || videoScript.outroCta || 'Follow for more insights.',
    },
  ];

  const workDir = path.join(os.tmpdir(), `reel-${crypto.randomBytes(6).toString('hex')}`);
  await fs.mkdir(workDir, { recursive: true });

  const totalSteps = frameSpecs.length;
  const segmentPaths = [];

  try {
    for (let idx = 0; idx < totalSteps; idx += 1) {
      const spec = frameSpecs[idx];
      const pngBuffer = renderVideoSceneFramePng({
        ...spec,
        stepIndex: idx,
        totalSteps,
        brandName,
        brandSubtitle: brandSubtitleForType(brandType, authorSubtitle),
        brandType,
      });

      const pngPath = path.join(workDir, `frame_${idx}.png`);
      const audioPath = path.join(workDir, `voice_${idx}.mp3`);
      const segPath = path.join(workDir, `seg_${idx}.mp4`);
      await fs.writeFile(pngPath, pngBuffer);

      let hasVoiceAudio = false;
      if (enableTts && spec.voiceover) {
        try {
          await synthesizeVoice(spec.voiceover, audioPath);
          hasVoiceAudio = true;
        } catch (ttsErr) {
          logger.warn('Free TTS fallback to silent visual frame', {
            sceneIndex: idx,
            error: ttsErr.message,
          });
        }
      }

      const args = hasVoiceAudio
        ? [
            '-y',
            '-loop',
            '1',
            '-i',
            pngPath,
            '-i',
            audioPath,
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-tune',
            'stillimage',
            '-threads',
            '2',
            '-r',
            '24',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '96k',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-shortest',
            segPath,
          ]
        : [
            '-y',
            '-loop',
            '1',
            '-t',
            String(DEFAULT_SILENT_DURATION_SEC),
            '-i',
            pngPath,
            '-f',
            'lavfi',
            '-t',
            String(DEFAULT_SILENT_DURATION_SEC),
            '-i',
            'anullsrc=r=44100:cl=stereo',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-tune',
            'stillimage',
            '-threads',
            '2',
            '-r',
            '24',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '64k',
            '-shortest',
            segPath,
          ];

      await runExec(ffmpegBin, args, { timeout: 30000 });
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
      { timeout: 30000 }
    );

    const mp4Buffer = await fs.readFile(finalMp4Path);
    return {
      buffer: mp4Buffer,
      sceneCount: totalSteps,
      estimatedDurationSec: Math.round(totalSteps * DEFAULT_SILENT_DURATION_SEC),
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

function brandSubtitleForType(brandType, authorSubtitle) {
  return brandType === 'COMPANY'
    ? 'Technology & Business Automation'
    : authorSubtitle || 'Senior Full-Stack & AI Engineer';
}
