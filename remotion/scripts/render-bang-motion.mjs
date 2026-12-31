import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import ffmpegPath from 'ffmpeg-static';
import { openBrowser } from '@remotion/renderer';
import { synthesizeNarrationWithWordTimings } from '../src/utils/ttsWordSync.mjs';
import {
  generateElectronicBeatWav,
  generatePopWav,
  generateWhooshWav,
} from '../src/audio/synthAudio.mjs';
import { buildBangMotionHtml } from '../src/bang-motion/buildHtml.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith('--')) {
      const name = key.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[name] = 'true';
      } else {
        args[name] = next;
        i += 1;
      }
    }
  }
  return args;
}

function buildSegmentsFromPayload(payload) {
  const script = payload.videoScript || payload || {};
  const targetSec = Math.max(15, Math.min(300, Number(payload.targetDurationSec || script.targetDurationSec || 45)));
  const rawScenes = Array.isArray(script.scenes) ? script.scenes : [];

  const rawSegments = [];

  rawSegments.push({
    type: 'hook',
    eyebrow: script.eyebrow || 'STRATEGIC INSIGHT',
    headline: script.videoTitle || payload.brandName || 'LinkedIn Authority',
    highlight: script.highlightPhrase || '',
    subtext: script.subtitle || payload.brandSubtitle || '',
    visualTheme: 'SPOTLIGHT_CARD',
    visualAccent: rawScenes[0]?.visualAccent || 'CYAN',
    visualCodeOrStat: script.eyebrow || 'DEEP DIVE',
    narrationText: script.hookVoiceover || script.videoTitle || '',
  });

  rawScenes.forEach((scene, idx) => {
    const bullets = Array.isArray(scene.bullets)
      ? scene.bullets
      : scene.keyPoint
        ? [scene.keyPoint]
        : scene.caption
          ? [scene.caption]
          : [];
    rawSegments.push({
      type: 'scene',
      eyebrow: scene.badge || scene.title || scene.eyebrow || `0${idx + 1}`,
      headline: scene.headline || scene.title || `Key Takeaway ${idx + 1}`,
      highlight: scene.highlightPhrase || scene.highlight || '',
      subtext: scene.keyPoint || scene.subtext || scene.caption || '',
      stat: scene.visualCodeOrStat || scene.stat || scene.metric || '',
      visualTheme: scene.visualTheme || '',
      visualAccent: scene.visualAccent || 'CYAN',
      visualCodeOrStat: scene.visualCodeOrStat || scene.stat || '',
      bullets,
      narrationText: scene.voiceover || scene.headline || '',
    });
  });

  rawSegments.push({
    type: 'outro',
    eyebrow: payload.brandName || 'Follow',
    headline: script.outroCta || 'Turn expertise into consistent reach',
    highlight: 'consistent reach',
    subtext: script.outroCta || 'Follow for more',
    visualTheme: 'SPOTLIGHT_CARD',
    visualAccent: 'EMERALD',
    narrationText: script.outroVoiceover || script.outroCta || '',
  });

  const fallbackSlot = targetSec / Math.max(1, rawSegments.length);
  return rawSegments.map((seg) => ({
    ...seg,
    defaultDurationSec: Math.max(2.4, fallbackSlot),
  }));
}

async function resolveLocalBrowserExecutable() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (process.platform !== 'win32') return null;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next browser binary
    }
  }
  return null;
}

