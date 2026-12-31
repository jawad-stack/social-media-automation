#!/usr/bin/env node
import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import {
  generateElectronicBeatWav,
  generatePopWav,
  generateWhooshWav,
} from '../src/audio/synthAudio.mjs';
import { synthesizeNarrationWithWordTimings } from '../src/utils/ttsWordSync.mjs';

function resolveBrowserExecutable() {
  if (process.env.REMOTION_BROWSER_EXECUTABLE && existsSync(process.env.REMOTION_BROWSER_EXECUTABLE)) {
    return process.env.REMOTION_BROWSER_EXECUTABLE;
  }
  if (process.platform === 'win32') {
    for (const candidate of [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ]) {
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REMOTION_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith('--')) {
      const name = key.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[name] = val;
    }
  }
  return args;
}

function createStaticDirServer(dirPath) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const cleanName = path.basename(String(req.url || '').split('?')[0]);
        if (!cleanName) {
          res.writeHead(404);
          return res.end();
        }
        const filePath = path.join(dirPath, cleanName);
        const buf = await fs.readFile(filePath);
        const ext = path.extname(cleanName).toLowerCase();
        const mime = ext === '.mp3' ? 'audio/mpeg' : ext === '.wav' ? 'audio/wav' : 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': mime,
          'Content-Length': buf.length,
          'Accept-Ranges': 'bytes',
        });
        res.end(buf);
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

