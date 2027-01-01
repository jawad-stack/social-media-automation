#!/usr/bin/env node
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { parseArgs } from '../src/utils/browserPipeline.mjs';
import { sanitizeSpeechText } from '../src/utils/ttsWordSync.mjs';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const KAAGAZ_ENGINE = path.join(REPO_ROOT, 'kaagaz-lab/engine');

const EDGE_MALE_POOL = [
  'en-IN-PrabhatNeural',
  'ur-PK-SalmanNeural',
  'en-US-AndrewNeural',
  'en-GB-RyanNeural',
  'hi-IN-MadhurNeural',
];
const EDGE_FEMALE_POOL = [
  'ur-PK-UzmaNeural',
  'en-IN-NeerjaNeural',
  'en-US-AvaNeural',
  'hi-IN-SwaraNeural',
];
const GOOGLE_FEMALE_SET = new Set([
  'Kore',
  'Zephyr',
  'Aoede',
  'Leda',
  'Callirrhoe',
  'Erinome',
  'Despina',
  'Autonoe',
  'Sulafat',
  'Vindemiatrix',
]);

async function runPy(scriptName, args = [], envExtra = {}) {
  const fullScript = path.join(KAAGAZ_ENGINE, scriptName);
  const { stdout, stderr } = await execFileAsync('python3', [fullScript, ...args], {
    maxBuffer: 20 * 1024 * 1024,
    env: { ...process.env, ...envExtra },
  });
  return { stdout: stdout || '', stderr: stderr || '' };
}

async function synthesizeEdgeClip({ text, outWav, voiceName }) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'k-edge-'));
  try {
    const cleanText = sanitizeSpeechText(text) || 'Dekho aage kya hota hai.';
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 12000, synthesisTimeoutMs: 25000 });
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
      wordBoundaryEnabled: false,
    });
    const { audioFilePath } = await tts.toFile(tmpDir, cleanText);
    const ffBin = ffmpegPath || 'ffmpeg';
    await execFileAsync(ffBin, ['-y', '-i', audioFilePath, '-ac', '1', '-ar', '48000', outWav], {
      maxBuffer: 10 * 1024 * 1024,
    });
    try {
      tts.close();
    } catch {
      // ignore
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.input || !args.out) {
    throw new Error('Usage: node scripts/render-kaagaz-3d.mjs --input <payload.json> --out <output.mp4>');
  }

  const inputPath = path.resolve(args.input);
  const payload = JSON.parse(await fs.readFile(inputPath, 'utf8'));
  const script = payload.videoScript || payload || {};
  const kCfg = script.kaagazConfig || {};
  const voiceMode = String(kCfg.voiceMode || 'MULTI').toUpperCase();
  const singleFlag = voiceMode === 'SINGLE' ? ['--single'] : [];

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kaagaz-render-'));
  try {
    // 1. Build validated script.txt & story.py inside workDir
    await runPy('kaagaz_story_builder.py', ['--input', inputPath, '--work-dir', workDir]);

    // 2. Plan voice assignments
    await runPy('studio_voice.py', ['plan', workDir, ...singleFlag]);
    const plan = JSON.parse(await fs.readFile(path.join(workDir, 'work/voice_plan.json'), 'utf8'));
    const clipsDir = path.join(workDir, 'work/clips');
    await fs.mkdir(clipsDir, { recursive: true });

    let voiced = false;
    if (process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.startsWith('replace-')) {
      try {
        await runPy('studio_voice.py', ['gemini', workDir, ...singleFlag]);
        voiced = true;
      } catch (err) {
        console.warn('Gemini TTS fallback to free EdgeTTS:', err.message);
      }
    }

    if (!voiced) {
      let edgeOk = true;
      const speakerVoiceMap = new Map();
      let mIdx = 0;
      let fIdx = 0;
      for (const item of plan.lines || []) {
        const who = item.who || 'Narrator';
        if (!speakerVoiceMap.has(who)) {
          const isFemale = GOOGLE_FEMALE_SET.has(item.voice);
          const v =
            voiceMode === 'SINGLE'
              ? 'en-IN-PrabhatNeural'
              : isFemale
                ? EDGE_FEMALE_POOL[fIdx++ % EDGE_FEMALE_POOL.length]
                : EDGE_MALE_POOL[mIdx++ % EDGE_MALE_POOL.length];
          speakerVoiceMap.set(who, v);
        }
        try {
          await synthesizeEdgeClip({
            text: item.say || item.caption,
            outWav: path.join(clipsDir, item.clip),
            voiceName: speakerVoiceMap.get(who),
          });
        } catch (err) {
          console.warn('EdgeTTS clip failed, falling back to offline Kokoro:', err.message);
          edgeOk = false;
          break;
        }
      }
      if (edgeOk) {
        await runPy('studio_voice.py', ['stitch', workDir, '--clips-dir', clipsDir]);
        voiced = true;
      }
    }

    if (!voiced) {
      await runPy('make.py', ['tts', workDir]);
    }

    // 3. Collision & visibility check (auto-repair any edge-case shot camera if needed)
    try {
      await runPy('make.py', ['check', workDir]);
    } catch (checkErr) {
      const text = `${checkErr.stdout || ''}\n${checkErr.stderr || ''}\n${checkErr.message || ''}`;
      const badShots = [...new Set([...text.matchAll(/ERROR\s+shot\s+(\d+)/gi)].map((m) => m[1]))];
      if (!badShots.length) throw checkErr;
      console.warn(`Repairing Kaagaz camera framing for shots: ${badShots.join(', ')}`);
      await runPy('kaagaz_story_builder.py', ['--work-dir', workDir, '--repair-shots', ...badShots]);
      await runPy('make.py', ['check', workDir]);
    }

    // 4. Mix audio (BGM + ambience + dialogue + SFX + loudnorm)
    await runPy('make.py', ['sound', workDir]);

    // 5. Render CPU 3D Toon frames at 720p (1280x720 or 720x1280) quickly
    await runPy('make.py', ['render', workDir, '--budget', '480', '--height', '720']);

    // 6. Stitch final MP4
    await runPy('make.py', ['final', workDir, '--height', '720']);

    const entries = await fs.readdir(workDir);
    const mp4Name = entries.find((f) => f.toLowerCase().endsWith('.mp4'));
    if (!mp4Name) {
      throw new Error('Kaagaz engine did not produce an output .mp4 file');
    }

    const srcMp4 = path.join(workDir, mp4Name);
    const outPath = path.resolve(args.out);
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    // Compact CRF 17 studio output -> crisp social-ready 720p MP4 (~5-12 MB) so uploads & IG/FB/YT stay fast
    try {
      const ffBin = ffmpegPath || 'ffmpeg';
      await execFileAsync(
        ffBin,
        [
          '-y',
          '-i',
          srcMp4,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '24',
          '-maxrate',
          '1500k',
          '-bufsize',
          '3000k',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-movflags',
          '+faststart',
          outPath,
        ],
        { maxBuffer: 20 * 1024 * 1024 }
      );
    } catch (compressErr) {
      console.warn('Web MP4 compaction failed, falling back to raw copy:', compressErr.message);
      await fs.copyFile(srcMp4, outPath);
    }
    const stat = await fs.stat(outPath);

    console.log(
      JSON.stringify({
        ok: true,
        outputPath: outPath,
        sizeBytes: stat.size,
        fps: 30,
        estimatedDurationSec: Math.round(
          Number(payload.targetDurationSec || script.estimatedDurationSec || 45)
        ),
        renderEngine: 'KAAGAZ_3D_GH_ACTIONS',
      })
    );
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
