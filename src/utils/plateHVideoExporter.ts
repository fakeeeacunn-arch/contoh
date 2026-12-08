import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  PLATE_H_SCENES,
  VideoScene,
  estimateNarrationDuration,
  narrationOf,
} from '../data/plateHVideoScript';
import {
  ChunkTiming,
  RenderScene,
  VideoFormat,
  VideoTimeline,
  drawPlateHFrame,
} from './plateHVideoRenderer';
import {
  analyzeAudioBufferSentenceTimings,
  fetchAiNarrationAudio,
} from './sound';
import { NARRATOR_TTS_MODEL } from './narrationProsody';

export type VideoResolution = '720p' | '1080p';
export type VideoFps = 24 | 30;
export type VideoBitrate = 'standard' | 'high' | 'ultra';

export interface PlateHExportProgress {
  phase: 'audio' | 'render' | 'encode';
  progress: number;
  message: string;
}

export interface PlateHExportResult {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  usedFallbackAudio: boolean;
}

const LEAD_IN = 0.5;
const TAIL = 0.7;
const SAMPLE_RATE = 48000;
const CHANNELS = 2;

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

const chunkWeight = (text: string): number => {
  const letters = text.replace(/[^A-Za-z0-9]/g, '').length;
  const pauses = (text.match(/[,;:]/g) ?? []).length * 4;
  return Math.max(8, letters + pauses + 6);
};

function chunkTimings(
  chunks: string[],
  audioStart: number,
  audioDuration: number,
  speechStart: number,
  speechEnd: number,
): ChunkTiming[] {
  const weights = chunks.map(chunkWeight);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = speechStart;

  return chunks.map((text, index) => {
    const share = (weights[index] / total) * (speechEnd - speechStart);
    const start = audioStart + cursor;
    const end = audioStart + Math.min(speechEnd, cursor + share);
    cursor += share;
    return { text, start, end };
  });
}

function estimateTimeline(): VideoTimeline {
  let cursor = 0;
  const scenes: RenderScene[] = PLATE_H_SCENES.map((scene) => {
    const audioDuration = estimateNarrationDuration(scene);
    const duration = LEAD_IN + audioDuration + TAIL + (scene.hold ?? 0);
    const chunks = chunkTimings(
      scene.chunks,
      cursor + LEAD_IN,
      audioDuration,
      0.08,
      Math.max(0.2, audioDuration - 0.12),
    );
    const entry: RenderScene = {
      scene,
      start: cursor,
      end: cursor + duration,
      audioStart: cursor + LEAD_IN,
      audioDuration,
      chunks,
    };
    cursor += duration;
    return entry;
  });

  return { scenes, duration: cursor };
}

export const buildPreviewTimeline = (): VideoTimeline => estimateTimeline();

function measureSpeechSpan(buffer: AudioBuffer): { start: number; end: number } {
  const fallback = { start: 0.1, end: Math.max(0.25, buffer.duration - 0.12) };
  const channel = buffer.getChannelData(0);
  const frameSize = Math.max(1, Math.floor(buffer.sampleRate * 0.02));
  const frameCount = Math.floor(channel.length / frameSize);
  if (frameCount < 20) return fallback;

  const rms = new Float32Array(frameCount);
  let peak = 0;
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const offset = f * frameSize;
    for (let i = 0; i < frameSize; i++) {
      const sample = channel[offset + i];
      sum += sample * sample;
    }
    const value = Math.sqrt(sum / frameSize);
    rms[f] = value;
    if (value > peak) peak = value;
  }
  if (peak <= 0.002) return fallback;

  const threshold = Math.max(0.008, peak * 0.06);
  let first = 0;
  let last = frameCount - 1;
  for (let f = 0; f < frameCount; f++) {
    if (rms[f] >= threshold) {
      first = f;
      break;
    }
  }
  for (let f = frameCount - 1; f >= first; f--) {
    if (rms[f] >= threshold) {
      last = f;
      break;
    }
  }

  return {
    start: Math.max(0.02, ((first - 1) * frameSize) / buffer.sampleRate),
    end: Math.min(
      buffer.duration - 0.02,
      ((last + 2) * frameSize) / buffer.sampleRate,
    ),
  };
}

let decodeContext: AudioContext | null = null;

