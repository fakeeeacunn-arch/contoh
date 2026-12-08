import { GoogleGenAI } from '@google/genai';
import { createCanvas, Path2D as CanvasPath2D } from '@napi-rs/canvas';
import { spawn } from 'child_process';
import crypto from 'crypto';
import 'dotenv/config';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { ERAS, Point } from '../src/data/kendalData';
import { easeCinematicRiver } from '../src/utils/bezierMorph';
import {
  NARRATOR_PROSODY_VERSION,
  NARRATOR_VOICE_NAME,
  NARRATOR_VOICE_STYLE,
  buildNaturalSpokenNarration,
} from '../src/utils/narrationProsody';
import { SentenceTiming, computeFallbackSentenceTimings, splitIntoSentences } from '../src/utils/sound';

// Polyfill browser Path2D before importing mp4Renderer so module-level Path2D geometry initializes cleanly
(globalThis as unknown as { Path2D: typeof CanvasPath2D }).Path2D = CanvasPath2D;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DISK_CACHE_DIR = path.join(ROOT_DIR, '.tts-cache');

const DEFAULT_VOICE = NARRATOR_VOICE_NAME;
const DEFAULT_STYLE = NARRATOR_VOICE_STYLE;
const AUDIO_SAMPLE_RATE = 48000;
const MORPH_DURATION_MS = 1550;

interface ParsedWav {
  sampleRate: number;
  channels: number;
  samples: Float32Array; // mono or interleaved normalized [-1, 1]
  durationSec: number;
}

interface EraPlan {
  eraIndex: number;
  fromIndex: number;
  startMs: number;
  endMs: number;
  focusDelayMs: number;
  narrationDelayMs: number;
  narrationDurationMs: number;
  morphDurationMs: number;
  hasBoundaryMorph: boolean;
  milestoneMs: number;
  chimeType: 'start' | 'split' | 'transfer' | 'finale';
  wav: ParsedWav | null;
  sentenceTimings: SentenceTiming[];
  ampEnvelope: Float32Array;
}

function parseArgs(argv: string[]) {
  let resolution: '720p' | '1080p' = '720p';
  let fps = 30;
  let outPath = path.join(ROOT_DIR, 'petualangan-peta-kendal.mp4');
  let eraFilter: number | null = null;
  let skipTtsApi = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--res' && argv[i + 1]) {
      resolution = argv[++i] === '1080p' ? '1080p' : '720p';
    } else if (arg === '--fps' && argv[i + 1]) {
      fps = Math.min(60, Math.max(15, Math.round(Number(argv[++i]) || 30)));
    } else if (arg === '--out' && argv[i + 1]) {
      outPath = path.resolve(process.cwd(), argv[++i]);
    } else if (arg === '--era' && argv[i + 1]) {
      const val = argv[++i];
      if (val !== 'all') {
        const idx = Number(val);
        if (Number.isInteger(idx) && idx >= 0 && idx < ERAS.length) {
          eraFilter = idx;
        }
      }
    } else if (arg === '--no-tts') {
      skipTtsApi = true;
    }
  }

  return { resolution, fps, outPath, eraFilter, skipTtsApi };
}

function getCacheHash(text: string): string {
  const key = `${NARRATOR_PROSODY_VERSION}::${DEFAULT_VOICE}::${DEFAULT_STYLE}::${text}`;
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 24);
}

function parseWavBuffer(buf: Buffer): ParsedWav | null {
  if (buf.length < 44) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (buf.subarray(8, 12).toString('ascii') !== 'WAVE') return null;

  let offset = 12;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      channels = buf.readUInt16LE(offset + 10);
      sampleRate = buf.readUInt32LE(offset + 12);
      bitsPerSample = buf.readUInt16LE(offset + 22);
    } else if (chunkId === 'data') {
      dataStart = offset + 8;
      dataSize = Math.min(chunkSize, buf.length - dataStart);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataStart < 0 || bitsPerSample !== 16) return null;

  const totalSamples = Math.floor(dataSize / 2);
  const frameCount = Math.floor(totalSamples / Math.max(1, channels));
  const mono = new Float32Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const sample = buf.readInt16LE(dataStart + (i * channels + c) * 2) / 32768;
      sum += sample;
    }
    mono[i] = sum / channels;
  }

  return {
    sampleRate,
    channels: 1,
    samples: mono,
    durationSec: frameCount / sampleRate,
  };
}

