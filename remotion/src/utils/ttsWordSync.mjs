import fs from 'node:fs/promises';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const DEFAULT_VOICE = 'en-US-AndrewMultilingualNeural';
const TTS_TIMEOUT_MS = 9000;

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

/**
 * Synthesize MP3 narration clips + exact WordBoundary millisecond timings using a single
 * reused MsEdgeTTS connection (zero paid APIs, graceful fallback on timeout).
 */
export async function synthesizeNarrationWithWordTimings(
  segments = [],
  destDir,
  { voice = DEFAULT_VOICE, enableTts = true } = {}
) {
  const results = [];
  if (!enableTts) {
    return segments.map((seg) => ({
      audioFile: null,
      durationSec: seg.fallbackDurationSec || 3.4,
      wordTimings: buildFallbackWordTimings(seg.voiceover, (seg.fallbackDurationSec || 3.4) * 1000),
    }));
  }

  const tts = new MsEdgeTTS();
  let connected = false;
  try {
    await Promise.race([
      tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
        wordBoundaryEnabled: true,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('tts_handshake_timeout')), TTS_TIMEOUT_MS)
      ),
    ]);
    connected = true;
  } catch {
    connected = false;
  }

  try {
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      const text = sanitizeSpeechText(seg.voiceover || '');
      const fallbackSec = seg.fallbackDurationSec || 3.4;

      if (!connected || !text) {
        results.push({
          audioFile: null,
          durationSec: fallbackSec,
          wordTimings: buildFallbackWordTimings(text, fallbackSec * 1000),
        });
        continue;
      }

      try {
        const { audioStream, metadataStream } = tts.toStream(text);
        const audioChunks = [];
        const wordTimings = [];

        if (metadataStream) {
          metadataStream.on('data', (chunk) => {
            try {
              const parsed = JSON.parse(chunk.toString('utf8'));
              const entries = Array.isArray(parsed?.Metadata) ? parsed.Metadata : [parsed];
              for (const item of entries) {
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
            } catch {
              // Ignore partial metadata frames
            }
          });
        }

        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('tts_segment_timeout')), TTS_TIMEOUT_MS);
          audioStream.on('data', (chunk) => audioChunks.push(chunk));
          audioStream.on('end', () => {
            clearTimeout(timer);
            resolve();
          });
          audioStream.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
        });

        const mp3Buffer = Buffer.concat(audioChunks);
        if (mp3Buffer.length < 250) {
          throw new Error('Empty MP3 stream');
        }

        const audioPath = path.join(destDir, `voice_${i}.mp3`);
        await fs.writeFile(audioPath, mp3Buffer);

        const byteDurationSec = mp3Buffer.length / 6000;
        const lastWordEndSec =
          wordTimings.length > 0 ? wordTimings[wordTimings.length - 1].endMs / 1000 + 0.42 : 0;
        const durationSec = Math.max(2.6, Math.min(11.0, Math.max(byteDurationSec + 0.25, lastWordEndSec)));

        results.push({
          audioFile: audioPath,
          durationSec,
          wordTimings:
            wordTimings.length > 0
              ? wordTimings
              : buildFallbackWordTimings(text, durationSec * 1000),
        });
      } catch {
        results.push({
          audioFile: null,
          durationSec: fallbackSec,
          wordTimings: buildFallbackWordTimings(text, fallbackSec * 1000),
        });
      }
    }
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore socket cleanup errors
    }
  }

  return results;
}