function getDecodeContext(): AudioContext {
  if (!decodeContext) {
    decodeContext = new AudioContext();
  }
  return decodeContext;
}

interface LoadedNarration {
  buffer: AudioBuffer | null;
  duration: number;
  failed: boolean;
  model: string | null;
}

// Satu model suara untuk seluruh video. Kalau model utama gagal di tengah
// jalan, seluruh bab dibuat ulang dengan model cadangan, bukan dicampur.
const NARRATION_MODEL_ORDER = Array.from(
  new Set([
    NARRATOR_TTS_MODEL,
    'gemini-2.5-flash-preview-tts',
    'gemini-3.8-flash-tts',
    'gemini-3.8-live',
  ]),
);

async function loadNarration(
  scene: VideoScene,
  model: string,
  signal?: AbortSignal,
): Promise<LoadedNarration> {
  const fallbackDuration = estimateNarrationDuration(scene);
  try {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const payload = await fetchAiNarrationAudio(narrationOf(scene), model, true);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (payload.model && payload.model !== model) {
      return { buffer: null, duration: fallbackDuration, failed: true, model: payload.model };
    }
    const copy = new Uint8Array(payload.bytes.byteLength);
    copy.set(payload.bytes);
    const buffer = await getDecodeContext().decodeAudioData(copy.buffer);
    return {
      buffer,
      duration: buffer.duration,
      failed: false,
      model,
    };
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    return { buffer: null, duration: fallbackDuration, failed: true, model: null };
  }
}

async function loadAllNarration(
  model: string,
  label: string,
  onProgress: (progress: PlateHExportProgress) => void,
  signal?: AbortSignal,
): Promise<{ loaded: LoadedNarration[]; ok: boolean }> {
  const loaded: LoadedNarration[] = new Array(PLATE_H_SCENES.length);
  let nextIndex = 0;
  let completed = 0;
  let failed = false;

  const worker = async () => {
    while (!failed) {
      const index = nextIndex++;
      if (index >= PLATE_H_SCENES.length) return;
      const scene = PLATE_H_SCENES[index];
      loaded[index] = await loadNarration(scene, model, signal);
      if (loaded[index].failed) {
        failed = true;
        return;
      }
      completed++;
      onProgress({
        phase: 'audio',
        progress: 0.02 + (completed / PLATE_H_SCENES.length) * 0.16,
        message: `${label} ${completed} / ${PLATE_H_SCENES.length}: ${scene.title}`,
      });
    }
  };

  // Satu permintaan pada satu waktu supaya kuota suara tidak jebol di tengah
  // video. Cache membuat pengambilan ulang tetap cepat.
  await worker();
  return { loaded, ok: !failed && completed === PLATE_H_SCENES.length };
}