function wrapPcmWithWavHeader(pcm: Buffer, sampleRate = 24000): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 4, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 4, 'ascii');
  header.write('fmt ', 12, 4, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 4, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function loadOrFetchEraWav(text: string, skipTtsApi: boolean): Promise<ParsedWav | null> {
  const hash = getCacheHash(text);
  const wavPath = path.join(DISK_CACHE_DIR, `${hash}.wav`);

  try {
    const cached = await fs.readFile(wavPath);
    const parsed = parseWavBuffer(cached);
    if (parsed) return parsed;
  } catch {
    // Cache miss
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (skipTtsApi || !apiKey) {
    return null;
  }

  const { flagshipText, fallbackText } = buildNaturalSpokenNarration(text);
  const attempts: Array<{ model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts'; spoken: string }> = [
    { model: 'gemini-3.8-flash-tts', spoken: flagshipText || text },
    { model: 'gemini-3.8-flash-lite-tts', spoken: fallbackText || text },
  ];

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1alpha' });
  for (const { model, spoken } of attempts) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: spoken, speechMetadata: { style: DEFAULT_STYLE } }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: DEFAULT_VOICE } },
          },
        },
      });
      const part = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!part?.data) continue;

      const rawBuf = Buffer.from(part.data, 'base64');
      const isRiff =
        rawBuf.length >= 12 &&
        rawBuf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        rawBuf.subarray(8, 12).toString('ascii') === 'WAVE';
      const rateMatch = part.mimeType?.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      const wavBuf = isRiff ? rawBuf : wrapPcmWithWavHeader(rawBuf, sampleRate);

      await fs.mkdir(DISK_CACHE_DIR, { recursive: true });
      await fs.writeFile(wavPath, wavBuf);
      return parseWavBuffer(wavBuf);
    } catch {
      // Try next fallback model
    }
  }
  return null;
}

