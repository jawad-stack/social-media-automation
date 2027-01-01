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
  'en-US-AndrewNeural',
  'en-GB-RyanNeural',
  'en-US-BrianNeural',
];
const EDGE_FEMALE_POOL = [
  'en-IN-NeerjaNeural',
  'hi-IN-SwaraNeural',
  'en-US-AvaNeural',
];
const URDU_MALE_POOL = [
  'ur-PK-AsadNeural',
  'ur-IN-SalmanNeural',
];
const URDU_FEMALE_POOL = [
  'ur-PK-UzmaNeural',
  'ur-IN-GulNeural',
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

function cleanUnicodeSpeechText(text = '') {
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\u0600-\u06FF\u0900-\u097F\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function convertRomanLinesToPakistaniUrdu(lines = []) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.startsWith('replace-') || !lines.length) return lines;
  const needsConversion = lines.some((l) => !/[\u0600-\u06FF]/.test(String(l.say || l.caption || '')));
  if (!needsConversion) return lines;

  try {
    const sourceList = lines.map((l, idx) => `${idx + 1}. ${l.say || l.caption}`).join('\n');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text:
                  'Convert each numbered Roman Urdu line below into natural Pakistani Urdu script (اردو) for text-to-speech. ' +
                  'CRITICAL: Write every single word—including English loanwords like switch->سوئچ, gas->گیس, matchstick->ماچس, valve->والو, meter->میٹر, pipe->پائپ, kitchen->کچن, expert->ایکسپرٹ—in Urdu Arabic script with ZERO A-Z English letters. ' +
                  'Return strictly a JSON array of strings matching the input line count.\n\n' +
                  sourceList,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) return lines;
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = JSON.parse(rawText || '[]');
    if (Array.isArray(parsed) && parsed.length === lines.length) {
      return lines.map((l, idx) => {
        const converted = String(parsed[idx] || '').replace(/[A-Za-z]/g, '').trim();
        return /[\u0600-\u06FF]/.test(converted) ? { ...l, say: converted } : l;
      });
    }
  } catch (err) {
    console.warn('Urdu script transliteration skipped:', err.message);
  }
  return lines;
}

async function synthesizeViaPythonEdgeTts({ text, voiceName, outMp3 }) {
  await execFileAsync(
    'python3',
    ['-m', 'edge_tts', '--voice', voiceName, '--text', text, '--write-media', outMp3],
    { maxBuffer: 10 * 1024 * 1024, timeout: 30000 }
  );
  const stat = await fs.stat(outMp3);
  if (stat.size < 400) {
    throw new Error(`Python edge-tts truncated MP3 (${stat.size} bytes)`);
  }
}