async function buildTimeline(
  narration: boolean,
  onProgress: (progress: PlateHExportProgress) => void,
  signal?: AbortSignal,
): Promise<{ timeline: VideoTimeline; mixed: AudioBuffer; usedFallbackAudio: boolean }> {
  const loaded: LoadedNarration[] = new Array(PLATE_H_SCENES.length);
  let usedFallbackAudio = false;

  if (narration) {
    onProgress({
      phase: 'audio',
      progress: 0.02,
      message: 'Menyiapkan suara narasi...',
    });

    let loadedScenes: LoadedNarration[] | null = null;
    let modelIndex = 0;

    for (const model of NARRATION_MODEL_ORDER) {
      modelIndex++;
      const attempt = await loadAllNarration(
        model,
        modelIndex === 1 ? 'Narasi' : 'Narasi ulang',
        onProgress,
        signal,
      );
      if (attempt.ok) {
        loadedScenes = attempt.loaded;
        break;
      }
      if (modelIndex < NARRATION_MODEL_ORDER.length) {
        onProgress({
          phase: 'audio',
          progress: 0.02,
          message: 'Menyamakan suara narasi, mencoba model lain...',
        });
      }
    }

    if (loadedScenes) {
      loadedScenes.forEach((item, index) => {
        loaded[index] = item;
      });
    } else {
      usedFallbackAudio = true;
      PLATE_H_SCENES.forEach((scene, index) => {
        loaded[index] = {
          buffer: null,
          duration: estimateNarrationDuration(scene),
          failed: true,
          model: null,
        };
      });
    }
  } else {
    PLATE_H_SCENES.forEach((scene, index) => {
      loaded[index] = {
        buffer: null,
        duration: estimateNarrationDuration(scene),
        failed: false,
        model: null,
      };
    });
    onProgress({
      phase: 'audio',
      progress: 0.2,
      message: 'Mode tanpa suara, subtitle tetap berjalan.',
    });
  }

  let cursor = 0;
  const scenes: RenderScene[] = PLATE_H_SCENES.map((scene, index) => {
    const narrationResult = loaded[index];
    const audioDuration = narrationResult.duration;
    const duration = LEAD_IN + audioDuration + TAIL + (scene.hold ?? 0);
    const audioStart = cursor + LEAD_IN;
    let chunks: ChunkTiming[];

    if (narrationResult.buffer) {
      const timings = analyzeAudioBufferSentenceTimings(
        narrationOf(scene),
        narrationResult.buffer,
      );
      if (timings.length === scene.chunks.length && timings.length > 0) {
        chunks = timings.map((timing, chunkIndex) => ({
          text: scene.chunks[chunkIndex],
          start: audioStart + timing.startRatio * audioDuration,
          end: audioStart + timing.endRatio * audioDuration,
        }));
      } else {
        const span = measureSpeechSpan(narrationResult.buffer);
        chunks = chunkTimings(
          scene.chunks,
          audioStart,
          audioDuration,
          span.start,
          span.end,
        );
      }
    } else {
      const span = {
        start: 0.08,
        end: Math.max(0.2, audioDuration - 0.12),
      };
      chunks = chunkTimings(
        scene.chunks,
        audioStart,
        audioDuration,
        span.start,
        span.end,
      );
    }

    const entry: RenderScene = {
      scene,
      start: cursor,
      end: cursor + duration,
      audioStart,
      audioDuration,
      chunks,
    };
    cursor += duration;
    return entry;
  });

  const total = cursor;
  const offline = new OfflineAudioContext(
    CHANNELS,
    Math.max(1, Math.ceil(total * SAMPLE_RATE)),
    SAMPLE_RATE,
  );

  scenes.forEach((entry, index) => {
    const buffer = loaded[index].buffer;
    if (buffer) {
      const source = offline.createBufferSource();
      source.buffer = buffer;
      const gain = offline.createGain();
      gain.gain.value = 0.92;
      source.connect(gain);
      gain.connect(offline.destination);
      source.start(entry.audioStart);
    }
    scheduleChime(offline, entry.start + 0.06, index === 0 || index === scenes.length - 1);
  });

  const mixed = await offline.startRendering();
  return { timeline: { scenes, duration: total }, mixed, usedFallbackAudio };
}

function scheduleChime(
  ctx: OfflineAudioContext,
  when: number,
  soft: boolean,
): void {
  const notes = soft ? [392, 523.25] : [440, 587.33];
  notes.forEach((frequency, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const start = when + index * 0.11;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.022, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.75);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.8);
  });
}

/* ------------------------------------------------------------------ */
/* Encoders                                                            */
/* ------------------------------------------------------------------ */

function sizeFor(
  resolution: VideoResolution,
  format: VideoFormat,
): { width: number; height: number } {
  const long = resolution === '1080p' ? 1920 : 1280;
  const short = resolution === '1080p' ? 1080 : 720;
  return format === 'tiktok'
    ? { width: short, height: long }
    : { width: long, height: short };
}

function bitrates(
  resolution: VideoResolution,
  preset: VideoBitrate,
): { video: number; audio: number } {
  const table: Record<VideoBitrate, { '720p': number; '1080p': number }> = {
    standard: { '720p': 5_000_000, '1080p': 9_000_000 },
    high: { '720p': 10_000_000, '1080p': 16_000_000 },
    ultra: { '720p': 16_000_000, '1080p': 24_000_000 },
  };
  return { video: table[preset][resolution], audio: 192_000 };
}

async function findVideoCodec(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') {
    return null;
  }

  const candidates = [
    'avc1.64002a',
    'avc1.4d002a',
    'avc1.420028',
    Math.max(width, height) >= 1920 ? 'avc1.640028' : 'avc1.42001f',
    'avc1.42E01E',
  ];

  for (const codec of candidates) {
    try {
      const check = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        bitrateMode: 'variable',
        framerate: fps,
      });
      if (check.supported) return codec;
    } catch {
      // Try the next profile.
    }
  }
  return null;
}