async function runFfmpegFramePipeline({
  page,
  durationSec,
  fps,
  width = 720,
  height = 1280,
  outPath,
  audioTracks,
  sfxWhooshPath,
  sfxPopPath,
  sfxTriggersSec,
  bgmPath,
}) {
  const client = page.mainFrame()._client();
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));

  const ffmpegArgs = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(fps),
    '-i', 'pipe:0',
  ];

  // Add BGM as input 1
  ffmpegArgs.push('-i', bgmPath);
  const voiceInputIndices = [];
  let nextInputIdx = 2;

  for (const track of audioTracks) {
    ffmpegArgs.push('-i', track.audioFile);
    voiceInputIndices.push({ index: nextInputIdx, startSec: track.start });
    nextInputIdx += 1;
  }

  let whooshIndex = null;
  if (sfxWhooshPath && sfxTriggersSec.length > 0) {
    ffmpegArgs.push('-i', sfxWhooshPath);
    whooshIndex = nextInputIdx;
    nextInputIdx += 1;
  }

  let popIndex = null;
  if (sfxPopPath && sfxTriggersSec.length > 0) {
    ffmpegArgs.push('-i', sfxPopPath);
    popIndex = nextInputIdx;
    nextInputIdx += 1;
  }

  const filterParts = [];
  const mixInputs = [];

  const hasVoice = voiceInputIndices.length > 0;
  const bgmGain = hasVoice ? 0.14 : 0.3;
  filterParts.push(`[1:a]volume=${bgmGain},afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(0, durationSec - 0.8).toFixed(2)}:d=0.8[bgm]`);
  mixInputs.push('[bgm]');

  voiceInputIndices.forEach((v, i) => {
    const delayMs = Math.max(0, Math.round(v.startSec * 1000));
    filterParts.push(`[${v.index}:a]adelay=${delayMs}|${delayMs},volume=1.15[vo${i}]`);
    mixInputs.push(`[vo${i}]`);
  });

  if (whooshIndex !== null) {
    const splitLabels = sfxTriggersSec.map((_, i) => `[ws${i}]`).join('');
    filterParts.push(`[${whooshIndex}:a]asplit=${sfxTriggersSec.length}${splitLabels}`);
    sfxTriggersSec.forEach((sec, i) => {
      const delayMs = Math.max(0, Math.round(Math.max(0, sec - 0.08) * 1000));
      filterParts.push(`[ws${i}]adelay=${delayMs}|${delayMs},volume=0.22[sfx${i}]`);
      mixInputs.push(`[sfx${i}]`);
    });
  }

  if (popIndex !== null) {
    const popLabels = sfxTriggersSec.map((_, i) => `[pp${i}]`).join('');
    filterParts.push(`[${popIndex}:a]asplit=${sfxTriggersSec.length}${popLabels}`);
    sfxTriggersSec.forEach((sec, i) => {
      const delayMs = Math.max(0, Math.round((sec + 0.25) * 1000));
      filterParts.push(`[pp${i}]adelay=${delayMs}|${delayMs},volume=0.18[psfx${i}]`);
      mixInputs.push(`[psfx${i}]`);
    });
  }

  filterParts.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:normalize=0,atrim=0:${durationSec.toFixed(3)}[aout]`);

  ffmpegArgs.push(
    '-filter_complex', filterParts.join(';'),
    '-map', '0:v:0',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', durationSec > 85 ? 'veryfast' : 'medium',
    '-crf', durationSec > 85 ? '24' : '23',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-movflags', '+faststart',
    '-t', durationSec.toFixed(3),
    outPath
  );

  const proc = spawn(ffmpegPath, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderrTail = '';
  proc.stderr.on('data', (chunk) => {
    stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
  });

  const exitPromise = once(proc, 'close');

  for (let frame = 0; frame < totalFrames; frame += 1) {
    const tSec = Math.min(durationSec, frame / fps);
    await client.send('Runtime.evaluate', {
      expression: `window.OPENER && window.OPENER.seek(${tSec.toFixed(4)});`,
    });
    const screenshot = await client.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: durationSec > 85 ? 84 : 90,
      clip: { x: 0, y: 0, width, height, scale: 1 },
    });
    const buf = Buffer.from(screenshot.value.data, 'base64');
    if (!proc.stdin.write(buf)) {
      await once(proc.stdin, 'drain');
    }
  }

  proc.stdin.end();
  const [code] = await exitPromise;
  if (code !== 0) {
    throw new Error(`FFmpeg exited with code ${code}: ${stderrTail}`);
  }
}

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

    const voicedResults = await synthesizeNarrationWithWordTimings(ttsInput, workDir, {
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

    const gsapPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/bang-motion/gsap.min.js');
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
      chromiumOptions: {
        enableMultiProcessOnLinux: true,
      },
    });
    const page = await browser.newPage({});
    await page.setViewport({ width: stageWidth, height: stageHeight, deviceScaleFactor: 1 });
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