async function synthesizeEdgeClip({ text, outWav, voiceName, isFemale = false, preferUrdu = false }) {
  const cleanText = cleanUnicodeSpeechText(text) || sanitizeSpeechText(text) || 'Dekho aage kya hota hai.';
  const pool = preferUrdu
    ? isFemale
      ? URDU_FEMALE_POOL
      : URDU_MALE_POOL
    : isFemale
      ? EDGE_FEMALE_POOL
      : EDGE_MALE_POOL;
  const candidates = [voiceName, ...pool.filter((v) => v !== voiceName)];
  const ffBin = ffmpegPath || 'ffmpeg';
  let lastError = null;

  for (let attempt = 0; attempt < candidates.length * 2; attempt += 1) {
    const activeVoice = candidates[attempt % candidates.length];
    const hasUrduScript = /[\u0600-\u06FF]/.test(cleanText);
    const ttsInput =
      activeVoice.startsWith('ur-PK-') && hasUrduScript
        ? cleanText.replace(/[A-Za-z]+/g, ' ').replace(/\s+/g, ' ').trim()
        : cleanText;
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'k-edge-'));
    const pyMp3 = path.join(tmpDir, 'edge_py.mp3');
    let audioFilePath = null;
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 12000, synthesisTimeoutMs: 25000 });
    try {
      // First try Python edge-tts CLI on first pass per voice (supports ur-PK-UzmaNeural & ur-PK-AsadNeural cleanly)
      if (preferUrdu && attempt < candidates.length) {
        try {
          await synthesizeViaPythonEdgeTts({ text: ttsInput, voiceName: activeVoice, outMp3: pyMp3 });
          audioFilePath = pyMp3;
        } catch {
          audioFilePath = null;
        }
      }
      if (!audioFilePath) {
        await tts.setMetadata(activeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, {
          wordBoundaryEnabled: false,
        });
        const res = await tts.toFile(tmpDir, ttsInput);
        audioFilePath = res.audioFilePath;
        const mp3Buf = await fs.readFile(audioFilePath);
        if (mp3Buf.length < 400) {
          throw new Error(`Truncated MP3 (${mp3Buf.length} bytes)`);
        }
      }
      await execFileAsync(
        ffBin,
        ['-y', '-i', audioFilePath, '-af', 'highpass=f=85,lowpass=f=11500', '-ac', '1', '-ar', '48000', '-sample_fmt', 's16', outWav],
        { maxBuffer: 10 * 1024 * 1024 }
      );
      return activeVoice;
    } catch (err) {
      lastError = err;
      if (attempt < candidates.length * 2 - 1) {
        await new Promise((r) => setTimeout(r, 250 * Math.min(4, attempt + 1)));
      }
    } finally {
      try {
        tts.close();
      } catch {
        // ignore
      }
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
  throw lastError || new Error('EdgeTTS failed after retries');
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
    let voiceProvider = 'KOKORO_FALLBACK';
    const kaagazLang = String(kCfg.kaagazLang || payload.language || 'UR');
    const isUrduTarget = /urdu|\bur\b|hindi|bilingual|pk/i.test(kaagazLang);

    if (process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.startsWith('replace-')) {
      try {
        const geminiRes = await runPy('studio_voice.py', ['gemini', workDir, ...singleFlag]);
        if (geminiRes.stdout) console.log(geminiRes.stdout.trim());
        voiced = true;
        voiceProvider = 'GEMINI_STUDIO_TTS';
      } catch (err) {
        console.warn(
          'Gemini TTS fallback:',
          (err.stderr || err.stdout || err.message || '').trim().slice(0, 400)
        );
      }
    }

    if (!voiced) {
      const preparedLines = isUrduTarget
        ? await convertRomanLinesToPakistaniUrdu(plan.lines || [])
        : plan.lines || [];
      let edgeOk = true;
      const speakerVoiceMap = new Map();
      let mIdx = 0;
      let fIdx = 0;
      for (const item of preparedLines) {
        const who = item.who || 'Narrator';
        const isFemale = GOOGLE_FEMALE_SET.has(item.voice);
        if (!speakerVoiceMap.has(who)) {
          const mPool = isUrduTarget ? URDU_MALE_POOL : EDGE_MALE_POOL;
          const fPool = isUrduTarget ? URDU_FEMALE_POOL : EDGE_FEMALE_POOL;
          const v =
            voiceMode === 'SINGLE'
              ? mPool[0]
              : isFemale
                ? fPool[fIdx++ % fPool.length]
                : mPool[mIdx++ % mPool.length];
          speakerVoiceMap.set(who, v);
        }
        try {
          const usedVoice = await synthesizeEdgeClip({
            text: item.say || item.caption,
            outWav: path.join(clipsDir, item.clip),
            voiceName: speakerVoiceMap.get(who),
            isFemale,
            preferUrdu: isUrduTarget,
          });
          speakerVoiceMap.set(who, usedVoice);
        } catch (err) {
          console.warn('EdgeTTS clip exhausted retries, falling back to offline Kokoro:', err.message);
          edgeOk = false;
          break;
        }
      }
      if (edgeOk) {
        await runPy('studio_voice.py', ['stitch', workDir, ...singleFlag, '--clips-dir', clipsDir]);
        voiced = true;
        voiceProvider = isUrduTarget ? 'URDU_PK_NEURAL_MULTI' : 'EDGE_NEURAL_MULTI';
        console.log('VOICES_USED:', JSON.stringify(Object.fromEntries(speakerVoiceMap)));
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
          '128k',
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
        voiceProvider,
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
