#!/usr/bin/env node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from '@remotion/renderer';
import { synthesizeNarrationWithWordTimings } from '../src/utils/ttsWordSync.mjs';
import {
  generateElectronicBeatWav,
  generatePopWav,
  generateWhooshWav,
} from '../src/audio/synthAudio.mjs';
import { buildCartoon3dHtml } from '../src/cartoon-3d/buildCartoonHtml.mjs';
import {
  buildSegmentsFromPayload,
  createStaticRouteServer,
  parseArgs,
  resolveLocalBrowserExecutable,
  runFfmpegFramePipeline,
} from '../src/utils/browserPipeline.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REMOTION_ROOT = path.resolve(__dirname, '..');

async function main() {
  const args = parseArgs(process.argv);
  if (!args.input || !args.out) {
    throw new Error('Usage: node scripts/render-cartoon-3d.mjs --input <payload.json> --out <output.mp4>');
  }

  const inputRaw = await fs.readFile(path.resolve(args.input), 'utf8');
  const payload = JSON.parse(inputRaw);
  const script = payload.videoScript || payload || {};
  const enableTts = payload.enableTts !== false && script.enableTts !== false;
  const fps = 30;

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cartoon-3d-render-'));
  let browser = null;
  let server = null;

  try {
    const rawSegments = buildSegmentsFromPayload(payload);
    const ttsInput = rawSegments.map((seg, idx) => ({
      id: `seg-${idx}`,
      voiceover: seg.narrationText,
      fallbackDurationSec: seg.defaultDurationSec,
    }));

    const language = payload.language || script.language || 'EN';
    const voicedResults = await synthesizeNarrationWithWordTimings(ttsInput, workDir, {
      language,
      enableTts,
    });

    let cursor = 0;
    const compiledSegments = rawSegments.map((seg, idx) => {
      const voice = voicedResults[idx] || {};
      const segDur = Math.max(2.0, Number(voice.durationSec || seg.defaultDurationSec || 4));
      const start = cursor;
      const end = start + segDur;
      cursor = end;
      return {
        ...seg,
        start,
        end,
        duration: segDur,
        audioFile: voice.audioFile || null,
        wordTimings: Array.isArray(voice.wordTimings) ? voice.wordTimings : [],
      };
    });

    const totalDurationSec = Math.max(8, cursor);
    const bgmPath = path.join(workDir, 'bgm.wav');
    const whooshPath = path.join(workDir, 'whoosh.wav');
    const popPath = path.join(workDir, 'pop.wav');
    await Promise.all([
      generateElectronicBeatWav(bgmPath, totalDurationSec + 0.5),
      generateWhooshWav(whooshPath),
      generatePopWav(popPath),
    ]);

    const aspectRatio = payload.aspectRatio || script.aspectRatio || '9:16';
    const isLandscape = aspectRatio === '16:9';
    const stageWidth = isLandscape ? 1280 : 720;
    const stageHeight = isLandscape ? 720 : 1280;

    const html = buildCartoon3dHtml({
      segments: compiledSegments,
      brandName: payload.brandName || 'Jawad Iqbal',
      brandSubtitle: payload.brandSubtitle || '',
      brandType: payload.brandType || 'PERSONAL',
      eyebrow: script.eyebrow || 'CARTOON 3D',
      videoTitle: script.videoTitle || payload.brandName || '',
      subtitle: script.subtitle || '',
      totalDurationSec,
      aspectRatio,
      threeImportUrl: '/three.module.js',
    });

    const htmlPath = path.join(workDir, 'scene.html');
    await fs.writeFile(htmlPath, html, 'utf8');

    const threeBuildDir = path.join(REMOTION_ROOT, 'node_modules', 'three', 'build');
    const routes = new Map([
      ['/scene.html', htmlPath],
      ['/three.module.js', path.join(threeBuildDir, 'three.module.js')],
      ['/three.core.js', path.join(threeBuildDir, 'three.core.js')],
    ]);

    const srv = await createStaticRouteServer(routes);
    server = srv.server;

    const browserExecutable = await resolveLocalBrowserExecutable();
    browser = await openBrowser('chrome', {
      ...(browserExecutable ? { browserExecutable } : {}),
      forceDeviceScaleFactor: 1.5,
      chromiumOptions: {
        enableMultiProcessOnLinux: true,
        gl: browserExecutable ? 'angle' : 'swangle',
        flags: browserExecutable
          ? {}
          : {
              'enable-unsafe-swiftshader': true,
              'disable-gpu-sandbox': true,
              'ignore-gpu-blocklist': true,
            },
      },
    });
    const page = await browser.newPage({});
    await page.setViewport({ width: stageWidth, height: stageHeight, deviceScaleFactor: 1.5 });
    await page.goto({ url: `${srv.baseUrl}/scene.html`, timeout: 30000 });

    const webglCheck = await page.mainFrame()._client().send('Runtime.evaluate', {
      expression: 'Boolean(window.CARTOON3D && window.CARTOON3D.webglOk)',
    });
    if (!webglCheck?.value?.result?.value) {
      throw new Error('Cartoon 3D WebGL context unavailable inside headless browser');
    }

    const outPath = path.resolve(args.out);
    await fs.mkdir(path.dirname(outPath), { recursive: true });

    const audioTracks = compiledSegments.filter((s) => Boolean(s.audioFile));
    const sfxTriggersSec = compiledSegments.slice(1).map((s) => s.start);

    await runFfmpegFramePipeline({
      page,
      durationSec: totalDurationSec,
      fps,
      width: stageWidth,
      height: stageHeight,
      seekExpressionFn: (t) => `window.CARTOON3D && window.CARTOON3D.seek(${t});`,
      outPath,
      audioTracks,
      sfxWhooshPath: whooshPath,
      sfxPopPath: popPath,
      sfxTriggersSec,
      bgmPath,
    });

    const stat = await fs.stat(outPath);
    console.log(
      JSON.stringify({
        ok: true,
        outputPath: outPath,
        sizeBytes: stat.size,
        fps,
        sceneCount: compiledSegments.length,
        estimatedDurationSec: Math.round(totalDurationSec),
        renderEngine: 'CARTOON_3D_GH_ACTIONS',
      })
    );
  } finally {
    if (server) server.close();
    if (browser) await browser.close({ silent: true }).catch(() => {});
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