function analyzePcmSentenceTimings(text: string, wav: ParsedWav): SentenceTiming[] {
  const fallback = computeFallbackSentenceTimings(text);
  if (fallback.length <= 1 || wav.durationSec <= 0.4) return fallback;

  const frameSize = Math.max(1, Math.floor(wav.sampleRate * 0.02));
  const frameCount = Math.floor(wav.samples.length / frameSize);
  if (frameCount < 20) return fallback;

  const rmsFrames = new Float32Array(frameCount);
  let peakRms = 0;
  for (let f = 0; f < frameCount; f++) {
    let sumSq = 0;
    const offset = f * frameSize;
    for (let i = 0; i < frameSize; i++) {
      const s = wav.samples[offset + i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / frameSize);
    rmsFrames[f] = rms;
    if (rms > peakRms) peakRms = rms;
  }
  if (peakRms <= 0.002) return fallback;

  const speechThreshold = Math.max(0.008, peakRms * 0.065);
  let firstSpeechFrame = 0;
  let lastSpeechFrame = frameCount - 1;
  for (let f = 0; f < frameCount; f++) {
    if (rmsFrames[f] >= speechThreshold) {
      firstSpeechFrame = f;
      break;
    }
  }
  for (let f = frameCount - 1; f >= firstSpeechFrame; f--) {
    if (rmsFrames[f] >= speechThreshold) {
      lastSpeechFrame = f;
      break;
    }
  }

  const speechStartRatio = Math.max(0, (firstSpeechFrame - 1) / frameCount);
  const speechEndRatio = Math.min(1, (lastSpeechFrame + 2) / frameCount);
  const activeSpan = Math.max(0.2, speechEndRatio - speechStartRatio);

  const pauseThreshold = Math.max(0.01, peakRms * 0.095);
  const breathCenters: { ratio: number; score: number }[] = [];
  let runStart = -1;
  for (let f = firstSpeechFrame; f <= lastSpeechFrame; f++) {
    if (rmsFrames[f] < pauseThreshold) {
      if (runStart === -1) runStart = f;
    } else if (runStart !== -1) {
      const runLen = f - runStart;
      if (runLen >= 5) {
        const centerFrame = (runStart + f - 1) / 2;
        const avgEnergy =
          rmsFrames.slice(runStart, f).reduce((a, b) => a + b, 0) / Math.max(1, runLen);
        breathCenters.push({
          ratio: centerFrame / frameCount,
          score: runLen / Math.max(0.001, avgEnergy + 0.005),
        });
      }
      runStart = -1;
    }
  }

  const sentences = splitIntoSentences(text);
  const weights = sentences.map((s) => {
    const chars = s.replace(/\s+/g, '').length;
    const pauses = (s.match(/[,;—:]/g) ?? []).length * 4;
    return Math.max(8, chars + pauses + 6);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const boundaries: number[] = [0];
  let cumulativeWeight = 0;
  for (let i = 0; i < sentences.length - 1; i++) {
    cumulativeWeight += weights[i];
    const targetRatio = speechStartRatio + (cumulativeWeight / totalWeight) * activeSpan;
    const prevBoundary = boundaries[boundaries.length - 1];
    const minAllowed = Math.max(prevBoundary + 0.08, targetRatio - 0.14);
    const maxAllowed = Math.min(speechEndRatio - 0.08, targetRatio + 0.14);

    let bestPauseRatio = targetRatio;
    let bestScore = -1;
    for (const pause of breathCenters) {
      if (pause.ratio >= minAllowed && pause.ratio <= maxAllowed) {
        const proximityBoost = 1 - Math.abs(pause.ratio - targetRatio) / 0.18;
        const combined = pause.score * (0.45 + 0.55 * proximityBoost);
        if (combined > bestScore) {
          bestScore = combined;
          bestPauseRatio = pause.ratio;
        }
      }
    }
    boundaries.push(Math.max(prevBoundary + 0.06, Math.min(0.94, bestPauseRatio)));
  }
  boundaries.push(1);

  return sentences.map((sentence, idx) => ({
    text: sentence,
    words: sentence.split(/\s+/).filter(Boolean),
    startRatio: boundaries[idx],
    endRatio: boundaries[idx + 1],
  }));
}

function computeAmplitudeEnvelope(wav: ParsedWav, fps: number): Float32Array {
  const totalFrames = Math.max(1, Math.ceil(wav.durationSec * fps));
  const env = new Float32Array(totalFrames);
  const windowSamples = Math.max(1, Math.floor(wav.sampleRate / fps));
  let smoothed = 0;

  for (let f = 0; f < totalFrames; f++) {
    const start = f * windowSamples;
    const end = Math.min(wav.samples.length, start + windowSamples);
    let sumSq = 0;
    const count = Math.max(1, end - start);
    for (let i = start; i < end; i++) {
      const s = wav.samples[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / count);
    const gated = Math.max(0, rms - 0.012);
    const instantAmp = Math.min(1, Math.pow(gated * 7.2, 0.78));
    smoothed =
      instantAmp > smoothed
        ? smoothed * 0.32 + instantAmp * 0.68
        : smoothed * 0.7 + instantAmp * 0.3;
    env[f] = smoothed;
  }
  return env;
}

function mixChimeIntoPcm(
  pcmStereo: Float32Array,
  sampleRate: number,
  type: 'start' | 'split' | 'transfer' | 'finale',
  whenSec: number,
): void {
  const notesMap: Record<typeof type, number[]> = {
    start: [523.25, 659.25, 783.99],
    split: [587.33, 739.99, 880],
    transfer: [440, 392, 349.23],
    finale: [523.25, 659.25, 783.99, 1046.5],
  };

  const totalFrames = Math.floor(pcmStereo.length / 2);
  notesMap[type].forEach((freq, idx) => {
    const startSec = whenSec + idx * 0.085;
    const duration = 0.36;
    const startSample = Math.max(0, Math.floor(startSec * sampleRate));
    const endSample = Math.min(totalFrames, Math.floor((startSec + duration) * sampleRate));

    for (let s = startSample; s < endSample; s++) {
      const t = (s - startSample) / sampleRate;
      const env =
        t < 0.025
          ? 0.001 + (0.064 * t) / 0.025
          : 0.065 * Math.pow(0.001 / 0.065, (t - 0.025) / (duration - 0.025));
      const phase = 2 * Math.PI * freq * t;
      const osc =
        type === 'transfer'
          ? (2 / Math.PI) * Math.asin(Math.sin(phase))
          : Math.sin(phase);
      const val = osc * env;
      pcmStereo[s * 2] += val;
      pcmStereo[s * 2 + 1] += val;
    }
  });
}

function mixWavIntoPcm(pcmStereo: Float32Array, targetRate: number, wav: ParsedWav, whenSec: number) {
  const startFrame = Math.max(0, Math.floor(whenSec * targetRate));
  const totalTargetFrames = Math.floor(pcmStereo.length / 2);
  const outCount = Math.floor(wav.durationSec * targetRate);
  const ratio = wav.sampleRate / targetRate;

  for (let i = 0; i < outCount; i++) {
    const outIdx = startFrame + i;
    if (outIdx >= totalTargetFrames) break;
    const srcPos = i * ratio;
    const i0 = Math.floor(srcPos);
    const i1 = Math.min(wav.samples.length - 1, i0 + 1);
    const frac = srcPos - i0;
    const sample = wav.samples[i0] * (1 - frac) + wav.samples[i1] * frac;
    pcmStereo[outIdx * 2] += sample;
    pcmStereo[outIdx * 2 + 1] += sample;
  }
}

function writeStereoWavFile(pcmStereo: Float32Array, sampleRate: number): Buffer {
  const frameCount = Math.floor(pcmStereo.length / 2);
  const dataBytes = frameCount * 4;
  const out = Buffer.alloc(44 + dataBytes);

  out.write('RIFF', 0, 4, 'ascii');
  out.writeUInt32LE(36 + dataBytes, 4);
  out.write('WAVE', 8, 4, 'ascii');
  out.write('fmt ', 12, 4, 'ascii');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 4, 'ascii');
  out.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < pcmStereo.length; i++) {
    const clamped = Math.max(-1, Math.min(1, pcmStereo[i]));
    out.writeInt16LE(clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff), offset);
    offset += 2;
  }
  return out;
}

async function main() {
  const { resolution, fps, outPath, eraFilter, skipTtsApi } = parseArgs(process.argv.slice(2));
  const width = resolution === '1080p' ? 1920 : 1280;
  const height = resolution === '1080p' ? 1080 : 720;

  const {
    precomputeEraMorph,
    computeMapTransform,
    createStaticLayerCache,
    cubicBezierEase,
    renderMp4Frame,
  } = await import('../src/utils/mp4Renderer');

  const indices = eraFilter !== null ? [eraFilter] : ERAS.map((_, i) => i);
  console.log(`Menyiapkan render MP4 (${width}x${height} @ ${fps} FPS) untuk ${indices.length} era...`);

  const eraPlans: EraPlan[] = [];
  let cursorMs = 0;

  for (const idx of indices) {
    const era = ERAS[idx];
    const fromIndex = idx === 0 ? 0 : idx - 1;
    const hasBoundaryMorph = fromIndex !== idx;
    const focusDelayMs = 680;
    const narrationDelayMs = hasBoundaryMorph ? 880 : 650;

    const wav = await loadOrFetchEraWav(era.narration, skipTtsApi);
    const sentenceTimings = wav
      ? analyzePcmSentenceTimings(era.narration, wav)
      : computeFallbackSentenceTimings(era.narration);
    const narrationDurationMs = wav
      ? Math.ceil(wav.durationSec * 1000)
      : Math.max(6000, era.narration.trim().length * 64);
    const ampEnvelope = wav ? computeAmplitudeEnvelope(wav, fps) : new Float32Array(0);

    const morphEndMs = hasBoundaryMorph ? focusDelayMs + MORPH_DURATION_MS : focusDelayMs;
    const milestoneMs = hasBoundaryMorph
      ? focusDelayMs + Math.round(MORPH_DURATION_MS * 0.63)
      : focusDelayMs;
    const tailHoldMs = idx === ERAS.length - 1 ? 1500 : 950;
    const eraTotalMs = Math.max(narrationDelayMs + narrationDurationMs, morphEndMs) + tailHoldMs;

    const chimeType: EraPlan['chimeType'] =
      era.id === '1976'
        ? 'transfer'
        : era.id === 'now'
          ? 'finale'
          : idx > 0
            ? 'split'
            : 'start';

    console.log(
      `  [${era.shortTab}] durasi ${(eraTotalMs / 1000).toFixed(1)}s (${wav ? 'Audio AI' : 'Subtitle Timed'})`,
    );

    eraPlans.push({
      eraIndex: idx,
      fromIndex,
      startMs: cursorMs,
      endMs: cursorMs + eraTotalMs,
      focusDelayMs,
      narrationDelayMs,
      narrationDurationMs,
      morphDurationMs: MORPH_DURATION_MS,
      hasBoundaryMorph,
      milestoneMs,
      chimeType,
      wav,
      sentenceTimings,
      ampEnvelope,
    });
    cursorMs += eraTotalMs;
  }

  const totalDurationSec = cursorMs / 1000;
  const totalFrames = Math.max(1, Math.ceil(totalDurationSec * fps));
  const pcmStereo = new Float32Array(Math.ceil(totalDurationSec * AUDIO_SAMPLE_RATE) * 2);

  for (const plan of eraPlans) {
    mixChimeIntoPcm(pcmStereo, AUDIO_SAMPLE_RATE, plan.chimeType, (plan.startMs + plan.focusDelayMs) / 1000);
    if (plan.wav) {
      mixWavIntoPcm(pcmStereo, AUDIO_SAMPLE_RATE, plan.wav, (plan.startMs + plan.narrationDelayMs) / 1000);
    }
  }

  const tmpWavPath = path.join(os.tmpdir(), `kendal-audio-${Date.now()}.wav`);
  await fs.writeFile(tmpWavPath, writeStereoWavFile(pcmStereo, AUDIO_SAMPLE_RATE));

  const precomputedEras = ERAS.map((_, i) => precomputeEraMorph(i, i === 0 ? 0 : i - 1));
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  const staticCache = createStaticLayerCache(
    width,
    height,
    (w, h) => createCanvas(w, h) as unknown as (CanvasImageSource & { getContext: (id: '2d') => CanvasRenderingContext2D | null }),
  );

  const firstEra = ERAS[eraPlans[0].eraIndex];
  const initialTarget: Point = firstEra.sentenceTargets[0]?.point ?? [firstEra.focus.cx, firstEra.focus.cy];
  const initialCam = computeMapTransform(width, height, firstEra.focus);
  const uiScale = width / 1280;
  const simState = {
    targetPt: [...initialTarget] as Point,
    mascotPos: {
      x: initialTarget[0] * initialCam.scale + initialCam.tx - 96 * uiScale,
      y: initialTarget[1] * initialCam.scale + initialCam.ty + 72 * uiScale,
      angle: 0,
      lookX: 0,
      lookY: 0,
    },
  };

  const ffmpegArgs = [
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${width}x${height}`,
    '-r',
    String(fps),
    '-i',
    '-',
    '-i',
    tmpWavPath,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-b:v',
    '12000k',
    '-maxrate',
    '15000k',
    '-bufsize',
    '24000k',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-shortest',
    '-movflags',
    '+faststart',
    outPath,
  ];

  const ff = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  ff.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString();
    if (stderr.length > 4000) stderr = stderr.slice(-4000);
  });

  const ffDone = new Promise<void>((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg keluar dengan kode ${code}:\n${stderr.slice(-500)}`));
    });
  });

  const dtSec = 1 / fps;

  try {
    for (let f = 0; f < totalFrames; f++) {
      const timeMs = (f / fps) * 1000;
      const globalTimeSec = f / fps;
      let plan = eraPlans[eraPlans.length - 1];
      for (const p of eraPlans) {
        if (timeMs < p.endMs) {
          plan = p;
          break;
        }
      }
      const eraLocalMs = Math.max(0, timeMs - plan.startMs);
      const era = ERAS[plan.eraIndex];
      const prevEra = ERAS[plan.fromIndex];

      const camT = Math.min(1, Math.max(0, eraLocalMs / 900));
      const camEase = cubicBezierEase(camT, 0.22, 1, 0.36, 1);
      const cameraFocus = {
        cx: prevEra.focus.cx + (era.focus.cx - prevEra.focus.cx) * camEase,
        cy: prevEra.focus.cy + (era.focus.cy - prevEra.focus.cy) * camEase,
        zoom: prevEra.focus.zoom + (era.focus.zoom - prevEra.focus.zoom) * camEase,
      };

      let morphEased = plan.hasBoundaryMorph ? 0 : 1;
      let isMorphingNow = false;
      if (plan.hasBoundaryMorph && eraLocalMs >= plan.focusDelayMs) {
        const morphRaw = Math.min(1, (eraLocalMs - plan.focusDelayMs) / plan.morphDurationMs);
        morphEased = easeCinematicRiver(morphRaw);
        isMorphingNow = morphRaw < 1;
      }

      const showCallouts = eraLocalMs >= plan.milestoneMs;
      const calloutElapsedMs = showCallouts ? eraLocalMs - plan.milestoneMs : 0;

      let narrationProgress = 0;
      let narrationAmplitude = 0;
      let isTalking = false;
      if (eraLocalMs >= plan.narrationDelayMs) {
        const narrElapsedMs = eraLocalMs - plan.narrationDelayMs;
        if (narrElapsedMs < plan.narrationDurationMs) {
          narrationProgress = Math.min(1, narrElapsedMs / plan.narrationDurationMs);
          isTalking = true;
          if (plan.wav) {
            const envIdx = Math.min(
              plan.ampEnvelope.length - 1,
              Math.max(0, Math.floor((narrElapsedMs / 1000) * fps)),
            );
            narrationAmplitude = plan.ampEnvelope[envIdx] ?? 0;
          } else {
            narrationAmplitude = Math.min(
              0.85,
              0.28 +
                0.34 * Math.abs(Math.sin(narrElapsedMs * 0.013)) +
                0.14 * Math.sin(narrElapsedMs * 0.031),
            );
          }
        } else {
          narrationProgress = 1;
        }
      }

      const timings = plan.sentenceTimings;
      let activeSentenceIndex = timings.findIndex(
        (s, i) =>
          narrationProgress >= s.startRatio &&
          (narrationProgress < s.endRatio || i === timings.length - 1),
      );
      if (activeSentenceIndex === -1) {
        activeSentenceIndex = narrationProgress >= 1 ? Math.max(0, timings.length - 1) : 0;
      }
      const activeSentence = timings[activeSentenceIndex] ?? {
        text: era.narration,
        words: era.narration.split(/\s+/).filter(Boolean),
        startRatio: 0,
        endRatio: 1,
      };
      const span = Math.max(0.001, activeSentence.endRatio - activeSentence.startRatio);
      const localProgress =
        narrationProgress <= 0
          ? 0
          : narrationProgress >= 1
            ? 1
            : Math.min(1, Math.max(0, (narrationProgress - activeSentence.startRatio) / span));
      const activeWordLimit =
        localProgress <= 0
          ? 0
          : localProgress >= 1
            ? activeSentence.words.length
            : Math.max(1, Math.ceil(localProgress * activeSentence.words.length));

      const targets = era.sentenceTargets;
      const entry = targets[Math.min(activeSentenceIndex, Math.max(0, targets.length - 1))];
      const desiredTarget: Point = entry
        ? entry.midPoint && localProgress >= 0.48
          ? entry.midPoint
          : entry.point
        : [era.focus.cx, era.focus.cy];

      const targetAlpha = 1 - Math.exp(-dtSec / 0.24);
      const activeTargetPoint: Point = [
        simState.targetPt[0] + (desiredTarget[0] - simState.targetPt[0]) * targetAlpha,
        simState.targetPt[1] + (desiredTarget[1] - simState.targetPt[1]) * targetAlpha,
      ];
      simState.targetPt = activeTargetPoint;

      const { tx, ty, scale } = computeMapTransform(width, height, cameraFocus);
      const targetScreenX = activeTargetPoint[0] * scale + tx;
      const targetScreenY = activeTargetPoint[1] * scale + ty;
      const offsetX = (targetScreenX > width * 0.46 ? -96 : 96) * uiScale;
      const offsetY = (targetScreenY > height * 0.44 ? -76 : 72) * uiScale;
      const minY = 138 * uiScale;
      const maxY = Math.max(minY + 40, height - 182 * uiScale);
      const desiredX = Math.max(58 * uiScale, Math.min(width - 58 * uiScale, targetScreenX + offsetX));
      const desiredY = Math.max(minY, Math.min(maxY, targetScreenY + offsetY));

      const mascotAlpha = 1 - Math.exp(-dtSec / 0.28);
      const mx = simState.mascotPos.x + (desiredX - simState.mascotPos.x) * mascotAlpha;
      const my = simState.mascotPos.y + (desiredY - simState.mascotPos.y) * mascotAlpha;
      const dx = targetScreenX - mx;
      const dy = targetScreenY - my;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const dist = Math.hypot(dx, dy);
      const intensity = Math.min(1, dist / (120 * uiScale));
      simState.mascotPos = {
        x: mx,
        y: my,
        angle,
        lookX: dist > 1 ? (dx / dist) * intensity : 0,
        lookY: dist > 1 ? (dy / dist) * intensity : 0,
      };

      renderMp4Frame(
        ctx,
        width,
        height,
        {
          globalTimeSec,
          eraIndex: plan.eraIndex,
          prevEraIndex: plan.fromIndex,
          eraLocalMs,
          morphEased,
          isMorphingNow,
          hasBoundaryMorph: plan.hasBoundaryMorph,
          showCallouts,
          calloutElapsedMs,
          narrationProgress,
          narrationAmplitude,
          isTalking,
          sentenceTimings: timings,
          activeSentenceIndex,
          activeSentence,
          localProgress,
          activeWordLimit,
          cameraFocus,
          activeTargetPoint,
          mascotPos: simState.mascotPos,
        },
        precomputedEras,
        staticCache,
      );

      const rawRgba = canvas.data();
      if (!ff.stdin.write(rawRgba)) {
        await new Promise<void>((resolve) => ff.stdin.once('drain', resolve));
      }

      if ((f + 1) % 60 === 0 || f === totalFrames - 1) {
        const pct = Math.round(((f + 1) / totalFrames) * 100);
        process.stdout.write(`\rMerender frame ${f + 1}/${totalFrames} (${pct}%)`);
      }
    }

    process.stdout.write('\nMenyelesaikan pengodean MP4...\n');
    ff.stdin.end();
    await ffDone;

    const stat = await fs.stat(outPath);
    console.log(
      `Selesai! File tersimpan di: ${outPath} (${(stat.size / (1024 * 1024)).toFixed(2)} MB, ${totalDurationSec.toFixed(1)}s)`,
    );
  } finally {
    await fs.rm(tmpWavPath, { force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('Gagal merender MP4:', err);
  process.exit(1);
});
