import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import ffmpegPath from 'ffmpeg-static';

export function parseArgs(argv) {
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

export function buildSegmentsFromPayload(payload) {
  const script = payload.videoScript || payload || {};
  const targetSec = Math.max(
    15,
    Math.min(300, Number(payload.targetDurationSec || script.targetDurationSec || 45))
  );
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

export async function resolveLocalBrowserExecutable() {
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

export function createStaticRouteServer(routesMap) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const cleanPath = String(req.url || '/').split('?')[0];
        if (cleanPath === '/favicon.ico') {
          res.writeHead(204);
          return res.end();
        }
        const filePath = routesMap.get(cleanPath);
        if (!filePath) {
          res.writeHead(404);
          return res.end('Not found');
        }
        const buf = await fs.readFile(filePath);
        const ext = path.extname(filePath).toLowerCase();
        const mime =
          ext === '.html'
            ? 'text/html; charset=utf-8'
            : ext === '.js' || ext === '.mjs'
              ? 'application/javascript; charset=utf-8'
              : ext === '.json'
                ? 'application/json; charset=utf-8'
                : 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': mime,
          'Content-Length': buf.length,
          'Cache-Control': 'no-store',
        });
        return res.end(buf);
      } catch {
        res.writeHead(500);
        return res.end('Server error');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

export async function runFfmpegFramePipeline({
  page,
  durationSec,
  fps,
  width = 720,
  height = 1280,
  seekExpressionFn = (t) => `window.OPENER && window.OPENER.seek(${t});`,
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
    '-i', bgmPath,
  ];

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
  filterParts.push(
    `[1:a]volume=${bgmGain},afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(0, durationSec - 0.8).toFixed(2)}:d=0.8[bgm]`
  );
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

  filterParts.push(
    `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:normalize=0,atrim=0:${durationSec.toFixed(3)}[aout]`
  );

  ffmpegArgs.push(
    '-filter_complex', filterParts.join(';'),
    '-map', '0:v:0',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', durationSec > 85 ? 'fast' : 'medium',
    '-crf', durationSec > 85 ? '21' : '19',
    '-profile:v', 'high',
    '-level', '4.1',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', durationSec > 85 ? '160k' : '192k',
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
      expression: seekExpressionFn(tSec.toFixed(4)),
    });
    const screenshot = await client.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: durationSec > 85 ? 90 : 94,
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
