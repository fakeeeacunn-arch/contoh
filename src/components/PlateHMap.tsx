import { X } from 'lucide-react';
import { useEffect } from 'react';
import {
  PLATE_H_LAND,
  PLATE_H_OUTLINE,
  PLATE_H_REGIONS,
  PLATE_H_SHAPES,
  PlateHRegionId,
} from '../data/plateHGeo';
import type { Point } from '../data/kendalData';

interface PlateHMapProps {
  open: boolean;
  onClose: () => void;
}

const INK = '#251b13';
const PAPER = '#e9dfc9';
const PAPER_DEEP = '#d7c7a8';
const ACCENT = '#9a3a22';

const DRAW_ORDER: PlateHRegionId[] = [
  'semarang-kab',
  'kendal',
  'demak',
  'semarang-kota',
  'salatiga',
];

const ringPath = (ring: Point[]) => {
  if (ring.length < 3) return '';
  return `M${ring.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
};

export function PlateHMap({ open, onClose }: PlateHMapProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plate-h-title"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#251b13]/45 p-3 backdrop-blur-md sm:p-5"
    >
      <div className="relative mx-auto w-full max-w-4xl border border-[#251b13]/45 bg-[#e9dfc9] text-[#251b13] shadow-[0_18px_50px_rgba(37,27,19,0.3)]">
        <div className="paper-grain pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative flex items-start justify-between gap-4 border-b border-[#251b13]/25 px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.24em] text-[#9a3a22] uppercase">
              Kode Wilayah · Jawa Tengah
            </p>
            <h2
              id="plate-h-title"
              className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-3xl"
            >
              Peta Plat H
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#251b13]/70 sm:text-sm">
              Eks Karesidenan Semarang · 5 kota dan kabupaten
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            autoFocus
            aria-label="Tutup peta plat H"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-none border border-[#251b13]/30 bg-transparent text-[#251b13]/70 transition-colors hover:border-[#251b13]/60 hover:text-[#251b13] focus-visible:ring-2 focus-visible:ring-[#9a3a22] focus-visible:outline-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative border-b border-[#251b13]/25">
          <p className="border-b border-[#251b13]/15 px-4 py-1.5 text-[9px] text-[#251b13]/55 sm:hidden">
            Geser peta ke samping untuk melihat semua wilayah.
          </p>
          <div className="overflow-x-auto">
            <svg
              viewBox="0 0 1000 640"
              role="img"
              aria-label="Peta lima kota dan kabupaten dengan kode plat H: Kota Semarang A, Kota Salatiga B, Kabupaten Semarang C, Kabupaten Kendal D, dan Kabupaten Demak E."
              className="block h-auto w-full min-w-[640px]"
            >
              <defs>
                <clipPath id="plate-h-clip">
                  <rect width="1000" height="640" />
                </clipPath>
                <pattern
                  id="plate-h-hatch"
                  width="10"
                  height="10"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="10"
                    stroke={ACCENT}
                    strokeWidth="0.9"
                    opacity="0.16"
                  />
                </pattern>
              </defs>

              <rect width="1000" height="640" fill={PAPER} />

              <g clipPath="url(#plate-h-clip)">
                <g fill="rgba(168, 158, 134, 0.26)">
                  {PLATE_H_LAND.map((ring, index) => (
                    <path key={`land-${index}`} d={ringPath(ring)} />
                  ))}
                </g>

                {DRAW_ORDER.map((id) => {
                  const ring = PLATE_H_SHAPES[id];
                  return (
                    <path
                      key={`shape-${id}`}
                      d={ringPath(ring)}
                      fill={PAPER_DEEP}
                      stroke={INK}
                      strokeOpacity="0.72"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  );
                })}

                <path
                  d={ringPath(PLATE_H_SHAPES.kendal)}
                  fill="url(#plate-h-hatch)"
                  stroke="none"
                />

                <g fill="none" stroke={INK} strokeLinejoin="round">
                  {PLATE_H_OUTLINE.map((ring, index) => (
                    <path
                      key={`outline-${index}`}
                      d={ringPath(ring)}
                      strokeWidth="3.4"
                      strokeLinecap="round"
                    />
                  ))}
                </g>

                <text
                  x="500"
                  y="82"
                  textAnchor="middle"
                  fontFamily='"Book Antiqua", Georgia, "Times New Roman", serif'
                  fontSize="13"
                  fontStyle="italic"
                  letterSpacing="5"
                  fill={INK}
                  opacity="0.38"
                >
                  LAUT JAWA
                </text>

                <g transform="translate(938 86)" fill={INK} stroke={INK}>
                  <line x1="0" y1="28" x2="0" y2="-10" strokeWidth="1.2" />
                  <path d="M0 -19 L-5 -6 L0 -9 L5 -6 Z" stroke="none" />
                  <text
                    x="0"
                    y="43"
                    textAnchor="middle"
                    fontSize="10"
                    letterSpacing="1"
                    stroke="none"
                  >
                    U
                  </text>
                </g>

                <g transform="translate(214 588)" fill={INK} stroke={INK}>
                  <line x1="0" y1="0" x2="129" y2="0" strokeWidth="1.4" />
                  <line x1="0" y1="-5" x2="0" y2="5" strokeWidth="1" />
                  <line x1="64.5" y1="-4" x2="64.5" y2="4" strokeWidth="1" />
                  <line x1="129" y1="-5" x2="129" y2="5" strokeWidth="1" />
                  <text x="0" y="16" textAnchor="middle" fontSize="9" stroke="none">
                    0
                  </text>
                  <text x="64.5" y="16" textAnchor="middle" fontSize="9" stroke="none">
                    10
                  </text>
                  <text x="129" y="16" textAnchor="middle" fontSize="9" stroke="none">
                    20 km
                  </text>
                </g>

                {PLATE_H_REGIONS.map((region) => {
                  const [x, y] = region.label;
                  const isKendal = region.id === 'kendal';
                  const stroke = isKendal ? ACCENT : INK;
                  return (
                    <g key={`label-${region.id}`}>
                      {region.anchor && (
                        <g>
                          <line
                            x1={region.anchor[0]}
                            y1={region.anchor[1]}
                            x2={x - 39}
                            y2={y}
                            stroke={INK}
                            strokeWidth="1"
                            strokeDasharray="3 3"
                            opacity="0.65"
                          />
                          <circle
                            cx={region.anchor[0]}
                            cy={region.anchor[1]}
                            r="2.2"
                            fill={INK}
                          />
                        </g>
                      )}

                      <g transform={`translate(${x} ${y})`}>
                        <rect
                          x="-39"
                          y="-23"
                          width="78"
                          height="46"
                          rx="4"
                          fill="#f3ead6"
                          stroke={stroke}
                          strokeWidth={isKendal ? 2.2 : 1.8}
                        />
                        <line
                          x1="-13"
                          y1="-14"
                          x2="-13"
                          y2="14"
                          stroke={stroke}
                          strokeOpacity="0.35"
                          strokeWidth="1"
                        />
                        <text
                          x="-26"
                          y="5"
                          textAnchor="middle"
                          fontFamily='"Book Antiqua", Georgia, "Times New Roman", serif'
                          fontSize="14"
                          fontWeight="700"
                          letterSpacing="1"
                          fill={stroke}
                          opacity="0.75"
                        >
                          H
                        </text>
                        <text
                          x="13"
                          y="11"
                          textAnchor="middle"
                          fontFamily='"Book Antiqua", Georgia, "Times New Roman", serif'
                          fontSize="34"
                          fontWeight="700"
                          fill={stroke}
                        >
                          {region.letter}
                        </text>
                        <text
                          x="0"
                          y="39"
                          textAnchor="middle"
                          fontFamily='"Book Antiqua", Georgia, "Times New Roman", serif'
                          fontSize="10"
                          fontWeight="700"
                          letterSpacing="0.7"
                          fill={INK}
                          fillOpacity="0.82"
                          stroke={PAPER}
                          strokeWidth="3"
                          paintOrder="stroke"
                        >
                          {region.name.toUpperCase()}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>

              <rect
                x="12"
                y="12"
                width="976"
                height="616"
                fill="none"
                stroke={INK}
                strokeOpacity="0.3"
                strokeWidth="1.2"
              />
              <rect
                x="19"
                y="19"
                width="962"
                height="602"
                fill="none"
                stroke={INK}
                strokeOpacity="0.16"
                strokeWidth="0.6"
              />
            </svg>
          </div>
        </div>

        <div className="relative px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[10px] font-bold tracking-[0.18em] text-[#9a3a22] uppercase">
              Huruf belakang
            </p>
            <p className="text-[10px] font-semibold text-[#251b13]/55">
              Kendal memakai H-D
            </p>
          </div>

          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {PLATE_H_REGIONS.map((region) => {
              const isKendal = region.id === 'kendal';
              return (
                <div
                  key={`legend-${region.id}`}
                  title={`Seri lain: ${region.series.join(' · ')}`}
                  className={`flex items-start gap-2.5 border p-2 ${
                    isKendal
                      ? 'border-[#9a3a22] bg-[#9a3a22]/[0.06]'
                      : 'border-[#251b13]/20 bg-[#e9dfc9]/55'
                  }`}
                >
                  <span
                    className={`flex h-8 w-11 shrink-0 items-center justify-center border ${
                      isKendal ? 'border-[#9a3a22]' : 'border-[#251b13]/40'
                    }`}
                  >
                    <span
                      className={`text-[9px] font-bold ${
                        isKendal ? 'text-[#9a3a22]/75' : 'text-[#251b13]/55'
                      }`}
                    >
                      H
                    </span>
                    <span
                      className={`font-display ml-1 text-lg leading-none font-bold ${
                        isKendal ? 'text-[#9a3a22]' : 'text-[#251b13]'
                      }`}
                    >
                      {region.letter}
                    </span>
                  </span>

                  <div className="min-w-0">
                    <p className="text-[11px] leading-tight font-bold">{region.name}</p>
                    <p className="mt-0.5 text-[9px] leading-snug text-[#251b13]/55">
                      {region.kind === 'Kota' ? 'Kota' : 'Kabupaten'} · Kode H-{region.letter}
                    </p>
                    {isKendal && (
                      <p className="mt-0.5 text-[9px] font-bold text-[#9a3a22]">
                        Wilayah cerita
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-3 text-[9px] leading-relaxed text-[#251b13]/55">
            Huruf terakhir pada deret belakang menandai kota atau kabupaten. Sumber kode:
            Peraturan Kapolri No. 7 Tahun 2021. Batas: BPS 2020 via OCHA COD-AB, CC BY 3.0 IGO.
          </p>
        </div>
      </div>
    </div>
  );
}