async function encodeWithWebCodecs(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  fps: number,
  codec: string,
  videoBitrate: number,
  audioBitrate: number,
  mixed: AudioBuffer,
  totalFrames: number,
  timeline: VideoTimeline,
  format: VideoFormat,
  onProgress: (progress: PlateHExportProgress) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: fps },
    audio: {
      codec: 'aac',
      numberOfChannels: CHANNELS,
      sampleRate: SAMPLE_RATE,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      encodeError = error instanceof Error ? error : new Error(String(error));
    },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (error) => {
      encodeError = error instanceof Error ? error : new Error(String(error));
    },
  });

  videoEncoder.configure({
    codec,
    width,
    height,
    bitrate: videoBitrate,
    bitrateMode: 'variable',
    framerate: fps,
  });

  audioEncoder.configure({
    codec: 'mp4a.40.2',
    sampleRate: SAMPLE_RATE,
    numberOfChannels: CHANNELS,
    bitrate: audioBitrate,
  });

  const left = mixed.getChannelData(0);
  const right = mixed.numberOfChannels > 1 ? mixed.getChannelData(1) : left;
  const chunkFrames = 1024;
  for (let offset = 0; offset < mixed.length; offset += chunkFrames) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (encodeError) throw encodeError;

    const count = Math.min(chunkFrames, mixed.length - offset);
    const planar = new Float32Array(count * CHANNELS);
    planar.set(left.subarray(offset, offset + count), 0);
    planar.set(right.subarray(offset, offset + count), count);

    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate: SAMPLE_RATE,
      numberOfFrames: count,
      numberOfChannels: CHANNELS,
      timestamp: Math.round((offset / SAMPLE_RATE) * 1_000_000),
      data: planar,
    });
    audioEncoder.encode(audioData);
    audioData.close();
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak tersedia.');

  const frameDuration = Math.round(1_000_000 / fps);
  for (let frame = 0; frame < totalFrames; frame++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (encodeError) throw encodeError;

    drawPlateHFrame(
      ctx,
      width,
      height,
      timeline,
      frame / fps,
      format,
    );

    const videoFrame = new VideoFrame(canvas, {
      timestamp: frame * frameDuration,
      duration: frameDuration,
    });
    videoEncoder.encode(videoFrame, {
      keyFrame: frame % (fps * 2) === 0,
    });
    videoFrame.close();

    if (videoEncoder.encodeQueueSize > 24) {
      await videoEncoder.flush();
    }

    if (frame % 10 === 0 || frame === totalFrames - 1) {
      onProgress({
        phase: 'render',
        progress: 0.2 + ((frame + 1) / totalFrames) * 0.76,
        message: `Merender frame ${frame + 1} / ${totalFrames}`,
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  onProgress({
    phase: 'encode',
    progress: 0.97,
    message: 'Menyelesaikan berkas MP4...',
  });

  await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
  if (encodeError) throw encodeError;

  videoEncoder.close();
  audioEncoder.close();
  muxer.finalize();

  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytesPerSample = 2;
  const dataSize = frames * channels * bytesPerSample;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let channel = 0; channel < channels; channel++) {
    channelData.push(buffer.getChannelData(channel));
  }

  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      const sample = clamp(channelData[channel][frame], -1, 1);
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return out;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.92): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengubah frame menjadi JPEG.'));
          return;
        }
        resolve(new Uint8Array(await blob.arrayBuffer()));
      },
      'image/jpeg',
      quality,
    );
  });
}

function packFrames(frames: Uint8Array[]): ArrayBuffer {
  let total = 4;
  frames.forEach((frame) => {
    total += 4 + frame.byteLength;
  });
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, frames.length, true);
  let offset = 4;
  frames.forEach((frame) => {
    view.setUint32(offset, frame.byteLength, true);
    offset += 4;
    out.set(frame, offset);
    offset += frame.byteLength;
  });
  return out.buffer;
}

