import fs from 'node:fs/promises';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const ENGLISH_VOICE_CANDIDATES = [
  'en-US-BrianNeural',
  'en-US-AndrewNeural',
  'en-GB-RyanNeural',
  'en-US-GuyNeural',
];
const ROMAN_URDU_VOICE_CANDIDATES = [
  'en-IN-NeerjaExpressiveNeural',
  'en-US-BrianMultilingualNeural',
  'en-US-AvaMultilingualNeural',
  'en-GB-RyanNeural',
  'en-US-AndrewNeural',
];

export function resolveVoicesForLanguage(language = 'EN') {
  const norm = String(language || 'EN').toUpperCase();
  return norm === 'UR' || norm === 'ROMAN_URDU' || norm === 'BILINGUAL'
    ? ROMAN_URDU_VOICE_CANDIDATES
    : ENGLISH_VOICE_CANDIDATES;
}
const TTS_CONN_TIMEOUT_MS = 12000;
const TTS_SYNTH_TIMEOUT_MS = 25000;
const MAX_TTS_ATTEMPTS = 4;

export function sanitizeSpeechText(text = '') {
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildFallbackWordTimings(text = '', totalDurationMs = 3600) {
  const words = sanitizeSpeechText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const usableMs = Math.max(800, totalDurationMs - 300);
  const stepMs = usableMs / words.length;
  return words.map((word, idx) => ({
    word,
    startMs: Math.round(120 + idx * stepMs),
    endMs: Math.round(120 + (idx + 1) * stepMs),
  }));
}

async function synthesizeOneSegmentWithRetry(text, segIndex, destDir, voice, language = 'EN') {
  let lastError = null;
  const langVoices = resolveVoicesForLanguage(language);
  const fallbackPool = voice ? [voice, ...langVoices.filter((v) => v !== voice)] : langVoices;

  for (let attempt = 1; attempt <= MAX_TTS_ATTEMPTS; attempt += 1) {
    const activeVoice = fallbackPool[(attempt - 1) % fallbackPool.length];
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: TTS_CONN_TIMEOUT_MS,
      synthesisTimeoutMs: TTS_SYNTH_TIMEOUT_MS,
    });
    const segTempDir = path.join(destDir, `seg_tts_${segIndex}_try_${attempt}`);
    await fs.mkdir(segTempDir, { recursive: true });

    try {
      await tts.setMetadata(activeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
        wordBoundaryEnabled: true,
      });

      const { audioFilePath, metadataFilePath } = await tts.toFile(segTempDir, text);
      const mp3Buffer = await fs.readFile(audioFilePath);
      if (mp3Buffer.length < 500) {
        throw new Error(`Truncated MP3 (${mp3Buffer.length} bytes)`);
      }

      const finalMp3Path = path.join(destDir, `voice_${segIndex}.mp3`);
      await fs.writeFile(finalMp3Path, mp3Buffer);

      const wordTimings = [];
      if (metadataFilePath) {
        const metaRaw = await fs.readFile(metadataFilePath, 'utf8').catch(() => '{}');
        const metaJson = JSON.parse(metaRaw || '{}');
        for (const item of metaJson.Metadata || []) {
          if (item?.Type === 'WordBoundary' && item?.Data?.text?.Text) {
            const startMs = Math.round((item.Data.Offset || 0) / 10000);
            const durMs = Math.round((item.Data.Duration || 2500000) / 10000);
            wordTimings.push({
              word: item.Data.text.Text,
              startMs,
              endMs: startMs + Math.max(90, durMs),
            });
          }
        }
      }

      const byteDurationSec = mp3Buffer.length / 6000;
      const lastWordEndSec =
        wordTimings.length > 0 ? wordTimings[wordTimings.length - 1].endMs / 1000 + 0.45 : 0;
      const durationSec = Math.max(
        2.6,
        Math.min(12.0, Math.max(byteDurationSec + 0.25, lastWordEndSec))
      );

      return {
        audioFile: finalMp3Path,
        durationSec,
        wordTimings:
          wordTimings.length > 0
            ? wordTimings
            : buildFallbackWordTimings(text, durationSec * 1000),
      };
    } catch (err) {
      lastError = err;
      if (attempt < MAX_TTS_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
      }
    } finally {
      try {
        tts.close();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  console.warn(`TTS exhausted ${MAX_TTS_ATTEMPTS} retries on scene ${segIndex}:`, lastError?.message);
  return null;
}

/**
 * Synthesize MP3 narration clips + exact WordBoundary millisecond timings using isolated
 * per-segment MsEdgeTTS sockets with automatic retries so every scene gets audio reliably.
 */
export async function synthesizeNarrationWithWordTimings(
  segments = [],
  destDir,
  { voice, language = 'EN', enableTts = true } = {}
) {
  const activeVoice = voice || resolveVoicesForLanguage(language)[0];
  if (!enableTts) {
    return segments.map((seg) => ({
      audioFile: null,
      durationSec: seg.fallbackDurationSec || 3.4,
      wordTimings: buildFallbackWordTimings(seg.voiceover, (seg.fallbackDurationSec || 3.4) * 1000),
    }));
  }

  // Run with bounded concurrency=2 to avoid Microsoft Edge burst throttling on 45-60s scripts
  const results = new Array(segments.length);
  let nextIdx = 0;
  const workerCount = Math.min(2, segments.length);

  async function worker() {
    while (nextIdx < segments.length) {
      const idx = nextIdx;
      nextIdx += 1;
      const seg = segments[idx];
      const text = sanitizeSpeechText(seg.voiceover || '');
      const fallbackSec = seg.fallbackDurationSec || 3.4;

      if (!text) {
        results[idx] = { audioFile: null, durationSec: fallbackSec, wordTimings: [] };
        continue;
      }

      const synthesized = await synthesizeOneSegmentWithRetry(
        text,
        idx,
        destDir,
        activeVoice,
        language
      );
      results[idx] = synthesized || {
        audioFile: null,
        durationSec: fallbackSec,
        wordTimings: buildFallbackWordTimings(text, fallbackSec * 1000),
      };
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
