import {
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PLATE_H_REGIONS, PlateHRegion, PlateHRegionId } from '../data/plateHGeo';
import { PlateHSheet } from './PlateHSheet';

const kindLabel = (region: PlateHRegion) =>
  region.kind === 'Kota' ? 'Kota' : 'Kabupaten';

const scrollToMap = () => {
  document
    .getElementById('lembar')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const TOUR: PlateHRegionId[] = [
  'semarang-kota',
  'salatiga',
  'semarang-kab',
  'kendal',
  'demak',
  'grobogan',
];

const TOUR_HOLD_MS = 3400;

const regionById = (id: PlateHRegionId) =>
  PLATE_H_REGIONS.find((region) => region.id === id)!;

const regionNote = (region: PlateHRegion) =>
  region.formerLetter
    ? 'Dulu berplat H, kini wilayah K dengan seri K-F, K-J, K-P, dan K-Z.'
    : `Kode H-${region.letter}. Seri lain dalam deret: ${region.series.join(', ')}.`;

export function PlateHPage() {
  const [activeId, setActiveId] = useState<PlateHRegionId | null>(null);
  const [tourIndex, setTourIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tourStarted, setTourStarted] = useState(false);

  const activeRegion = activeId ? regionById(activeId) : null;

  const startTour = () => {
    setTourIndex(0);
    setActiveId(TOUR[0]);
    setTourStarted(true);
    setPlaying(true);
    scrollToMap();
  };

  const toggleTour = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (!tourStarted || tourIndex >= TOUR.length - 1) {
      startTour();
      return;
    }
    setPlaying(true);
    scrollToMap();
  };

  const selectRegion = (id: PlateHRegionId, scroll = true) => {
    setPlaying(false);
    setTourStarted(true);
    const index = TOUR.indexOf(id);
    if (index >= 0) setTourIndex(index);
    setActiveId(id);
    if (scroll) scrollToMap();
  };

  useEffect(() => {
    if (!playing) return;
    const last = tourIndex >= TOUR.length - 1;
    const timer = window.setTimeout(
      () => {
        if (last) {
          setPlaying(false);
          return;
        }
        const next = tourIndex + 1;
        setTourIndex(next);
        setActiveId(TOUR[next]);
      },
      last ? TOUR_HOLD_MS + 900 : TOUR_HOLD_MS,
    );
    return () => window.clearTimeout(timer);
  }, [playing, tourIndex]);

  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) return;

    if (!('IntersectionObserver' in window)) {
      nodes.forEach((node) => node.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const tourLabel = playing
    ? 'Jeda tur'
    : !tourStarted || tourIndex >= TOUR.length - 1
      ? 'Putar tur'
      : 'Lanjutkan tur';

  return (
    <div className="paper-backdrop relative h-dvh w-full overflow-y-auto">
      <div className="paper-grain pointer-events-none fixed inset-0 z-0 opacity-70" />

      <header className="sticky top-0 z-40 border-b border-[#251b13]/20 bg-[#e9dfc9]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <a href="#atas" className="group flex items-center gap-3">
            <span className="flex h-9 w-11 items-center justify-center border border-[#251b13]/50 bg-[#f1e8d4] font-display text-lg font-bold transition-colors group-hover:border-[#9a3a22] group-hover:text-[#9a3a22]">
              H
            </span>
            <span className="leading-tight">
              <span className="block text-[9px] font-bold tracking-[0.22em] text-[#251b13]/55 uppercase">
                Atlas kode wilayah
              </span>
              <span className="font-display block text-sm font-bold">Plat H</span>
            </span>
          </a>

          <nav className="hidden items-center gap-5 text-[10px] font-bold tracking-[0.16em] text-[#251b13]/60 uppercase sm:flex">
            <a className="transition-colors hover:text-[#9a3a22]" href="#peta">
              Peta
            </a>
            <a className="transition-colors hover:text-[#9a3a22]" href="#wilayah">
              Wilayah
            </a>
            <a className="transition-colors hover:text-[#9a3a22]" href="#grobogan">
              Grobogan
            </a>
            <a className="transition-colors hover:text-[#9a3a22]" href="#baca">
              Membaca
            </a>
          </nav>

          <span className="text-[10px] font-bold tracking-[0.14em] text-[#251b13]/45 uppercase sm:hidden">
            Kedungsepur
          </span>
        </div>
      </header>

      <main className="relative z-10">
        <section id="atas" className="scroll-mt-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-10 pb-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.12fr_0.88fr] lg:items-center lg:gap-14">
            <div data-reveal style={{ transitionDelay: '40ms' }}>
              <div className="flex items-center gap-3">
                <span className="h-px w-8 bg-[#9a3a22]" />
                <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
                  Kode registrasi kendaraan · Jawa Tengah
                </p>
              </div>

              <h1 className="font-display mt-4 text-6xl leading-[0.95] font-bold tracking-tight sm:text-8xl">
                Plat <span className="text-[#9a3a22]">H</span>
              </h1>

              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#251b13]/80 sm:text-lg">
                Huruf H menandai bekas Karesidenan Semarang, wilayah yang kini disebut
                Kedungsepur. Lima daerah masih memakainya. Grobogan sudah pindah ke K.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                <a
                  href="#peta"
                  className="inline-flex cursor-pointer items-center gap-2 border border-[#9a3a22] bg-[#e9dfc9]/85 px-4 py-2.5 text-[11px] font-bold tracking-wide text-[#9a3a22] uppercase transition-colors hover:bg-[#9a3a22]/10"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Lihat peta
                </a>
                <a
                  href="#grobogan"
                  className="inline-flex cursor-pointer items-center gap-2 border border-[#251b13]/40 bg-[#e9dfc9]/60 px-4 py-2.5 text-[11px] font-bold tracking-wide text-[#251b13] uppercase transition-colors hover:border-[#251b13]/70"
                >
                  Kenapa Grobogan pindah
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>

              <dl className="mt-9 grid max-w-lg grid-cols-3 border-y border-[#251b13]/25">
                <div className="border-r border-[#251b13]/20 py-3 pr-3">
                  <dt className="text-[9px] font-bold tracking-[0.14em] text-[#251b13]/50 uppercase">
                    Wilayah
                  </dt>
                  <dd className="font-display mt-0.5 text-2xl font-bold">6</dd>
                </div>
                <div className="border-r border-[#251b13]/20 px-3 py-3">
                  <dt className="text-[9px] font-bold tracking-[0.14em] text-[#251b13]/50 uppercase">
                    Berplat H
                  </dt>
                  <dd className="font-display mt-0.5 text-2xl font-bold">5</dd>
                </div>
                <div className="py-3 pl-3">
                  <dt className="text-[9px] font-bold tracking-[0.14em] text-[#251b13]/50 uppercase">
                    Pindah ke K
                  </dt>
                  <dd className="font-display mt-0.5 text-2xl font-bold">1</dd>
                </div>
              </dl>
            </div>

            <figure
              data-reveal
              style={{ transitionDelay: '180ms' }}
              className="relative border border-[#251b13]/40 bg-[#f1e8d4] p-5 shadow-[0_16px_40px_rgba(37,27,19,0.12)] sm:p-6"
            >
              <div className="flex items-center justify-between text-[9px] font-bold tracking-[0.18em] text-[#251b13]/50 uppercase">
                <span>Contoh plat</span>
                <span>Kendal</span>
              </div>

              <div className="relative mt-4 overflow-hidden border-y border-[#251b13]/25 py-7 text-center">
                <p className="font-display text-4xl font-bold tracking-[0.16em] sm:text-5xl">
                  H 1234 D
                </p>
                <span className="plate-scan pointer-events-none absolute inset-y-0 left-0 w-1/5 bg-gradient-to-r from-transparent via-[#9a3a22]/8 to-transparent" />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-[9px] font-bold tracking-[0.08em] text-[#251b13]/55 uppercase">
                <span>Kode wilayah</span>
                <span className="text-center">Nomor</span>
                <span className="text-right">Huruf wilayah</span>
              </div>

              <figcaption className="mt-5 text-[11px] leading-relaxed text-[#251b13]/65">
                Huruf D di belakang menunjuk Kabupaten Kendal. Huruf H di depan menunjuk
                wilayah registrasi, bukan singkatan nama daerah.
              </figcaption>

              <span className="absolute top-2 left-2 h-2 w-2 border-t border-l border-[#251b13]/30" />
              <span className="absolute top-2 right-2 h-2 w-2 border-t border-r border-[#251b13]/30" />
              <span className="absolute bottom-2 left-2 h-2 w-2 border-b border-l border-[#251b13]/30" />
              <span className="absolute right-2 bottom-2 h-2 w-2 border-r border-b border-[#251b13]/30" />
            </figure>
          </div>
        </section>

        <section id="peta" className="scroll-mt-20 border-y border-[#251b13]/20 bg-[#f1e8d4]/55">
          <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-14">
            <div data-reveal style={{ transitionDelay: '40ms' }} className="flex flex-wrap items-end justify-between gap-5">
              <div>
                <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
                  Peta
                </p>
                <h2 className="font-display mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                  Kedungsepur dalam satu lembar
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#251b13]/70">
                  Batas resmi BPS 2020. Lima wilayah digambar utuh karena masih berplat H.
                  Grobogan digambar putus-putus karena kini berplat K.
                </p>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-2 text-[9px] font-bold tracking-[0.08em] text-[#251b13]/60 uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-5 border border-[#251b13]/60 bg-[#d7c7a8]" />
                  Berplat H
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-5 border border-dashed border-[#251b13]/60 bg-[#efe5cf]" />
                  Dulu H, kini K
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-5 border border-[#9a3a22] bg-[#9a3a22]/10" />
                  Kendal, contoh H-D
                </span>
              </div>
            </div>

            <p className="mt-5 text-[9px] text-[#251b13]/55 sm:hidden">
              Geser peta ke samping untuk melihat semua wilayah.
            </p>

            <div
              data-reveal
              style={{ transitionDelay: '110ms' }}
              className="sticky top-[59px] z-30 mt-2 border border-[#251b13]/30 bg-[#f1e8d4]/95 shadow-[0_6px_18px_rgba(37,27,19,0.08)] backdrop-blur-sm sm:mt-6"
            >
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <button
                  type="button"
                  onClick={toggleTour}
                  className="inline-flex cursor-pointer items-center gap-2 border border-[#9a3a22] bg-[#e9dfc9]/85 px-3 py-2 text-[10px] font-bold tracking-[0.08em] text-[#9a3a22] uppercase transition-colors hover:bg-[#9a3a22]/10"
                >
                  {playing ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {tourLabel}
                </button>

                <button
                  type="button"
                  onClick={startTour}
                  aria-label="Ulang tur dari awal"
                  title="Ulang tur dari awal"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#251b13]/35 text-[#251b13]/65 transition-colors hover:border-[#251b13]/70 hover:text-[#251b13]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>

                <span className="hidden h-5 w-px bg-[#251b13]/20 sm:block" />

                <div className="flex flex-wrap items-center gap-1">
                  {TOUR.map((id) => {
                    const region = regionById(id);
                    const current = activeId === id;
                    return (
                      <button
                        key={`step-${id}`}
                        type="button"
                        onClick={() => selectRegion(id)}
                        aria-pressed={current}
                        title={region.name}
                        className={`h-7 w-7 cursor-pointer border text-[10px] font-bold transition-colors ${
                          current
                            ? 'border-[#9a3a22] bg-[#9a3a22]/10 text-[#9a3a22]'
                            : 'border-[#251b13]/30 text-[#251b13]/60 hover:border-[#251b13]/70 hover:text-[#251b13]'
                        }`}
                      >
                        {region.letter}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setActiveId(null);
                  }}
                  className="ml-auto cursor-pointer border border-transparent px-2 py-1 text-[9px] font-bold tracking-[0.1em] text-[#251b13]/55 uppercase transition-colors hover:border-[#251b13]/30 hover:text-[#251b13]"
                >
                  Semua wilayah
                </button>
              </div>

              <div className="h-[2px] bg-[#251b13]/10">
                <div
                  className="h-full bg-[#9a3a22] transition-[width] duration-700 ease-out"
                  style={{
                    width: `${tourStarted ? ((tourIndex + 1) / TOUR.length) * 100 : 0}%`,
                  }}
                />
              </div>

              <div
                className="flex min-h-[58px] items-center gap-3 border-t border-[#251b13]/25 bg-[#e9dfc9] px-3 py-2"
                aria-live="polite"
              >
              {activeRegion ? (
                <>
                  <span
                    className={`flex h-11 w-14 shrink-0 items-center justify-center border ${
                      activeRegion.id === 'kendal'
                        ? 'border-[#9a3a22]'
                        : 'border-[#251b13]/40'
                    }`}
                  >
                    {activeRegion.formerLetter ? (
                      <span className="font-display text-2xl leading-none font-bold text-[#251b13]/80">
                        {activeRegion.letter}
                      </span>
                    ) : (
                      <>
                        <span
                          className={`text-[9px] font-bold ${
                            activeRegion.id === 'kendal'
                              ? 'text-[#9a3a22]/75'
                              : 'text-[#251b13]/55'
                          }`}
                        >
                          H
                        </span>
                        <span
                          className={`font-display ml-1 text-2xl leading-none font-bold ${
                            activeRegion.id === 'kendal'
                              ? 'text-[#9a3a22]'
                              : 'text-[#251b13]'
                          }`}
                        >
                          {activeRegion.letter}
                        </span>
                      </>
                    )}
                  </span>

                  <div className="min-w-0">
                    <p className="font-display text-sm leading-tight font-bold">
                      {activeRegion.name}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-snug text-[#251b13]/60">
                      {regionNote(activeRegion)}
                    </p>
                  </div>

                  <span className="ml-auto hidden shrink-0 text-[9px] font-bold tracking-[0.12em] text-[#251b13]/45 uppercase sm:block">
                    {tourStarted
                      ? `${tourIndex + 1} / ${TOUR.length}`
                      : 'Disorot'}
                  </span>
                </>
              ) : (
                <>
                  <span className="font-display flex h-11 w-14 shrink-0 items-center justify-center border border-[#251b13]/35 text-lg font-bold">
                    6
                  </span>
                  <div>
                    <p className="font-display text-sm leading-tight font-bold">
                      Seluruh Kedungsepur
                    </p>
                    <p className="mt-0.5 text-[10px] leading-snug text-[#251b13]/60">
                      Enam wilayah, lima berplat H. Pilih wilayah atau putar tur.
                    </p>
                  </div>
                </>
              )}
            </div>
            </div>

            <div
              id="lembar"
              data-reveal
              className="mt-3 scroll-mt-[196px] border border-[#251b13]/30 bg-[#e9dfc9] shadow-[0_14px_36px_rgba(37,27,19,0.1)] sm:scroll-mt-[186px]"
            >
              <PlateHSheet
                activeId={activeId}
                focusId={activeId}
                onSelect={(id) => selectRegion(id, false)}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[9px] text-[#251b13]/55">
              <span>
                Sumber batas: BPS 2020 via OCHA COD-AB, CC BY 3.0 IGO. Digambar dari
                @nusawilayah/geo-data.
              </span>
              <span className="font-semibold">
                Putar tur atau klik wilayah untuk menyorot.
              </span>
            </div>
          </div>
        </section>

        <section id="wilayah" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-14 sm:px-8">
          <div data-reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
                Wilayah
              </p>
              <h2 className="font-display mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                Enam wilayah, lima huruf H
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-[#251b13]/60">
              Setiap kota dan kabupaten punya huruf belakang sendiri. Huruf lain dalam
              deret dipakai untuk seri nomor berikutnya.
            </p>
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PLATE_H_REGIONS.map((region, index) => {
              const former = Boolean(region.formerLetter);
              const isKendal = region.id === 'kendal';
              const active = activeId === region.id;
              return (
                <button
                  key={region.id}
                  type="button"
                  data-reveal
                  style={{ transitionDelay: `${index * 70}ms` }}
                  onClick={() => selectRegion(region.id)}
                  aria-pressed={active}
                  className={`group flex h-full flex-col border p-4 text-left ${
                    active
                      ? 'border-[#251b13] bg-[#f1e8d4]'
                      : isKendal
                        ? 'border-[#9a3a22]/70 bg-[#9a3a22]/[0.05] hover:border-[#9a3a22]'
                        : 'border-[#251b13]/25 bg-[#f1e8d4]/55 hover:border-[#251b13]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`flex h-11 w-14 shrink-0 items-center justify-center border ${
                        isKendal ? 'border-[#9a3a22]' : 'border-[#251b13]/40'
                      }`}
                    >
                      {former ? (
                        <span className="font-display text-2xl leading-none font-bold text-[#251b13]/80">
                          {region.letter}
                        </span>
                      ) : (
                        <>
                          <span
                            className={`text-[9px] font-bold ${
                              isKendal ? 'text-[#9a3a22]/75' : 'text-[#251b13]/55'
                            }`}
                          >
                            H
                          </span>
                          <span
                            className={`font-display ml-1 text-2xl leading-none font-bold ${
                              isKendal ? 'text-[#9a3a22]' : 'text-[#251b13]'
                            }`}
                          >
                            {region.letter}
                          </span>
                        </>
                      )}
                    </span>

                    <span className="text-right text-[9px] font-bold tracking-[0.1em] text-[#251b13]/50 uppercase">
                      {former ? 'Dulu H' : `H-${region.letter}`}
                      <span className="mt-0.5 block font-normal tracking-normal normal-case">
                        {kindLabel(region)}
                      </span>
                    </span>
                  </div>

                  <p className="font-display mt-3 text-lg leading-tight font-bold">
                    {region.name}
                  </p>

                  <p className="mt-1 text-[10px] leading-relaxed text-[#251b13]/60">
                    {former
                      ? `Kini K-${region.series[0]}, dengan seri ${region.series
                          .slice(1)
                          .join(', ')}.`
                      : `Kode H-${region.letter}. Seri lain: ${region.series.join(', ')}.`}
                  </p>

                  {isKendal && (
                    <p className="mt-auto pt-3 text-[10px] font-bold text-[#9a3a22]">
                      Contoh plat H-D
                    </p>
                  )}

                  {former && (
                    <p className="mt-auto pt-3 text-[10px] font-bold text-[#251b13]/65">
                      Wilayah yang berubah
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section
          id="grobogan"
          className="scroll-mt-20 border-y border-[#251b13]/20 bg-[#f1e8d4]/60"
        >
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
            <div
              data-reveal
              className="flex items-center justify-center gap-6 border border-[#251b13]/30 bg-[#e9dfc9] px-6 py-10 sm:gap-10 sm:px-10"
            >
              <div className="text-center">
                <p className="text-[9px] font-bold tracking-[0.18em] text-[#251b13]/50 uppercase">
                  Dulu
                </p>
                <p className="relative mt-2 inline-block font-display text-6xl leading-none font-bold text-[#251b13]/45">
                  H
                  <span className="strike-line absolute top-1/2 left-[-6%] h-[3px] w-[112%] -rotate-6 bg-[#251b13]/55" />
                </p>
                <p className="mt-2 text-[9px] leading-tight text-[#251b13]/55">
                  Karesidenan
                  <br />
                  Semarang
                </p>
              </div>

              <ArrowRight className="h-5 w-5 shrink-0 text-[#251b13]/45" />

              <div className="text-center">
                <p className="text-[9px] font-bold tracking-[0.18em] text-[#251b13]/50 uppercase">
                  Kini
                </p>
                <p className="k-pop font-display mt-2 text-6xl leading-none font-bold">K</p>
                <p className="mt-2 text-[9px] leading-tight text-[#251b13]/55">
                  Karesidenan
                  <br />
                  Pati
                </p>
              </div>
            </div>

            <div data-reveal style={{ transitionDelay: '120ms' }}>
              <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
                Pengecualian
              </p>
              <h2 className="font-display mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                Grobogan: huruf H yang menjadi K
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#251b13]/75">
                <p>
                  Grobogan dulu masuk Karesidenan Semarang, jadi kendaraan di sana memakai
                  plat H. Setelah kode wilayah ditata ulang, Grobogan digabung ke wilayah K
                  bersama Pati, Kudus, Jepara, Rembang, dan Blora.
                </p>
                <p>
                  Plat Grobogan kini memakai huruf depan K. Huruf belakangnya F, J, P, atau
                  Z. Karena itu peta ini menggambar Grobogan dengan garis putus-putus: masih
                  bagian dari Kedungsepur, tetapi bukan lagi wilayah H.
                </p>
              </div>

              <ul className="mt-5 space-y-2 border-t border-[#251b13]/20 pt-4 text-[11px] leading-relaxed text-[#251b13]/70">
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#9a3a22]" />
                  <span>Dulu: bagian Karesidenan Semarang, berplat H.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#9a3a22]" />
                  <span>Kini: wilayah K, dengan seri K-F, K-J, K-P, dan K-Z.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#9a3a22]" />
                  <span>Kedungsepur tetap enam wilayah; yang berubah hanya kode plat.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section id="baca" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-14 sm:px-8">
          <div data-reveal>
            <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
              Membaca
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              Tiga bagian pada plat
            </h2>
          </div>

          <div className="mt-7 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
            <div
              data-reveal
              style={{ transitionDelay: '60ms' }}
              className="border border-[#251b13]/30 bg-[#f1e8d4]/60 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-end justify-center gap-4 py-4 font-display text-4xl font-bold tracking-[0.14em] sm:text-5xl">
                <span className="border-b-2 border-[#9a3a22] pb-1 text-[#9a3a22]">H</span>
                <span>1234</span>
                <span className="border-b-2 border-[#9a3a22] pb-1">D</span>
              </div>

              <div className="mt-4 grid gap-3 border-t border-[#251b13]/20 pt-4 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.1em] text-[#9a3a22] uppercase">
                    H
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#251b13]/70">
                    Kode wilayah registrasi. Untuk Kendal dan sekitarnya, kodenya H.
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold tracking-[0.1em] text-[#9a3a22] uppercase">
                    1234
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#251b13]/70">
                    Nomor registrasi kendaraan. Angkanya berurutan sesuai pendaftaran.
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold tracking-[0.1em] text-[#9a3a22] uppercase">
                    D
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#251b13]/70">
                    Huruf wilayah. D menunjuk Kabupaten Kendal. Huruf lain menunjuk daerah
                    lain di wilayah H.
                  </p>
                </div>
              </div>
            </div>

            <div
              data-reveal
              style={{ transitionDelay: '160ms' }}
              className="border border-[#251b13]/30 bg-[#e9dfc9] p-5 sm:p-6"
            >
              <p className="text-[10px] font-bold tracking-[0.18em] text-[#251b13]/50 uppercase">
                Yang perlu diingat
              </p>
              <ul className="mt-3 space-y-3 text-[12px] leading-relaxed text-[#251b13]/75">
                <li className="flex gap-2.5">
                  <span className="font-display text-sm font-bold text-[#9a3a22]">1</span>
                  <span>
                    H bukan singkatan nama daerah. Huruf ini kode wilayah warisan sistem
                    keresidenan.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-display text-sm font-bold text-[#9a3a22]">2</span>
                  <span>
                    Huruf paling belakang menandai kota atau kabupaten. Huruf lain dalam
                    deret dipakai untuk seri nomor berikutnya.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-display text-sm font-bold text-[#9a3a22]">3</span>
                  <span>
                    Lima wilayah masih H. Grobogan satu-satunya di Kedungsepur yang sudah
                    pindah ke K.
                  </span>
                </li>
              </ul>

              <div className="mt-4 border-t border-[#251b13]/20 pt-3 text-[9px] leading-relaxed text-[#251b13]/55">
                Rujukan kode: Peraturan Kapolri No. 7 Tahun 2021. Rujukan sejarah:
                Karesidenan Semarang.
              </div>
            </div>
          </div>
        </section>

        <section id="kedungsepur" className="scroll-mt-20 border-t border-[#251b13]/20">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
            <div data-reveal>
              <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
                Istilah
              </p>
              <h2 className="font-display mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                Apa itu Kedungsepur
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#251b13]/75">
                Kedungsepur adalah akronim dari Kendal, Demak, Ungaran (Kabupaten Semarang),
                Salatiga, Semarang, dan Purwodadi (Grobogan). Enam wilayah ini membentuk
                bekas Karesidenan Semarang, dan lima di antaranya masih memakai plat H.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {PLATE_H_REGIONS.map((region, index) => (
                <div
                  key={`chip-${region.id}`}
                  data-reveal
                  style={{ transitionDelay: `${index * 60}ms` }}
                  className={`border px-3 py-2.5 ${
                    region.formerLetter
                      ? 'border-dashed border-[#251b13]/35 bg-transparent'
                      : 'border-[#251b13]/25 bg-[#f1e8d4]/55'
                  }`}
                >
                  <p className="text-[9px] font-bold tracking-[0.12em] text-[#251b13]/45 uppercase">
                    {region.formerLetter ? 'Dulu H' : `H-${region.letter}`}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-tight font-bold">
                    {region.name.replace('Kabupaten ', 'Kab. ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#251b13]/25 bg-[#e2d6bd]">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-[1.1fr_0.9fr] sm:px-8">
          <div>
            <p className="font-display text-xl font-bold">Plat H · Kedungsepur</p>
            <p className="mt-2 max-w-md text-[11px] leading-relaxed text-[#251b13]/65">
              Lembar edukasi tentang kode registrasi kendaraan di bekas Karesidenan
              Semarang. Dibuat dengan identitas atlas arsip: kertas vellum, tinta cokelat,
              dan satu aksen rust.
            </p>
          </div>

          <div className="space-y-1.5 text-[10px] leading-relaxed text-[#251b13]/60">
            <p>
              <span className="font-bold text-[#251b13]/75">Sumber kode:</span> Peraturan
              Kapolri No. 7 Tahun 2021.
            </p>
            <p>
              <span className="font-bold text-[#251b13]/75">Batas:</span> BPS 2020 via OCHA
              COD-AB, CC BY 3.0 IGO.
            </p>
            <p>
              <span className="font-bold text-[#251b13]/75">Geometri:</span>{' '}
              @nusawilayah/geo-data, digambar ulang lewat
              scripts/geo/build-plate-h.cjs.
            </p>
            <p>
              <span className="font-bold text-[#251b13]/75">Rujukan tambahan:</span>{' '}
              Wikipedia, Tanda Nomor Kendaraan Bermotor Indonesia.
            </p>
            <p className="pt-2 text-[#251b13]/45">
              Bukan peta resmi. Untuk keperluan edukasi.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
