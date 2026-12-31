import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser } from '@remotion/renderer';
import { synthesizeNarrationWithWordTimings } from '../src/utils/ttsWordSync.mjs';
import {
  generateElectronicBeatWav,
  generatePopWav,
  generateWhooshWav,
} from '../src/audio/synthAudio.mjs';
import { buildBangMotionHtml } from '../src/bang-motion/buildHtml.mjs';
import {
  buildSegmentsFromPayload,
  parseArgs,
  resolveLocalBrowserExecutable,
  runFfmpegFramePipeline,
} from '../src/utils/browserPipeline.mjs';

async function main() {
  const args = parseArgs(process.argv);
  if (!args.input || !args.out) {
    throw new Error('Usage: node scripts/render-bang-motion.mjs --input <payload.json> --out <output.mp4>');
  }

  const inputRaw = await fs.readFile(path.resolve(args.input), 'utf8');
  const payload = JSON.parse(inputRaw);
  const script = payload.videoScript || payload || {};
  const enableTts = payload.enableTts !== false && script.enableTts !== false;
  const fps = 30;

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bang-motion-render-'));
  let browser = null;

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

    const gsapPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../src/bang-motion/gsap.min.js'
    );
    const gsapSource = await fs.readFile(gsapPath, 'utf8');

    const aspectRatio = payload.aspectRatio || script.aspectRatio || '9:16';
    const isLandscape = aspectRatio === '16:9';
    const stageWidth = isLandscape ? 1280 : 720;
    const stageHeight = isLandscape ? 720 : 1280;

    const html = buildBangMotionHtml({
      segments: compiledSegments,
      brandName: payload.brandName || 'LinkedIn Autopilot',
      brandSubtitle: payload.brandSubtitle || '',
      brandType: payload.brandType || 'COMPANY',
      eyebrow: script.eyebrow || 'STRATEGIC INSIGHT',
      videoTitle: script.videoTitle || payload.brandName || '',
      highlightPhrase: script.highlightPhrase || '',
      subtitle: script.subtitle || '',
      outroCta: script.outroCta || 'Follow for more',
      totalDurationSec,
      aspectRatio,
      gsapSource,
    });

    const htmlPath = path.join(workDir, 'reel.html');
    await fs.writeFile(htmlPath, html, 'utf8');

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
    await page.goto({ url: pathToFileURL(htmlPath).href, timeout: 30000 });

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
      seekExpressionFn: (t) => `window.OPENER && window.OPENER.seek(${t});`,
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
        renderEngine: 'BANG_MOTION_GH_ACTIONS',
      })
    );
  } finally {
    if (browser) {
      await browser.close({ silent: true }).catch(() => {});
    }
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
