import fs from 'node:fs/promises';

const SAMPLE_RATE = 44100;

function writePcm16MonoWav(samples) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buffer;
}

/**
 * Generate an upbeat, non-intrusive 122 BPM electronic synthwave / tech groove WAV bed.
 */
export async function generateElectronicBeatWav(destPath, durationSec = 30) {
  const totalSamples = Math.ceil(SAMPLE_RATE * durationSec);
  const samples = new Float32Array(totalSamples);
  const bpm = 122;
  const beatSec = 60 / bpm;

  // Em7 -> Cmaj7 -> G6 -> Dadd9 progression (each chord 2 beats)
  const chords = [
    [164.81, 196.0, 246.94, 293.66],
    [130.81, 164.81, 196.0, 246.94],
    [196.0, 246.94, 293.66, 329.63],
    [146.83, 185.0, 220.0, 329.63],
  ];
  const bassNotes = [82.41, 65.41, 98.0, 73.42];

  let noiseSeed = 1234567;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / SAMPLE_RATE;
    const beatFloat = t / beatSec;
    const beatPhase = beatFloat - Math.floor(beatFloat);
    const barChordIdx = Math.floor(beatFloat / 4) % chords.length;

    // 1. Clean 808-style kick transient on every beat
    const kickEnv = Math.exp(-beatPhase * 11);
    const kickFreq = 46 + 68 * Math.exp(-beatPhase * 22);
    const kick = Math.sin(2 * Math.PI * kickFreq * (beatPhase * beatSec)) * kickEnv * 0.34;

    // 2. Driving 8th-note sub-bass pulse
    const eighthPhase = (beatFloat * 2) % 1;
    const bassEnv = 0.35 + 0.65 * Math.exp(-eighthPhase * 5);
    const bassFreq = bassNotes[barChordIdx];
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.22;

    // 3. Soft synth pad chord with warm harmonic shimmer
    const chord = chords[barChordIdx];
    let pad = 0;
    for (let k = 0; k < chord.length; k += 1) {
      pad += Math.sin(2 * Math.PI * chord[k] * t) * 0.045;
    }
    const sidechain = 0.55 + 0.45 * Math.min(1, beatPhase * 3.5);
    pad *= sidechain;

    // 4. Crisp off-beat hi-hat tick
    const hatPhase = (beatFloat + 0.5) % 1;
    const hat = hatPhase < 0.08 ? nextNoise() * Math.exp(-hatPhase * 45) * 0.09 : 0;

    // Gentle fade-in & fade-out edges
    const edgeFade =
      Math.min(1, t / 0.35) * Math.min(1, Math.max(0, (durationSec - t) / 0.6));

    samples[i] = (kick + bass + pad + hat) * edgeFade;
  }

  await fs.writeFile(destPath, writePcm16MonoWav(samples));
  return destPath;
}

/**
 * Generate a 0.28s soft whoosh transition SFX WAV.
 */
export async function generateWhooshWav(destPath) {
  const dur = 0.28;
  const total = Math.ceil(SAMPLE_RATE * dur);
  const samples = new Float32Array(total);
  let seed = 9876543;
  let lp = 0;

  for (let i = 0; i < total; i += 1) {
    const t = i / SAMPLE_RATE;
    const norm = t / dur;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const raw = (seed / 0xffffffff) * 2 - 1;
    const cutoff = 0.06 + Math.sin(norm * Math.PI) * 0.28;
    lp += (raw - lp) * cutoff;
    const env = Math.sin(norm * Math.PI) ** 1.4;
    const subDrop = Math.sin(2 * Math.PI * (140 - norm * 80) * t) * Math.exp(-norm * 6) * 0.22;
    samples[i] = (lp * 0.55 + subDrop) * env * 0.7;
  }

  await fs.writeFile(destPath, writePcm16MonoWav(samples));
  return destPath;
}

/**
 * Generate a 0.14s UI pop chime SFX WAV for card/node entrances.
 */
export async function generatePopWav(destPath) {
  const dur = 0.14;
  const total = Math.ceil(SAMPLE_RATE * dur);
  const samples = new Float32Array(total);

  for (let i = 0; i < total; i += 1) {
    const t = i / SAMPLE_RATE;
    const norm = t / dur;
    const freq = 560 + norm * 420;
    const env = Math.exp(-norm * 8.5) * Math.min(1, t / 0.008);
    samples[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.5;
  }

  await fs.writeFile(destPath, writePcm16MonoWav(samples));
  return destPath;
}