async function encodeWithServer(
  canvas: HTMLCanvasElement,
  fps: number,
  videoBitrate: number,
  audioBitrate: number,
  mixed: AudioBuffer,
  totalFrames: number,
  timeline: VideoTimeline,
  format: VideoFormat,
  onProgress: (progress: PlateHExportProgress) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const start = await fetch('/api/mp4/start', { method: 'POST', signal });
  if (!start.ok) throw new Error('Gagal memulai sesi MP4 di server.');
  const { jobId } = (await start.json()) as { jobId: string };

  try {
    const audioRes = await fetch(`/api/mp4/audio/${jobId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/wav' },
      body: audioBufferToWav(mixed),
      signal,
    });
    if (!audioRes.ok) throw new Error('Gagal mengunggah audio ke server.');

    const batchSize = 24;
    let batch: Uint8Array[] = [];
    let batchStart = 0;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D tidak tersedia.');

    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      drawPlateHFrame(
        ctx,
        canvas.width,
        canvas.height,
        timeline,
        frame / fps,
        format,
      );
      batch.push(await canvasToJpeg(canvas));

      if (batch.length === batchSize || frame === totalFrames - 1) {
        const res = await fetch(
          `/api/mp4/frames/${jobId}?startIndex=${batchStart}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: packFrames(batch),
            signal,
          },
        );
        if (!res.ok) throw new Error('Gagal mengirim frame ke server.');
        batchStart = frame + 1;
        batch = [];
        onProgress({
          phase: 'render',
          progress: 0.2 + ((frame + 1) / totalFrames) * 0.7,
          message: `Merender frame ${frame + 1} / ${totalFrames}`,
        });
      }
    }

    onProgress({
      phase: 'encode',
      progress: 0.93,
      message: 'Menyusun MP4 dengan FFmpeg...',
    });

    const params = new URLSearchParams({
      fps: String(fps),
      bitrateKbps: String(Math.round(videoBitrate / 1000)),
      audioBitrateKbps: String(Math.round(audioBitrate / 1000)),
    });
    const encode = await fetch(`/api/mp4/encode/${jobId}?${params}`, {
      method: 'POST',
      signal,
    });
    if (!encode.ok) {
      const data = (await encode.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || 'Gagal menyusun MP4 di server.');
    }
    return await encode.blob();
  } catch (error) {
    fetch(`/api/mp4/${jobId}`, { method: 'DELETE' }).catch(() => {});
    throw error;
  }
}

export interface PreparedPlateHVideo {
  timeline: VideoTimeline;
  mixed: AudioBuffer;
  usedFallbackAudio: boolean;
}

export async function preparePlateHVideo(options: {
  narration: boolean;
  onProgress?: (progress: PlateHExportProgress) => void;
  signal?: AbortSignal;
}): Promise<PreparedPlateHVideo> {
  return buildTimeline(
    options.narration,
    options.onProgress ?? (() => {}),
    options.signal,
  );
}

export async function exportPlateHVideo(options: {
  format: VideoFormat;
  resolution: VideoResolution;
  fps: VideoFps;
  bitrate?: VideoBitrate;
  narration: boolean;
  onProgress: (progress: PlateHExportProgress) => void;
  signal?: AbortSignal;
}): Promise<PlateHExportResult> {
  const format = options.format;
  const resolution = options.resolution;
  const fps = options.fps;
  const bitratePreset = options.bitrate ?? 'high';
  const { width, height } = sizeFor(resolution, format);
  const { video: videoBitrate, audio: audioBitrate } = bitrates(
    resolution,
    bitratePreset,
  );

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const { timeline, mixed, usedFallbackAudio } = await buildTimeline(
    options.narration,
    options.onProgress,
    options.signal,
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const totalFrames = Math.max(1, Math.ceil(timeline.duration * fps));

  options.onProgress({
    phase: 'render',
    progress: 0.2,
    message: 'Menyiapkan kanvas video...',
  });

  const codec = await findVideoCodec(width, height, fps, videoBitrate);
  const blob = codec
    ? await encodeWithWebCodecs(
        canvas,
        width,
        height,
        fps,
        codec,
        videoBitrate,
        audioBitrate,
        mixed,
        totalFrames,
        timeline,
        format,
        options.onProgress,
        options.signal,
      )
    : await encodeWithServer(
        canvas,
        fps,
        videoBitrate,
        audioBitrate,
        mixed,
        totalFrames,
        timeline,
        format,
        options.onProgress,
        options.signal,
      );

  options.onProgress({
    phase: 'encode',
    progress: 1,
    message: 'Video siap.',
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width,
    height,
    fps,
    durationSec: timeline.duration,
    usedFallbackAudio,
  };
}