function buildSegmentsFromScript({
  videoScript,
  brandName = 'Jawad Iqbal',
  brandSubtitle = 'Senior Full-Stack & AI Engineer',
}) {
  const rawScenes = Array.isArray(videoScript?.scenes) ? videoScript.scenes : [];
  const requestedTotal = Number(videoScript?.targetSceneCount) || 0;
  const includeOutro = requestedTotal !== 2;
  const middleScenes =
    requestedTotal >= 3
      ? rawScenes.slice(0, Math.max(1, requestedTotal - 2))
      : requestedTotal === 2
        ? rawScenes.slice(0, 1)
        : rawScenes;

  const segments = [
    {
      frameType: 'cover',
      badge: videoScript.eyebrow || 'ENGINEERING REEL',
      headline: videoScript.videoTitle,
      highlightPhrase: videoScript.highlightPhrase || '',
      keyPoint: videoScript.subtitle || '',
      visualTheme: 'SPOTLIGHT_CARD',
      visualAccent: middleScenes[0]?.visualAccent || 'CYAN',
      visualCodeOrStat: videoScript.eyebrow || 'DEEP DIVE',
      voiceover: videoScript.hookVoiceover || videoScript.videoTitle,
      fallbackDurationSec: 3.2,
    },
    ...middleScenes.map((scene, idx) => ({
      frameType: 'scene',
      badge: scene.badge || `STEP 0${idx + 1}`,
      headline: scene.headline,
      highlightPhrase: scene.highlightPhrase || '',
      keyPoint: scene.keyPoint,
      visualTheme: scene.visualTheme || 'ARCHITECTURE_FLOW',
      visualAccent: scene.visualAccent || 'CYAN',
      visualCodeOrStat: scene.visualCodeOrStat || scene.badge || `STEP 0${idx + 1}`,
      voiceover: scene.voiceover || `${scene.headline}. ${scene.keyPoint}`,
      fallbackDurationSec: 3.8,
    })),
  ];

  if (includeOutro) {
    segments.push({
      frameType: 'outro',
      badge: 'NEXT STEP',
      headline: videoScript.outroCta || 'Follow for practical AI systems',
      highlightPhrase: 'practical',
      keyPoint: brandSubtitle,
      visualTheme: 'SPOTLIGHT_CARD',
      visualAccent: 'EMERALD',
      visualCodeOrStat: brandName,
      voiceover: videoScript.outroVoiceover || videoScript.outroCta || 'Follow for more insights.',
      fallbackDurationSec: 3.0,
    });
  }

  return segments;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.input || !args.out) {
    console.error('Usage: node scripts/render-reel.mjs --input payload.json --out out.mp4');
    process.exit(2);
  }

  const payload = JSON.parse(await fs.readFile(args.input, 'utf8'));
  const workDir = path.join(os.tmpdir(), `remotion-job-${crypto.randomBytes(6).toString('hex')}`);
  await fs.mkdir(workDir, { recursive: true });

  const { server, baseUrl } = await createStaticDirServer(workDir);

  try {
    const rawSegments = buildSegmentsFromScript(payload);
    const ttsEnabled = payload.enableTts !== false;

    const language = payload.language || payload.videoScript?.language || 'EN';
    const [ttsResults] = await Promise.all([
      synthesizeNarrationWithWordTimings(rawSegments, workDir, {
        language,
        enableTts: ttsEnabled,
      }),
      generateWhooshWav(path.join(workDir, 'whoosh.wav')),
      generatePopWav(path.join(workDir, 'pop.wav')),
    ]);

    const totalSec = ttsResults.reduce((acc, item) => acc + item.durationSec, 0);
    await generateElectronicBeatWav(path.join(workDir, 'bgm.wav'), Math.ceil(totalSec + 2));

    const segments = rawSegments.map((seg, idx) => {
      const tts = ttsResults[idx];
      return {
        ...seg,
        durationSec: tts.durationSec,
        wordTimings: tts.wordTimings,
        audioUrl: tts.audioFile ? `${baseUrl}/${path.basename(tts.audioFile)}` : '',
      };
    });

    const inputProps = {
      aspectRatio: payload.aspectRatio || payload.videoScript?.aspectRatio || '9:16',
      brandName: payload.brandName || 'Jawad Iqbal',
      brandSubtitle:
        payload.brandType === 'COMPANY'
          ? 'Technology & Business Automation'
          : payload.brandSubtitle || 'Senior Full-Stack & AI Engineer',
      brandType: payload.brandType || 'PERSONAL',
      eyebrow: payload.videoScript?.eyebrow || 'ENGINEERING REEL',
      videoTitle: payload.videoScript?.videoTitle || '',
      highlightPhrase: payload.videoScript?.highlightPhrase || '',
      subtitle: payload.videoScript?.subtitle || '',
      outroCta: payload.videoScript?.outroCta || '',
      audioAssets: {
        bgmUrl: `${baseUrl}/bgm.wav`,
        whooshUrl: `${baseUrl}/whoosh.wav`,
        popUrl: `${baseUrl}/pop.wav`,
      },
      segments,
    };

    const entryPoint = path.join(REMOTION_ROOT, 'src', 'index.js');
    const bundleLocation = await bundle({
      entryPoint,
      onProgress: (p) => {
        if (p % 25 === 0) console.log(`Bundling Remotion: ${p}%`);
      },
    });

    const browserExecutable = resolveBrowserExecutable();

    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: 'ShortReel',
      inputProps,
      ...(browserExecutable ? { browserExecutable } : {}),
    });

    await renderMedia({
      composition,
      serveUrl: bundleLocation,
      codec: 'h264',
      audioCodec: 'aac',
      pixelFormat: 'yuv420p',
      scale: 1.5,
      crf: 19,
      jpegQuality: 92,
      audioBitrate: '192k',
      outputLocation: path.resolve(args.out),
      inputProps,
      ...(browserExecutable ? { browserExecutable } : {}),
      chromiumOptions: {
        enableMultiProcessOnLinux: true,
        gl: 'swangle',
      },
    });

    const stat = await fs.stat(path.resolve(args.out));
    console.log(
      JSON.stringify({
        ok: true,
        outputPath: path.resolve(args.out),
        sizeBytes: stat.size,
        durationInFrames: composition.durationInFrames,
        fps: composition.fps,
        sceneCount: segments.length,
        estimatedDurationSec: Math.round(totalSec),
      })
    );
  } finally {
    server.close();
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('Remotion render error:', err);
  process.exit(1);
});
