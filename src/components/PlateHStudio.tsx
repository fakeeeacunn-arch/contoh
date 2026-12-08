import {
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PLATE_H_SCENES } from '../data/plateHVideoScript';
import {
  PlateHExportProgress,
  PlateHExportResult,
  VideoFps,
  VideoResolution,
  buildPreviewTimeline,
  exportPlateHVideo,
  preparePlateHVideo,
} from '../utils/plateHVideoExporter';
import {
  VideoFormat,
  VideoTimeline,
  drawPlateHFrame,
} from '../utils/plateHVideoRenderer';

const formatTime = (seconds: number): string => {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = Math.floor(safe % 60);
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
};

const PREVIEW_SIZE: Record<VideoFormat, { width: number; height: number }> = {
  landscape: { width: 720, height: 405 },
  tiktok: { width: 405, height: 720 },
};

export function PlateHStudio() {
  const [timeline, setTimeline] = useState<VideoTimeline>(() =>
    buildPreviewTimeline(),
  );
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [preparing, setPreparing] = useState(true);
  const [prepareNote, setPrepareNote] = useState('Menyiapkan narasi...');
  const [format, setFormat] = useState<VideoFormat>('landscape');
  const [resolution, setResolution] = useState<VideoResolution>('720p');
  const [fps, setFps] = useState<VideoFps>(24);
  const [narration, setNarration] = useState(true);

  const [status, setStatus] = useState<'idle' | 'exporting' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState<PlateHExportProgress>({
    phase: 'audio',
    progress: 0,
    message: 'Siap membuat video.',
  });
  const [result, setResult] = useState<PlateHExportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef(0);
  const [displayTime, setDisplayTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioStartedAtRef = useRef(0);

  const stopSource = useCallback(() => {
    const source = audioSourceRef.current;
    if (source) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
      audioSourceRef.current = null;
    }
  }, []);

  const startAudioAt = useCallback(
    async (time: number) => {
      if (!audioBuffer) return;
      let ctx = audioCtxRef.current;
      if (!ctx) {
        ctx = new AudioContext();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      stopSource();
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      const offset = Math.max(
        0,
        Math.min(time, Math.max(0, audioBuffer.duration - 0.05)),
      );
      source.start(0, offset);
      audioSourceRef.current = source;
      audioStartedAtRef.current = ctx.currentTime - offset;
    },
    [audioBuffer, stopSource],
  );

  const activeIndex = useMemo(() => {
    let index = 0;
    timeline.scenes.forEach((scene, i) => {
      if (displayTime >= scene.start) index = i;
    });
    return index;
  }, [displayTime, timeline]);

  const draw = useCallback(
    (time: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawPlateHFrame(
        ctx,
        canvas.width,
        canvas.height,
        timeline,
        time,
        format,
      );
    },
    [format, timeline],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = PREVIEW_SIZE[format];
    canvas.width = size.width;
    canvas.height = size.height;
    draw(timeRef.current);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => draw(timeRef.current)).catch(() => {});
    }
  }, [draw, format]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setPreparing(true);
    setPrepareNote(narration ? 'Menyiapkan narasi...' : 'Menyiapkan pratinjau...');
    stopSource();
    setPlaying(false);

    preparePlateHVideo({
      narration,
      signal: controller.signal,
      onProgress: (item) => {
        if (!cancelled) setPrepareNote(item.message);
      },
    })
      .then((prepared) => {
        if (cancelled) return;
        stopSource();
        setTimeline(prepared.timeline);
        setAudioBuffer(prepared.mixed);
        timeRef.current = 0;
        setDisplayTime(0);
        setPlaying(false);
        setPreparing(false);
        setPrepareNote(
          prepared.usedFallbackAudio
            ? 'Sebagian narasi gagal. Pratinjau memakai suara transisi.'
            : narration
              ? 'Narasi siap.'
              : 'Pratinjau tanpa suara.',
        );
      })
      .catch((error) => {
        if (cancelled || (error as Error)?.name === 'AbortError') return;
        setPreparing(false);
        setPrepareNote('Narasi belum siap. Pratinjau berjalan tanpa suara.');
        setAudioBuffer(null);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [narration, stopSource]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let lastUi = 0;

    const step = (now: number) => {
      const ctx = audioCtxRef.current;
      const source = audioSourceRef.current;
      let time: number;

      if (ctx && source) {
        time = Math.max(0, ctx.currentTime - audioStartedAtRef.current);
      } else {
        const delta = Math.min(0.12, (now - last) / 1000);
        time = timeRef.current + delta;
      }
      last = now;

      if (time >= timeline.duration) {
        stopSource();
        timeRef.current = 0;
        setDisplayTime(0);
        setPlaying(false);
        draw(0);
        return;
      }

      timeRef.current = time;
      draw(time);
      if (now - lastUi > 100) {
        lastUi = now;
        setDisplayTime(time);
      }
      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [draw, playing, timeline, stopSource]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSource();
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
  }, [stopSource]);

  const seek = (time: number, restartAudio = true) => {
    const clamped = Math.min(timeline.duration - 0.01, Math.max(0, time));
    timeRef.current = clamped;
    setDisplayTime(clamped);
    draw(clamped);
    if (restartAudio && playing && audioBuffer) {
      startAudioAt(clamped).catch(() => {});
    }
  };

  const togglePlay = async () => {
    if (playing) {
      stopSource();
      setPlaying(false);
      return;
    }

    let startTime = timeRef.current;
    if (startTime >= timeline.duration - 0.05) startTime = 0;
    timeRef.current = startTime;
    setDisplayTime(startTime);
    setPlaying(true);

    if (audioBuffer) {
      try {
        await startAudioAt(startTime);
      } catch {
        // Fall back to silent delta playback.
      }
    }
  };

  const resetResult = () => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setResult(null);
    setStatus('idle');
    setErrorMsg(null);
  };

  const chooseFormat = (value: VideoFormat) => {
    if (value === format) return;
    resetResult();
    setFormat(value);
  };

  const chooseResolution = (value: VideoResolution) => {
    if (value === resolution) return;
    resetResult();
    setResolution(value);
  };

  const chooseFps = (value: VideoFps) => {
    if (value === fps) return;
    resetResult();
    setFps(value);
  };

  const startExport = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }

    setResult(null);
    setErrorMsg(null);
    setStatus('exporting');
    setProgress({
      phase: 'audio',
      progress: 0.01,
      message: 'Menyiapkan narasi suara...',
    });

    try {
      const exported = await exportPlateHVideo({
        format,
        resolution,
        fps,
        narration,
        onProgress: setProgress,
        signal: controller.signal,
      });
      urlRef.current = exported.url;
      setResult(exported);
      setStatus('done');
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        setStatus('idle');
        return;
      }
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal membuat video MP4.',
      );
      setStatus('error');
    }
  };

  const download = () => {
    if (!result) return;
    const anchor = document.createElement('a');
    anchor.href = result.url;
    anchor.download =
      format === 'tiktok'
        ? 'plat-h-kedungsepur-9x16.mp4'
        : 'plat-h-kedungsepur-16x9.mp4';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const pct = Math.round(Math.min(1, Math.max(0, progress.progress)) * 100);
  const phaseLabel =
    progress.phase === 'audio'
      ? 'Narasi'
      : progress.phase === 'render'
        ? 'Render'
        : 'Encode';

  return (
    <div className="paper-backdrop relative min-h-dvh w-full">
      <div className="paper-grain pointer-events-none fixed inset-0 z-0 opacity-70" />

      <header className="sticky top-0 z-40 border-b border-[#251b13]/20 bg-[#e9dfc9]/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-11 items-center justify-center border border-[#251b13]/50 bg-[#f1e8d4] font-display text-lg font-bold">
              H
            </span>
            <span className="leading-tight">
              <span className="block text-[9px] font-bold tracking-[0.22em] text-[#251b13]/55 uppercase">
                Atlas arsip
              </span>
              <span className="font-display block text-sm font-bold">
                Plat H Studio
              </span>
            </span>
          </div>

          <span className="hidden text-[10px] font-bold tracking-[0.16em] text-[#251b13]/50 uppercase sm:block">
            Kedungsepur · 6 wilayah
          </span>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pt-8 pb-14 sm:px-8 sm:pt-12">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-[#9a3a22]" />
              <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
                Video dari kode
              </p>
            </div>
            <h1 className="font-display mt-3 text-4xl leading-none font-bold tracking-tight sm:text-5xl">
              Studio video <span className="text-[#9a3a22]">Plat H</span>
            </h1>
          </div>
          <p className="max-w-sm text-[13px] leading-relaxed text-[#251b13]/70">
            Peta bergerak, narasi suara, dan subtitle. Hasilnya satu berkas MP4
            siap unggah.
          </p>
        </div>

        <div className="mt-7 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
          {/* Preview */}
          <section className="border border-[#251b13]/35 bg-[#f1e8d4] shadow-[0_14px_36px_rgba(37,27,19,0.1)]">
            <div className="flex items-center justify-between gap-3 border-b border-[#251b13]/25 px-4 py-2.5">
              <span className="text-[10px] font-bold tracking-[0.18em] text-[#251b13]/55 uppercase">
                Pratinjau
              </span>
              <span className="font-display text-[11px] font-bold tabular-nums text-[#251b13]/70">
                {formatTime(displayTime)} / {formatTime(timeline.duration)}
              </span>
            </div>

            <div
              className={`relative flex items-center justify-center overflow-hidden bg-[#dccdaf] p-3 ${
                format === 'tiktok' ? 'min-h-[360px]' : ''
              }`}
            >
              <canvas
                ref={canvasRef}
                aria-label="Pratinjau video peta Plat H"
                className={
                  format === 'tiktok'
                    ? 'block h-auto max-h-[460px] w-auto max-w-full border border-[#251b13]/30'
                    : 'block h-auto w-full border border-[#251b13]/30'
                }
              />
            </div>

            <div className="border-t border-[#251b13]/25 px-4 py-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'Jeda pratinjau' : 'Putar pratinjau'}
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center border border-[#251b13]/40 text-[#251b13] transition-colors hover:border-[#9a3a22] hover:text-[#9a3a22]"
                >
                  {playing ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </button>

                <input
                  type="range"
                  min={0}
                  max={timeline.duration}
                  step={0.05}
                  value={displayTime}
                  onChange={(event) => seek(Number(event.target.value))}
                  aria-label="Geser waktu pratinjau"
                  className="h-1.5 w-full cursor-pointer accent-[#9a3a22]"
                />

                <span className="hidden text-[10px] font-bold tracking-[0.14em] text-[#251b13]/45 uppercase sm:block">
                  {format === 'tiktok' ? '9:16' : '16:9'}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {timeline.scenes.map((scene, index) => (
                  <button
                    key={scene.scene.id}
                    type="button"
                    onClick={() => {
                      stopSource();
                      setPlaying(false);
                      seek(scene.start + 0.02, false);
                    }}
                    aria-pressed={activeIndex === index}
                    title={scene.scene.title}
                    className={`h-7 min-w-7 cursor-pointer border px-1.5 text-[10px] font-bold tabular-nums transition-colors ${
                      activeIndex === index
                        ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#9a3a22]'
                        : 'border-[#251b13]/25 text-[#251b13]/60 hover:border-[#251b13]/55'
                    }`}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </button>
                ))}
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-[#251b13]/15 pt-2.5 text-[10px] leading-relaxed text-[#251b13]/60">
                {preparing ? (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#9a3a22]" />
                ) : audioBuffer ? (
                  <Volume2 className="h-3 w-3 shrink-0 text-[#9a3a22]" />
                ) : (
                  <VolumeX className="h-3 w-3 shrink-0 text-[#251b13]/45" />
                )}
                <span>{prepareNote}</span>
              </div>
            </div>
          </section>

          {/* Export panel */}
          <section className="flex flex-col border border-[#251b13]/35 bg-[#f1e8d4] p-5 shadow-[0_14px_36px_rgba(37,27,19,0.1)] sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#9a3a22] uppercase">
                  Ekspor
                </p>
                <h2 className="font-display mt-1 text-2xl font-bold">
                  Buat video MP4
                </h2>
              </div>
              <span className="border border-[#251b13]/25 px-2 py-1 text-[9px] font-bold tracking-[0.14em] text-[#251b13]/55 uppercase">
                H.264
              </span>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <p className="mb-2 text-[10px] font-bold tracking-[0.16em] text-[#251b13]/60 uppercase">
                  Format
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { value: 'landscape', label: '16:9', note: 'Lanskap' },
                    { value: 'tiktok', label: '9:16', note: 'Vertikal' },
                  ] as const).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => chooseFormat(item.value)}
                      aria-pressed={format === item.value}
                      className={`cursor-pointer border px-3 py-2 text-left transition-colors ${
                        format === item.value
                          ? 'border-[#9a3a22] bg-[#9a3a22]/10'
                          : 'border-[#251b13]/25 hover:border-[#251b13]/55'
                      }`}
                    >
                      <span className="font-display block text-sm font-bold">
                        {item.label}
                      </span>
                      <span className="block text-[10px] text-[#251b13]/55">
                        {item.note}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[10px] font-bold tracking-[0.16em] text-[#251b13]/60 uppercase">
                  Resolusi
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(['720p', '1080p'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => chooseResolution(item)}
                      aria-pressed={resolution === item}
                      className={`cursor-pointer border px-3 py-2 text-left transition-colors ${
                        resolution === item
                          ? 'border-[#9a3a22] bg-[#9a3a22]/10'
                          : 'border-[#251b13]/25 hover:border-[#251b13]/55'
                      }`}
                    >
                      <span className="font-display block text-sm font-bold">
                        {item === '720p' ? '720p' : '1080p'}
                      </span>
                      <span className="block text-[10px] text-[#251b13]/55 tabular-nums">
                        {format === 'tiktok'
                          ? item === '720p'
                            ? '720 × 1280'
                            : '1080 × 1920'
                          : item === '720p'
                            ? '1280 × 720'
                            : '1920 × 1080'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="mb-2 text-[10px] font-bold tracking-[0.16em] text-[#251b13]/60 uppercase">
                    Frame
                  </p>
                  <div className="flex gap-2">
                    {([24, 30] as const).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => chooseFps(item)}
                        aria-pressed={fps === item}
                        className={`flex-1 cursor-pointer border px-2 py-2 text-xs font-bold tabular-nums transition-colors ${
                          fps === item
                            ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#9a3a22]'
                            : 'border-[#251b13]/25 text-[#251b13]/65 hover:border-[#251b13]/55'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[10px] font-bold tracking-[0.16em] text-[#251b13]/60 uppercase">
                    Narasi
                  </p>
                  <button
                    type="button"
                    onClick={() => setNarration((value) => !value)}
                    aria-pressed={narration}
                    className={`flex w-full cursor-pointer items-center justify-center gap-2 border px-2 py-2 text-xs font-bold transition-colors ${
                      narration
                        ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#9a3a22]'
                        : 'border-[#251b13]/25 text-[#251b13]/55 hover:border-[#251b13]/55'
                    }`}
                  >
                    {narration ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    {narration ? 'Suara' : 'Bisu'}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-[#251b13]/20 pt-4">
              {status === 'idle' && (
                <button
                  type="button"
                  onClick={startExport}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 bg-[#9a3a22] px-5 py-3 text-sm font-extrabold text-[#e9dfc9] transition-opacity hover:opacity-90"
                >
                  <Film className="h-4 w-4" />
                  Buat video MP4
                </button>
              )}

              {status === 'exporting' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 text-[11px] font-semibold">
                    <span className="flex items-center gap-2 text-[#251b13]/80">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9a3a22]" />
                      <span>
                        {phaseLabel}: {progress.message}
                      </span>
                    </span>
                    <span className="text-[#9a3a22] tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden bg-[#251b13]/12">
                    <div
                      className="h-full origin-left bg-[#9a3a22] transition-transform duration-150 ease-out"
                      style={{
                        transform: `scaleX(${Math.max(0.02, progress.progress)})`,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      setStatus('idle');
                    }}
                    className="w-full cursor-pointer border border-[#251b13]/25 px-4 py-2 text-[11px] font-semibold text-[#251b13]/65 transition-colors hover:border-[#251b13]/55"
                  >
                    Batalkan
                  </button>
                </div>
              )}

              {status === 'done' && result && (
                <div className="space-y-3">
                  <div className="overflow-hidden border border-[#251b13]/35 bg-black">
                    <video
                      src={result.url}
                      controls
                      playsInline
                      className={
                        result.height > result.width
                          ? 'mx-auto max-h-[360px] w-auto bg-black'
                          : 'aspect-video w-full bg-black'
                      }
                    />
                  </div>
                  <p className="text-[10px] text-[#251b13]/60 tabular-nums">
                    {result.width} × {result.height} · {result.fps} fps ·{' '}
                    {Math.round(result.durationSec)} detik ·{' '}
                    {(result.blob.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                  {result.usedFallbackAudio && (
                    <p className="border border-[#9a3a22]/35 bg-[#9a3a22]/8 px-2.5 py-2 text-[10px] leading-relaxed text-[#9a3a22]">
                      Sebagian narasi gagal dimuat. Video tetap dibuat dengan
                      subtitle dan suara transisi.
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={resetResult}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 border border-[#251b13]/30 px-3 py-2.5 text-[11px] font-bold text-[#251b13]/70 transition-colors hover:border-[#251b13]/60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Ulang
                    </button>
                    <button
                      type="button"
                      onClick={download}
                      className="inline-flex flex-[1.4] cursor-pointer items-center justify-center gap-2 bg-[#9a3a22] px-3 py-2.5 text-[11px] font-extrabold text-[#e9dfc9] transition-opacity hover:opacity-90"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Unduh MP4
                    </button>
                  </div>
                </div>
              )}

              {status === 'error' && (
                <div className="space-y-3">
                  <p className="border border-[#9a3a22]/40 bg-[#9a3a22]/8 p-3 text-[11px] leading-relaxed text-[#9a3a22]">
                    {errorMsg || 'Terjadi kesalahan saat membuat video.'}
                  </p>
                  <button
                    type="button"
                    onClick={startExport}
                    className="w-full cursor-pointer bg-[#9a3a22] px-4 py-2.5 text-xs font-extrabold text-[#e9dfc9] transition-opacity hover:opacity-90"
                  >
                    Coba lagi
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Script */}
        <section className="mt-6 border border-[#251b13]/30 bg-[#f1e8d4]/70">
          <div className="flex items-center justify-between gap-3 border-b border-[#251b13]/25 px-4 py-2.5">
            <span className="text-[10px] font-bold tracking-[0.18em] text-[#251b13]/55 uppercase">
              Naskah dan subtitle
            </span>
            <span className="text-[10px] text-[#251b13]/45 tabular-nums">
              {PLATE_H_SCENES.length} bab · {formatTime(timeline.duration)}
            </span>
          </div>

          <div className="divide-y divide-[#251b13]/12">
            {timeline.scenes.map((scene, index) => (
              <button
                key={scene.scene.id}
                type="button"
                onClick={() => {
                  stopSource();
                  setPlaying(false);
                  seek(scene.start + 0.02, false);
                }}
                className={`flex w-full cursor-pointer items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#9a3a22]/6 ${
                  activeIndex === index ? 'bg-[#9a3a22]/6' : ''
                }`}
              >
                <span className="mt-0.5 w-5 shrink-0 text-[10px] font-bold text-[#9a3a22] tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-display text-sm font-bold">
                      {scene.scene.title}
                    </span>
                    <span className="text-[9px] font-bold tracking-[0.12em] text-[#9a3a22] uppercase">
                      {scene.scene.code}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-[#251b13]/60">
                    {scene.scene.chunks.join(' / ')}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[9px] text-[#251b13]/45">
          <span>
            Sumber batas: BPS 2020 via OCHA COD-AB, CC BY 3.0 IGO. Kode wilayah:
            Peraturan Kapolri No. 7 Tahun 2021.
          </span>
          <span className="tracking-[0.14em] uppercase">Atlas Plat H</span>
        </footer>
      </main>
    </div>
  );
}
