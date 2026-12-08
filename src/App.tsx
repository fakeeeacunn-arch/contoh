import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Film, Map as MapIcon, Pause, Play, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { AtmosphericBackdrop } from './components/AtmosphericBackdrop';
import { KendalMap } from './components/KendalMap';
import { Mp4ExportModal } from './components/Mp4ExportModal';
import { NarratorMascot } from './components/NarratorMascot';
import { PlateHMap } from './components/PlateHMap';
import { ERAS, Point } from './data/kendalData';
import {
  NarrationController,
  SentenceTiming,
  computeFallbackSentenceTimings,
  isNarratorMuted,
  playChime,
  prefetchAiNarration,
  setNarratorMuted,
  startAiNarration,
  startTimedSubtitlePlayback,
  stopAiAudio,
  warmUpAudio,
} from './utils/sound';

interface PausableTimer {
  id: number;
  fn: () => void;
  startedAt: number;
  remainingMs: number;
}

export default function App() {
  const [started, setStarted] = useState(false);
  const [eraIndex, setEraIndex] = useState(0);
  const [prevEraIndex, setPrevEraIndex] = useState(0);
  const [morphTriggerId, setMorphTriggerId] = useState(0);
  const [hasBoundaryMorph, setHasBoundaryMorph] = useState(false);
  const [showCallouts, setShowCallouts] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const [narrationProgress, setNarrationProgress] = useState(0);
  const [narrationAmplitude, setNarrationAmplitude] = useState(0);
  const [sentenceTimings, setSentenceTimings] = useState<SentenceTiming[]>(() =>
    computeFallbackSentenceTimings(ERAS[0].narration),
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const [clickControlEnabled, setClickControlEnabled] = useState(true);
  const [isMuted, setIsMuted] = useState(() => isNarratorMuted());
  const [isPaused, setIsPaused] = useState(false);
  const [replayNotice, setReplayNotice] = useState(false);
  const [mp4ModalOpen, setMp4ModalOpen] = useState(false);
  const [plateHOpen, setPlateHOpen] = useState(false);
  const [mapView, setMapView] = useState<{
    tx: number;
    ty: number;
    scale: number;
    width: number;
    height: number;
  }>({
    tx: 0,
    ty: 0,
    scale: 1,
    width: 1000,
    height: 700,
  });

  const singleClickTimerRef = useRef<number>(0);
  const replayToastTimerRef = useRef<number>(0);
  const plateHResumeRef = useRef(false);
  const runTokenRef = useRef(0);
  const eraIndexRef = useRef(0);
  const isPausedRef = useRef(false);

  const pausableTimersRef = useRef<PausableTimer[]>([]);
  const narrationControllerRef = useRef<NarrationController | null>(null);

  eraIndexRef.current = eraIndex;
  const currentEra = ERAS[eraIndex];
  const progressFraction = (eraIndex + 1) / ERAS.length;

  const cleanupChoreography = useCallback(() => {
    pausableTimersRef.current.forEach((t) => {
      if (t.id) window.clearTimeout(t.id);
    });
    pausableTimersRef.current = [];
    narrationControllerRef.current?.cancel();
    narrationControllerRef.current = null;
    stopAiAudio();
    setIsTalking(false);
    setNarrationAmplitude(0);
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const entry: PausableTimer = {
      id: 0,
      fn,
      startedAt: performance.now(),
      remainingMs: Math.max(0, ms),
    };

    const fire = () => {
      pausableTimersRef.current = pausableTimersRef.current.filter((t) => t !== entry);
      entry.fn();
    };

    if (!isPausedRef.current) {
      entry.id = window.setTimeout(fire, entry.remainingMs);
    }
    pausableTimersRef.current.push(entry);
    return entry.id;
  }, []);

  const pausePlayback = useCallback(() => {
    if (isPausedRef.current) return;
    isPausedRef.current = true;
    setIsPaused(true);

    const now = performance.now();
    pausableTimersRef.current.forEach((entry) => {
      if (entry.id) {
        window.clearTimeout(entry.id);
        entry.id = 0;
        entry.remainingMs = Math.max(0, entry.remainingMs - (now - entry.startedAt));
      }
    });

    narrationControllerRef.current?.pause();
    setIsTalking(false);
    setNarrationAmplitude(0);
  }, []);

  const resumePlayback = useCallback(() => {
    if (!isPausedRef.current) return;
    isPausedRef.current = false;
    setIsPaused(false);

    const now = performance.now();
    pausableTimersRef.current.forEach((entry) => {
      if (!entry.id) {
        entry.startedAt = now;
        entry.id = window.setTimeout(() => {
          pausableTimersRef.current = pausableTimersRef.current.filter((t) => t !== entry);
          entry.fn();
        }, entry.remainingMs);
      }
    });

    narrationControllerRef.current?.resume();
  }, []);

  const togglePause = useCallback(() => {
    if (isPausedRef.current) {
      resumePlayback();
    } else {
      pausePlayback();
    }
  }, [pausePlayback, resumePlayback]);

  const runEraChoreography = useCallback(
    (fromIdx: number, toIdx: number) => {
      const clampedTo = Math.max(0, Math.min(ERAS.length - 1, toIdx));
      const era = ERAS[clampedTo];

      runTokenRef.current += 1;
      const token = runTokenRef.current;

      isPausedRef.current = false;
      setIsPaused(false);
      cleanupChoreography();
      setAudioError(null);
      setPrevEraIndex(fromIdx);
      setEraIndex(clampedTo);
      setShowCallouts(false);
      setNarrationProgress(0);
      setNarrationAmplitude(0);
      setSentenceTimings(computeFallbackSentenceTimings(era.narration));

      // Prefetch next era AI audio immediately in background for seamless transition
      if (clampedTo + 1 < ERAS.length) {
        prefetchAiNarration(ERAS[clampedTo + 1].narration);
      }

      const boundaryChanges = fromIdx !== clampedTo;
      setHasBoundaryMorph(boundaryChanges);
      setMorphTriggerId(0);

      // Phase 1: Camera focuses first (0ms -> 680ms)
      const focusDelayMs = 680;
      // Phase 2: Organic ~1.55s Bezier morph starts at 680ms; AI narration enters smoothly at 880ms
      const narrationDelayMs = boundaryChanges ? 880 : 650;

      scheduleTimeout(() => {
        if (runTokenRef.current !== token) return;

        if (era.id === '1976') playChime('transfer');
        else if (era.id === 'now') playChime('finale');
        else if (clampedTo > 0) playChime('split');
        else playChime('start');

        if (!boundaryChanges) {
          setShowCallouts(true);
          return;
        }

        // Trigger isolated 60 FPS rAF Bezier morph inside KendalMap
        setMorphTriggerId((id) => id + 1);
      }, focusDelayMs);

      // Phase 3: Human-like Gemini AI TTS narration with real-time amplitude & breath-pause sync
      scheduleTimeout(() => {
        if (runTokenRef.current !== token) return;

        narrationControllerRef.current = startAiNarration(era.narration, {
          onStart: () => {
            if (runTokenRef.current !== token) return;
            if (!isPausedRef.current) setIsTalking(true);
          },
          onTimingsReady: (timings) => {
            if (runTokenRef.current !== token) return;
            setSentenceTimings(timings);
          },
          onProgress: (pct, amp) => {
            if (runTokenRef.current !== token) return;
            setNarrationProgress(pct);
            setNarrationAmplitude(isPausedRef.current ? 0 : amp);
          },
          onComplete: () => {
            if (runTokenRef.current !== token) return;
            setIsTalking(false);
            setNarrationAmplitude(0);
            setNarrationProgress(1);

            if (clampedTo < ERAS.length - 1) {
              scheduleTimeout(() => {
                if (runTokenRef.current !== token) return;
                runEraChoreography(clampedTo, clampedTo + 1);
              }, 950);
            }
          },
          onError: (msg) => {
            if (runTokenRef.current !== token) return;
            setAudioError(msg);
            narrationControllerRef.current = startTimedSubtitlePlayback(era.narration, {
              onStart: () => {
                if (runTokenRef.current !== token) return;
                if (!isPausedRef.current) setIsTalking(true);
              },
              onTimingsReady: (timings) => {
                if (runTokenRef.current !== token) return;
                setSentenceTimings(timings);
              },
              onProgress: (pct, amp) => {
                if (runTokenRef.current !== token) return;
                setNarrationProgress(pct);
                setNarrationAmplitude(isPausedRef.current ? 0 : amp);
              },
              onComplete: () => {
                if (runTokenRef.current !== token) return;
                setIsTalking(false);
                setNarrationAmplitude(0);
                setNarrationProgress(1);

                if (clampedTo < ERAS.length - 1) {
                  scheduleTimeout(() => {
                    if (runTokenRef.current !== token) return;
                    runEraChoreography(clampedTo, clampedTo + 1);
                  }, 950);
                }
              },
            });
            if (isPausedRef.current) {
              narrationControllerRef.current.pause();
            }
          },
        });
      }, narrationDelayMs);
    },
    [cleanupChoreography, scheduleTimeout],
  );

  const handleStart = () => {
    warmUpAudio();
    setStarted(true);
    runEraChoreography(0, 0);
  };

  const handleReplay = useCallback(() => {
    warmUpAudio();
    setReplayNotice(true);
    if (replayToastTimerRef.current) {
      window.clearTimeout(replayToastTimerRef.current);
    }
    replayToastTimerRef.current = window.setTimeout(() => {
      setReplayNotice(false);
      replayToastTimerRef.current = 0;
    }, 1350);
    runEraChoreography(0, 0);
  }, [runEraChoreography]);

  const handleStageClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (!started || mp4ModalOpen || plateHOpen) return;
      if (e.detail >= 2) {
        if (singleClickTimerRef.current) {
          window.clearTimeout(singleClickTimerRef.current);
          singleClickTimerRef.current = 0;
        }
        return;
      }

      if (!clickControlEnabled) return;

      if (singleClickTimerRef.current) {
        window.clearTimeout(singleClickTimerRef.current);
      }
      singleClickTimerRef.current = window.setTimeout(() => {
        singleClickTimerRef.current = 0;
        togglePause();
      }, 230);
    },
    [started, mp4ModalOpen, plateHOpen, clickControlEnabled, togglePause],
  );

  const handleStageDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (!started || plateHOpen || !clickControlEnabled) return;
      if (singleClickTimerRef.current) {
        window.clearTimeout(singleClickTimerRef.current);
        singleClickTimerRef.current = 0;
      }
      e.preventDefault();
      handleReplay();
    },
    [started, plateHOpen, clickControlEnabled, handleReplay],
  );

  const handleToggleMute = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    warmUpAudio();
    setIsMuted((prev) => {
      const next = !prev;
      setNarratorMuted(next);
      return next;
    });
  }, []);

  const handleOpenPlateH = useCallback(() => {
    if (started && !isPausedRef.current) {
      pausePlayback();
      plateHResumeRef.current = true;
    } else {
      plateHResumeRef.current = false;
    }
    setPlateHOpen(true);
  }, [pausePlayback, started]);

  const handleClosePlateH = useCallback(() => {
    setPlateHOpen(false);
    if (plateHResumeRef.current) {
      plateHResumeRef.current = false;
      resumePlayback();
    }
  }, [resumePlayback]);

  const handleMorphMilestone = useCallback(() => {
    setShowCallouts(true);
  }, []);

  const handleComputedTransform = useCallback(
    (next: { tx: number; ty: number; scale: number; width: number; height: number }) => {
      setMapView(next);
    },
    [],
  );

  // Prefetch the very first era's AI voice on mount and clean up timers on unmount
  useEffect(() => {
    prefetchAiNarration(ERAS[0].narration);
    return () => {
      if (singleClickTimerRef.current) {
        window.clearTimeout(singleClickTimerRef.current);
      }
      if (replayToastTimerRef.current) {
        window.clearTimeout(replayToastTimerRef.current);
      }
      cleanupChoreography();
    };
  }, [cleanupChoreography]);

  const { activeSentenceIndex, activeSentence, localProgress, activeWordLimit } = useMemo(() => {
    if (sentenceTimings.length === 0) {
      return {
        activeSentenceIndex: 0,
        activeSentence: {
          text: currentEra.narration,
          words: currentEra.narration.split(' '),
          startRatio: 0,
          endRatio: 1,
        },
        localProgress: narrationProgress,
        activeWordLimit: 0,
      };
    }

    let idx = sentenceTimings.findIndex(
      (s, i) =>
        narrationProgress >= s.startRatio &&
        (narrationProgress < s.endRatio || i === sentenceTimings.length - 1),
    );
    if (idx === -1) {
      idx = narrationProgress >= 1 ? sentenceTimings.length - 1 : 0;
    }

    const sentence = sentenceTimings[idx];
    const span = Math.max(0.001, sentence.endRatio - sentence.startRatio);
    const local =
      narrationProgress <= 0
        ? 0
        : narrationProgress >= 1
          ? 1
          : Math.min(1, Math.max(0, (narrationProgress - sentence.startRatio) / span));

    const limit =
      local <= 0
        ? 0
        : local >= 1
          ? sentence.words.length
          : Math.max(1, Math.ceil(local * sentence.words.length));

    return {
      activeSentenceIndex: idx,
      activeSentence: sentence,
      localProgress: local,
      activeWordLimit: limit,
    };
  }, [currentEra.narration, narrationProgress, sentenceTimings]);

  // Active target coordinate on the 1000x720 map for Joni + glowing spotlight ring
  const activeTargetPoint: Point | null = useMemo(() => {
    if (!started) return null;
    const targets = currentEra.sentenceTargets;
    if (!targets || targets.length === 0) {
      return [currentEra.focus.cx, currentEra.focus.cy];
    }
    const entry = targets[Math.min(activeSentenceIndex, targets.length - 1)];
    if (entry.midPoint && localProgress >= 0.48) {
      return entry.midPoint;
    }
    return entry.point;
  }, [started, currentEra, activeSentenceIndex, localProgress]);

  // Project target point to screen coords, place Joni nearby, and look directly at the active district
  const mascotPlacement = useMemo(() => {
    if (!started || !activeTargetPoint) {
      return {
        x: mapView.width * 0.5,
        y: mapView.height * 0.34,
        angle: 0,
        lookX: 0,
        lookY: 0,
      };
    }

    const targetScreenX = activeTargetPoint[0] * mapView.scale + mapView.tx;
    const targetScreenY = activeTargetPoint[1] * mapView.scale + mapView.ty;

    // On desktop Joni waits in the empty footer margin so he never covers a
    // district label or an annotation box. Small screens keep the roaming
    // placement, where there is no free margin to stand in.
    if (mapView.width >= 900) {
      const pinnedX = 76;
      const pinnedY = mapView.height - 82;
      const dx = targetScreenX - pinnedX;
      const dy = targetScreenY - pinnedY;
      const dist = Math.hypot(dx, dy);
      const intensity = Math.min(1, dist / 220);
      return {
        x: pinnedX,
        y: pinnedY,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        lookX: dist > 1 ? (dx / dist) * intensity : 0,
        lookY: dist > 1 ? (dy / dist) * intensity : 0,
      };
    }

    const placeLeft = targetScreenX > mapView.width * 0.46;
    const placeAbove = targetScreenY > mapView.height * 0.44;
    const offsetX = placeLeft ? -96 : 96;
    const offsetY = placeAbove ? -76 : 72;

    const rawX = targetScreenX + offsetX;
    const rawY = targetScreenY + offsetY;

    const minY = mapView.width < 640 ? 152 : 138;
    const maxY = Math.max(minY + 40, mapView.height - 182);
    const maxRight = mapView.width - 58;
    const clampedX = Math.max(58, Math.min(maxRight, rawX));
    const clampedY = Math.max(minY, Math.min(maxY, rawY));

    const dx = targetScreenX - clampedX;
    const dy = targetScreenY - clampedY;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const dist = Math.hypot(dx, dy);
    const intensity = Math.min(1, dist / 120);
    const lookX = dist > 1 ? (dx / dist) * intensity : 0;
    const lookY = dist > 1 ? (dy / dist) * intensity : 0;

    return { x: clampedX, y: clampedY, angle, lookX, lookY };
  }, [started, activeTargetPoint, mapView]);

  return (
    <main
      onClick={handleStageClick}
      onDoubleClick={handleStageDoubleClick}
      className="paper-backdrop relative h-full w-full overflow-hidden text-[#251b13]"
    >
      {/* Top hairline progress bar */}
      <div className="pointer-events-none absolute top-0 right-0 left-0 z-30 h-[3px] bg-[#251b13]/10">
        <div
          className="h-full origin-left transition-transform duration-700 ease-out"
          style={{
            transform: `scaleX(${progressFraction})`,
            background: '#9a3a22',
          }}
        />
      </div>

      {/* Laid-paper striation & map canvas */}
      <div className="paper-grain pointer-events-none absolute inset-0 opacity-70" />
      <div className="relative h-full w-full">
        <KendalMap
          era={currentEra}
          eraIndex={eraIndex}
          prevEraIndex={prevEraIndex}
          morphTriggerId={morphTriggerId}
          hasBoundaryMorph={hasBoundaryMorph}
          paused={isPaused}
          showCallouts={showCallouts}
          activeTargetPoint={activeTargetPoint}
          onComputedTransform={handleComputedTransform}
          onMorphMilestone={handleMorphMilestone}
        />
      </div>

      {/* Layered bottom sea waves & classic cartographic compass rose */}
      <AtmosphericBackdrop />

      <div className="map-vignette pointer-events-none absolute inset-0 z-10" />

      {/* Floating Map-Roaming Joni pointing & looking toward active district or user cursor */}
      {started && (
        <div
          className="pointer-events-none absolute top-0 left-0 z-30 will-change-transform"
          style={{
            transform: `translate3d(${mascotPlacement.x.toFixed(1)}px, ${mascotPlacement.y.toFixed(1)}px, 0) translate(-50%, -50%)`,
            transition: 'transform 0.95s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <NarratorMascot
            visible={started}
            talking={isTalking}
            amplitude={narrationAmplitude}
            pointingAngle={mascotPlacement.angle}
            lookX={mascotPlacement.lookX}
            lookY={mascotPlacement.lookY}
          />
        </div>
      )}

      {/* Top-Left Editorial Header (zero buttons) */}
      <header className="pointer-events-none absolute top-5 right-20 left-5 z-20 sm:top-6 sm:right-28 sm:left-7">
        <div
          className="pointer-events-none absolute -top-6 -right-8 -left-7 h-[200px]"
          style={{
            background:
              'linear-gradient(180deg, rgba(233,223,201,0.94) 0%, rgba(233,223,201,0.78) 55%, rgba(233,223,201,0) 100%)',
          }}
        />
        <div key={currentEra.id} className="relative max-w-xl transition-opacity duration-500">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] uppercase text-[#251b13]/60">
            <span>Geografi</span>
            <span aria-hidden="true">·</span>
            <span>Kabupaten Kendal</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#9a3a22] tabular-nums">{currentEra.badge}</span>
          </div>

          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#251b13] sm:text-5xl">
              {currentEra.year}
            </h1>
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#251b13]/60 tabular-nums sm:text-xs">
              {currentEra.districtCount} Kecamatan Aktif
            </span>
          </div>

          <p className="mt-1 max-w-lg text-sm leading-relaxed text-[#251b13]/80 sm:text-[15px]">
            {currentEra.subtitle}
          </p>

          {started && (
            <div className="pointer-events-auto mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !clickControlEnabled;
                  setClickControlEnabled(next);
                  if (!next && isPausedRef.current) {
                    resumePlayback();
                  }
                }}
                onDoubleClick={(e) => e.stopPropagation()}
                aria-pressed={clickControlEnabled}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-none border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                  clickControlEnabled
                    ? 'border-[#251b13]/55 bg-[#e9dfc9]/85 text-[#251b13] hover:border-[#9a3a22] hover:text-[#9a3a22]'
                    : 'border-[#251b13]/25 bg-[#e9dfc9]/45 text-[#251b13]/55 hover:border-[#251b13]/50 hover:text-[#251b13]'
                }`}
              >
                {clickControlEnabled ? (
                  <Pause className="h-3 w-3 text-[#9a3a22]" />
                ) : (
                  <Play className="h-3 w-3 text-[#251b13]/50" />
                )}
                <span>
                  {clickControlEnabled ? 'Klik layar: 1x Jeda · 2x Ulang' : 'Kontrol klik layar: Nonaktif'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                onDoubleClick={(e) => e.stopPropagation()}
                aria-pressed={isMuted}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-none border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none ${
                  !isMuted
                    ? 'border-[#251b13]/55 bg-[#e9dfc9]/85 text-[#251b13] hover:border-[#9a3a22] hover:text-[#9a3a22]'
                    : 'border-[#251b13]/25 bg-[#e9dfc9]/45 text-[#251b13]/55 hover:border-[#251b13]/50 hover:text-[#251b13]'
                }`}
              >
                {isMuted ? (
                  <VolumeX className="h-3 w-3 text-[#251b13]/50" />
                ) : (
                  <Volume2 className="h-3 w-3 text-[#5f7a74]" />
                )}
                <span>{isMuted ? 'Suara Joni: Bisu' : 'Suara Joni: Aktif'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenPlateH();
                }}
                onDoubleClick={(e) => e.stopPropagation()}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-none border border-[#251b13]/55 bg-[#e9dfc9]/85 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-[#251b13] transition-colors hover:border-[#9a3a22] hover:text-[#9a3a22] focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                <MapIcon className="h-3 w-3 text-[#9a3a22]" />
                <span>Peta Plat H</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isPausedRef.current) {
                    pausePlayback();
                  }
                  setMp4ModalOpen(true);
                }}
                onDoubleClick={(e) => e.stopPropagation()}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-none border border-[#9a3a22] bg-[#e9dfc9]/85 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-[#9a3a22] transition-colors hover:bg-[#9a3a22]/10 focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                <Film className="h-3 w-3" />
                <span>Unduh MP4</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Paused Overlay Indicator */}
      {started && isPaused && (
        <div className="pointer-events-none absolute inset-0 z-[25] flex items-center justify-center">
          <div className="border border-[#251b13]/35 bg-[#e9dfc9]/95 px-5 py-3 text-center shadow-[0_10px_30px_rgba(37,27,19,0.18)]">
            <div className="mx-auto mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#9a3a22]/12 text-[#9a3a22]">
              <Pause className="h-4 w-4" />
            </div>
            <p className="font-display text-sm font-bold text-[#251b13]">Dijeda</p>
            <p className="mt-0.5 text-[11px] font-medium text-[#251b13]/60">
              Klik 1x untuk lanjut · Klik 2x untuk ulang
            </p>
          </div>
        </div>
      )}

      {/* Brief Replay Feedback Toast */}
      {started && replayNotice && (
        <div className="pointer-events-none absolute top-5 left-1/2 z-30 -translate-x-1/2">
          <div className="inline-flex items-center gap-1.5 border border-[#251b13]/40 border-l-4 border-l-[#9a3a22] bg-[#e9dfc9] px-3 py-1.5 text-xs font-semibold text-[#251b13] shadow-[0_2px_0_rgba(37,27,19,0.14)]">
            <RotateCcw className="h-3.5 w-3.5 text-[#9a3a22]" />
            <span>Mengulang dari awal</span>
          </div>
        </div>
      )}

      {/* Bottom Cinematic Sentence-by-Sentence Subtitle Scrim */}
      <footer className="subtitle-scrim pointer-events-none absolute right-0 bottom-0 left-0 z-20 px-5 pt-20 pb-6 sm:px-8 sm:pb-8">
        <div className="mx-auto max-w-3xl text-center sm:text-left">
          {audioError && (
            <div className="mb-1.5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-[#9a3a22]/85 sm:justify-start">
              <span>Subtitle otomatis aktif · {audioError}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  warmUpAudio();
                  if (isMuted) {
                    setIsMuted(false);
                    setNarratorMuted(false);
                  }
                  runEraChoreography(eraIndex, eraIndex);
                }}
                onDoubleClick={(e) => e.stopPropagation()}
                className="pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-none border border-[#9a3a22]/40 bg-transparent px-2 py-0.5 text-[10px] font-bold text-[#9a3a22] transition-colors hover:bg-[#9a3a22]/10 focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                <span>Coba ulang suara</span>
              </button>
            </div>
          )}

          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9a3a22]">
            Joni · Pemandu Wisata
          </p>

          <p
            key={`${currentEra.id}-sentence-${activeSentenceIndex}`}
            className="animate-sentence-reveal m-0 text-base leading-relaxed font-semibold tracking-[-0.01em] text-balance sm:text-[21px] sm:leading-[1.55]"
          >
            {activeSentence.words.map((word, idx) => {
              const spoken = idx < activeWordLimit;
              const isCurrentWord = idx === activeWordLimit - 1 && isTalking;
              return (
                <span
                  key={`${currentEra.id}-${activeSentenceIndex}-w-${idx}`}
                  className={`transition-colors duration-200 ${
                    isCurrentWord
                      ? 'text-[#9a3a22]'
                      : spoken
                        ? 'text-[#251b13]'
                        : 'text-[#251b13]/45'
                  }`}
                >
                  {word}
                  {idx < activeSentence.words.length - 1 ? ' ' : ''}
                </span>
              );
            })}
          </p>

          {/* Segmented sentence progress hairlines */}
          <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
            {sentenceTimings.map((seg, sIdx) => {
              const fill =
                sIdx < activeSentenceIndex
                  ? 1
                  : sIdx === activeSentenceIndex
                    ? localProgress
                    : 0;
              return (
                <div
                  key={`${currentEra.id}-seg-${seg.startRatio}-${sIdx}`}
                  className="h-[2px] flex-1 overflow-hidden bg-[#251b13]/15"
                >
                  <div
                    className="h-full origin-left bg-[#9a3a22] transition-transform duration-100 ease-linear"
                    style={{ transform: `scaleX(${fill})` }}
                  />
                </div>
              );
            })}
          </div>

          <p className="mt-2 text-[9px] font-medium tracking-[0.08em] text-[#251b13]/40">
            Batas administrasi: BPS 2020 via OCHA COD-AB · CC BY 3.0 IGO
          </p>
        </div>
      </footer>

      {/* Single-Tap Intro Curtain featuring Joni's short self-introduction */}
      {!started && (
        <div
          role="button"
          tabIndex={0}
          onClick={handleStart}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleStart();
            }
          }}
          className="paper-backdrop absolute inset-0 z-40 flex cursor-pointer items-center justify-center p-6 focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
        >
          <div className="w-full max-w-md text-center">
            <div className="mx-auto mb-3 flex justify-center">
              <NarratorMascot
                visible={true}
                talking={false}
                amplitude={0}
                lookX={mascotPlacement.lookX}
                lookY={mascotPlacement.lookY}
                size="lg"
              />
            </div>
            <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
              Atlas Sejarah Interaktif
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#251b13] sm:text-4xl">
              Petualangan Peta Kendal
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#251b13]/80 sm:text-base">
              Halo, aku <span className="font-bold text-[#9a3a22]">Joni</span>! Pemandu wisata asal
              Kendal yang siap mengajakmu menelusuri sejarah pemekaran wilayah, dari Tugu &amp; Mijen
              sebelum 1976 serta Sukorejo bersama Pageruyung hingga genap 20 kecamatan masa kini.
            </p>

            <p className="mt-7 inline-block border-b border-[#9a3a22]/60 pb-1 text-sm font-bold tracking-wide text-[#9a3a22] transition-opacity hover:opacity-85">
              Ketuk di mana saja untuk memulai
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMp4ModalOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-none border border-[#9a3a22] bg-[#e9dfc9]/85 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-[#9a3a22] transition-colors hover:bg-[#9a3a22]/10 focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                <Film className="h-3.5 w-3.5" />
                <span>Ekspor Video MP4</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenPlateH();
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-none border border-[#251b13]/45 bg-[#e9dfc9]/85 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-[#251b13] transition-colors hover:border-[#9a3a22] hover:text-[#9a3a22] focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>Lihat Peta Plat H</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <Mp4ExportModal open={mp4ModalOpen} onClose={() => setMp4ModalOpen(false)} />
      <PlateHMap open={plateHOpen} onClose={handleClosePlateH} />
    </main>
  );
}
