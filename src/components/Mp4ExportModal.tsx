import { Download, Film, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  Mp4BitratePreset,
  Mp4ExportLayout,
  Mp4ExportProgress,
  Mp4ExportResolution,
  Mp4ExportResult,
  Mp4FpsOption,
  exportKendalStoryToMp4,
} from '../utils/mp4Exporter';

interface Mp4ExportModalProps {
  open: boolean;
  onClose: () => void;
}

export function Mp4ExportModal({ open, onClose }: Mp4ExportModalProps) {
  const [resolution, setResolution] = useState<Mp4ExportResolution>('720p');
  const [layout, setLayout] = useState<Mp4ExportLayout>('landscape');
  const [bitrate, setBitrate] = useState<Mp4BitratePreset>('high');
  const [fps, setFps] = useState<Mp4FpsOption>(24);
  const [status, setStatus] = useState<'idle' | 'exporting' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState<Mp4ExportProgress>({
    phase: 'audio',
    progress: 0,
    message: 'Siap menyusun video sejarah Kendal...',
  });
  const [result, setResult] = useState<Mp4ExportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const triggerDownload = (url: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download =
      layout === 'tiktok'
        ? 'petualangan-peta-kendal-tiktok.mp4'
        : 'petualangan-peta-kendal.mp4';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleStartExport = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }

    setResult(null);
    setErrorMsg(null);
    setStatus('exporting');
    setProgress({
      phase: 'audio',
      progress: 0.02,
      message: 'Memulai persiapan video MP4...',
    });

    try {
      const exported = await exportKendalStoryToMp4({
        resolution,
        layout,
        bitrate,
        fps,
        onProgress: setProgress,
        signal: controller.signal,
      });

      resultUrlRef.current = exported.url;
      setResult(exported);
      setStatus('done');
      triggerDownload(exported.url);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setStatus('idle');
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengekspor video MP4.');
      setStatus('error');
    }
  };

  const handleCancelOrClose = () => {
    if (status === 'exporting') {
      abortRef.current?.abort();
      setStatus('idle');
      return;
    }
    onClose();
  };

  const pct = Math.round(Math.min(1, Math.max(0, progress.progress)) * 100);
  const fileSizeMb = result ? (result.blob.size / (1024 * 1024)).toFixed(1) : null;
  const standardBitrateLabel = resolution === '1080p' ? '8 Mbps' : '5 Mbps';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mp4-export-title"
      onClick={(e) => {
        e.stopPropagation();
        if (status !== 'exporting') onClose();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#251b13]/45 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-none border border-[#251b13]/45 bg-[#e9dfc9] p-6 text-[#251b13] shadow-[0_18px_50px_rgba(37,27,19,0.3)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#251b13]/60">
              <span>Video H.264 + AAC</span>
              <span aria-hidden="true">·</span>
              <span>{fps} FPS</span>
              <span aria-hidden="true">·</span>
              <span>6 Era Lengkap</span>
            </div>
            <h2 id="mp4-export-title" className="mt-1 text-xl font-extrabold text-[#9a3a22]">
              Ekspor ke Video MP4
            </h2>
          </div>

          <button
            type="button"
            onClick={handleCancelOrClose}
            aria-label="Tutup dialog ekspor"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-none border border-[#251b13]/30 bg-transparent text-[#251b13]/70 transition-colors hover:border-[#251b13]/60 hover:text-[#251b13] focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {status === 'idle' && (
          <div className="mt-5 space-y-4">
            <p className="text-sm leading-relaxed text-[#251b13]/80">
              Merender perjalanan pemekaran Kabupaten Kendal, lengkap dengan animasi batas
              wilayah, pemandu Joni, subtitle kata demi kata, dan narasi suara AI, secara ringan
              menjadi satu berkas MP4 berkualitas tinggi.
            </p>

            <div>
              <p className="mb-2 text-xs font-semibold text-[#9a3a22]">Format Layar</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setLayout('landscape')}
                  className={`flex cursor-pointer items-center gap-3 rounded-none border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    layout === 'landscape'
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <span className="flex h-8 w-12 shrink-0 items-center justify-center border border-[#251b13]/30">
                    <span className="h-4 w-7 border border-[#251b13]/60" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold">Lanskap 16:9</span>
                    <span className="mt-0.5 block text-[11px] text-[#251b13]/60">
                      YouTube · Web
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setLayout('tiktok')}
                  className={`flex cursor-pointer items-center gap-3 rounded-none border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    layout === 'tiktok'
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <span className="flex h-8 w-12 shrink-0 items-center justify-center border border-[#251b13]/30">
                    <span className="h-6 w-3.5 border border-[#251b13]/60" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold">TikTok 9:16</span>
                    <span className="mt-0.5 block text-[11px] text-[#251b13]/60">
                      Reels · Shorts
                    </span>
                  </span>
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-[#9a3a22]">Resolusi Video</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setResolution('720p')}
                  className={`cursor-pointer rounded-none border px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    resolution === '720p'
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <div className="text-sm font-bold">720p HD</div>
                  <div className="mt-0.5 text-[11px] text-[#251b13]/60 tabular-nums">
                    {layout === 'tiktok' ? '720 × 1280' : '1280 × 720'} · Render Cepat
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setResolution('1080p')}
                  className={`cursor-pointer rounded-none border px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    resolution === '1080p'
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <div className="text-sm font-bold">1080p Full HD</div>
                  <div className="mt-0.5 text-[11px] text-[#251b13]/60 tabular-nums">
                    {layout === 'tiktok' ? '1080 × 1920' : '1920 × 1080'} · Tajam
                  </div>
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-[#9a3a22]">Bitrate Video</p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setBitrate('standard')}
                  className={`cursor-pointer rounded-none border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    bitrate === 'standard'
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <div className="text-xs font-bold sm:text-sm">Standar</div>
                  <div className="mt-0.5 text-[11px] text-[#251b13]/60 tabular-nums">
                    {standardBitrateLabel} · Hemat
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBitrate('high')}
                  className={`cursor-pointer rounded-none border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    bitrate === 'high'
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <div className="text-xs font-bold sm:text-sm">Tinggi</div>
                  <div className="mt-0.5 text-[11px] text-[#251b13]/60 tabular-nums">
                    12 Mbps · Tajam
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBitrate('ultra')}
                  className={`cursor-pointer rounded-none border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    bitrate === 'ultra'
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <div className="text-xs font-bold sm:text-sm">Ultra</div>
                  <div className="mt-0.5 text-[11px] text-[#251b13]/60 tabular-nums">
                    20 Mbps · Maksimal
                  </div>
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-[#9a3a22]">Frame Rate</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFps(24)}
                  className={`cursor-pointer rounded-none border px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    fps === 24
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <div className="text-sm font-bold">24 FPS</div>
                  <div className="mt-0.5 text-[11px] text-[#251b13]/60 tabular-nums">
                    Render Lebih Cepat
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFps(30)}
                  className={`cursor-pointer rounded-none border px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                    fps === 30
                      ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#251b13]'
                      : 'border-[#251b13]/25 bg-transparent text-[#251b13]/70 hover:border-[#251b13]/55'
                  }`}
                >
                  <div className="text-sm font-bold">30 FPS</div>
                  <div className="mt-0.5 text-[11px] text-[#251b13]/60 tabular-nums">
                    Gerak Lebih Halus
                  </div>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-none border border-[#251b13]/25 px-4 py-2.5 text-sm font-semibold text-[#251b13]/70 transition-colors hover:border-[#251b13]/55 hover:text-[#251b13] focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                className="inline-flex cursor-pointer items-center gap-2 rounded-none bg-[#9a3a22] px-5 py-2.5 text-sm font-extrabold text-[#e9dfc9] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#e9dfc9] focus-visible:outline-none"
              >
                <Film className="h-4 w-4" />
                <span>Mulai Ekspor MP4</span>
              </button>
            </div>
          </div>
        )}

        {status === 'exporting' && (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-2 text-[#251b13]">
                <Loader2 className="h-4 w-4 animate-spin text-[#9a3a22]" />
                <span>{progress.message}</span>
              </span>
              <span className="text-[#9a3a22] tabular-nums">{pct}%</span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#251b13]/12">
              <div
                className="h-full origin-left rounded-full transition-transform duration-150 ease-out"
                style={{
                  transform: `scaleX(${Math.max(0.02, progress.progress)})`,
                  background: '#9a3a22',
                }}
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleCancelOrClose}
                className="cursor-pointer rounded-none border border-[#251b13]/25 px-4 py-2 text-xs font-semibold text-[#251b13]/70 transition-colors hover:border-[#251b13]/55 hover:text-[#251b13] focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                Batalkan
              </button>
            </div>
          </div>
        )}

        {status === 'done' && result && (
          <div className="mt-5 space-y-4">
            <div className="overflow-hidden rounded-none border border-[#251b13]/40 bg-black">
              <video
                src={result.url}
                controls
                playsInline
                className={
                  result.height > result.width
                    ? 'mx-auto max-h-[420px] w-auto bg-black'
                    : 'aspect-video w-full bg-black'
                }
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9a3a22]">
              <span className="tabular-nums">
                {result.width}×{result.height} · {result.fps} FPS · {result.videoBitrateMbps} Mbps
                · {Math.round(result.durationSec)} detik · {fileSizeMb} MB
              </span>
              {result.usedFallbackAudio && (
                <span className="text-[#9a3a22]">
                  Sebagian narasi suara AI diganti efek suara karena batas kuota API
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStatus('idle')}
                className="cursor-pointer rounded-none border border-[#251b13]/25 px-4 py-2.5 text-sm font-semibold text-[#251b13]/70 transition-colors hover:border-[#251b13]/55 hover:text-[#251b13] focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                Ekspor Ulang
              </button>
              <button
                type="button"
                onClick={() => triggerDownload(result.url)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-none bg-[#9a3a22] px-5 py-2.5 text-sm font-extrabold text-[#e9dfc9] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#e9dfc9] focus-visible:outline-none"
              >
                <Download className="h-4 w-4" />
                <span>Unduh MP4</span>
              </button>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="mt-5 space-y-4">
            <p className="rounded-none border border-[#9a3a22]/40 bg-[#9a3a22]/10 p-3.5 text-sm text-[#9a3a22]">
              {errorMsg || 'Terjadi kesalahan saat membuat video MP4.'}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-none border border-[#251b13]/25 px-4 py-2.5 text-sm font-semibold text-[#251b13]/70 transition-colors hover:border-[#251b13]/55 hover:text-[#251b13]"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                className="cursor-pointer rounded-none bg-[#9a3a22] px-5 py-2.5 text-sm font-extrabold text-[#e9dfc9] transition-opacity hover:opacity-90"
              >
                Coba Lagi
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
