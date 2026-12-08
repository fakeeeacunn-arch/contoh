import {
  PLATE_H_LAND,
  PLATE_H_OUTLINE,
  PLATE_H_REGIONS,
  PLATE_H_SHAPES,
  PlateHRegion,
  PlateHRegionId,
} from '../data/plateHGeo';
import type { Point } from '../data/kendalData';
import { useEffect, useRef } from 'react';

interface PlateHSheetProps {
  activeId?: PlateHRegionId | null;
  focusId?: PlateHRegionId | null;
  onSelect?: (id: PlateHRegionId) => void;
}

const INK = '#251b13';
const PAPER = '#e9dfc9';
const PAPER_DEEP = '#d7c7a8';
const PAPER_PALE = '#efe5cf';
const ACCENT = '#9a3a22';

const CURRENT_ORDER: PlateHRegionId[] = [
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

const isFormer = (region: PlateHRegion) => Boolean(region.formerLetter);

interface Camera {
  cx: number;
  cy: number;
  scale: number;
}

// Frame each region from its real outline so the camera never lands on empty paper.
const CAMERA: Record<PlateHRegionId, Camera> = PLATE_H_REGIONS.reduce(
  (acc, region) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    PLATE_H_SHAPES[region.id].forEach(([x, y]) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    });

    const span = Math.max(maxX - minX, maxY - minY);
    acc[region.id] = {
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      scale: Math.min(1.8, Math.max(1.28, 420 / Math.max(1, span))),
    };
    return acc;
  },
  {} as Record<PlateHRegionId, Camera>,
);

function RegionBadge({
  region,
  active,
  dimmed,
  index,
}: {
  region: PlateHRegion;
  active: boolean;
  dimmed: boolean;
  index: number;
}) {
  const [x, y] = region.label;
  const former = isFormer(region);
  const isKendal = region.id === 'kendal';
  const stroke = isKendal ? ACCENT : INK;
  const formerEdge = former ? x + 39 : x - 39;

  return (
    <g
      style={{
        opacity: dimmed ? 0.26 : 1,
        transition: 'opacity 500ms ease',
      }}
    >
      <g
        className="plate-badge-in"
        style={{ animationDelay: `${420 + index * 110}ms` }}
      >
      {region.anchor && (
        <g>
          <line
            x1={region.anchor[0]}
            y1={region.anchor[1]}
            x2={formerEdge}
            y2={y}
            stroke={INK}
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.65"
          />
          <circle cx={region.anchor[0]} cy={region.anchor[1]} r="2.2" fill={INK} />
        </g>
      )}

      <g transform={`translate(${x} ${y})`}>
        {former && (
          <text
            x="0"
            y="-31"
            textAnchor="middle"
            fontFamily='"Book Antiqua", Georgia, "Times New Roman", serif'
            fontSize="9"
            fontWeight="700"
            letterSpacing="1.6"
            fill={INK}
            fillOpacity="0.55"
          >
            DULU H
          </text>
        )}

        <rect
          x="-39"
          y="-23"
          width="78"
          height="46"
          rx="4"
          fill="#f3ead6"
          stroke={stroke}
          strokeWidth={active ? 3 : isKendal ? 2.2 : 1.8}
          strokeDasharray={former ? '5 3' : undefined}
        />

        {active && (
          <rect
            className="focus-breath"
            x="-46"
            y="-30"
            width="92"
            height="60"
            rx="6"
            fill="none"
            stroke={INK}
            strokeWidth="1"
            strokeDasharray="2 4"
          />
        )}

        {!former && (
          <>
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
          </>
        )}

        {former && (
          <text
            x="0"
            y="13"
            textAnchor="middle"
            fontFamily='"Book Antiqua", Georgia, "Times New Roman", serif'
            fontSize="36"
            fontWeight="700"
            fill={INK}
            fillOpacity="0.82"
          >
            {region.letter}
          </text>
        )}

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
    </g>
  );
}

export function PlateHSheet({ activeId, focusId, onSelect }: PlateHSheetProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const camera = focusId ? CAMERA[focusId] : null;
  const cameraStyle = camera
    ? {
        transform: `translate(500px, 320px) scale(${camera.scale}) translate(${-camera.cx}px, ${-camera.cy}px)`,
      }
    : undefined;

  // On narrow screens the sheet is wider than the viewport. Keep the focused
  // region in the middle of the horizontal scroller instead of off to the side.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      if (!focusId) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
        return;
      }
      const svg = el.querySelector('svg');
      const sheetWidth = svg?.clientWidth ?? el.clientWidth;
      const center = (500 / 1000) * sheetWidth;
      el.scrollTo({
        left: Math.max(0, center - el.clientWidth / 2),
        behavior: 'smooth',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusId]);

  return (
    <div className="relative">
      <div ref={scrollRef} className="overflow-x-auto">
        <svg
          viewBox="0 0 1000 640"
          role="img"
          aria-label="Peta enam wilayah bekas Karesidenan Semarang. Lima wilayah berplat H: Kota Semarang A, Kota Salatiga B, Kabupaten Semarang C, Kabupaten Kendal D, dan Kabupaten Demak E. Kabupaten Grobogan dulu berplat H, kini berplat K."
          className="block h-auto w-full min-w-[720px]"
        >
          <defs>
            <clipPath id="plate-h-sheet-clip">
              <rect x="19" y="19" width="962" height="602" />
            </clipPath>
            <pattern
              id="plate-h-sheet-hatch"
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

          <g clipPath="url(#plate-h-sheet-clip)">
            <g
              style={{
                ...cameraStyle,
                transition: 'transform 900ms cubic-bezier(0.22, 1, 0.36, 1)',
                willChange: 'transform',
              }}
            >
              <g fill="rgba(168, 158, 134, 0.26)">
                {PLATE_H_LAND.map((ring, index) => (
                  <path key={`land-${index}`} d={ringPath(ring)} />
                ))}
              </g>

              {CURRENT_ORDER.map((id, index) => {
                const region = PLATE_H_REGIONS.find((item) => item.id === id)!;
                const active = activeId === id;
                const dimmed = Boolean(focusId) && !active;
                return (
                  <path
                    key={`shape-${id}`}
                    d={ringPath(PLATE_H_SHAPES[id])}
                    fill={active ? '#e4d4b6' : PAPER_DEEP}
                    fillOpacity={dimmed ? 0.5 : 1}
                    stroke={INK}
                    strokeOpacity={dimmed ? 0.28 : active ? 0.95 : 0.72}
                    strokeWidth={active ? 2.6 : 1.5}
                    strokeLinejoin="round"
                    className={`plate-shape${onSelect ? ' cursor-pointer' : ''}`}
                    style={{
                      animationDelay: `${index * 90}ms`,
                      transition: 'fill-opacity 500ms ease, stroke-opacity 500ms ease',
                    }}
                    onClick={() => onSelect?.(id)}
                  >
                    <title>{region.name}</title>
                  </path>
                );
              })}

              <path
                d={ringPath(PLATE_H_SHAPES.grobogan)}
                fill={activeId === 'grobogan' ? '#e9dcc0' : PAPER_PALE}
                fillOpacity={focusId && activeId !== 'grobogan' ? 0.5 : 1}
                stroke={INK}
                strokeOpacity={
                  focusId && activeId !== 'grobogan'
                    ? 0.28
                    : activeId === 'grobogan'
                      ? 0.9
                      : 0.62
                }
                strokeWidth={activeId === 'grobogan' ? 2.4 : 1.5}
                strokeDasharray="6 4"
                strokeLinejoin="round"
                className={`plate-shape${onSelect ? ' cursor-pointer' : ''}`}
                style={{
                  animationDelay: '440ms',
                  transition: 'fill-opacity 500ms ease, stroke-opacity 500ms ease',
                }}
                onClick={() => onSelect?.('grobogan')}
              >
                <title>Kabupaten Grobogan, dulu berplat H, kini berplat K</title>
              </path>

              <path
                className="plate-hatch"
                d={ringPath(PLATE_H_SHAPES.kendal)}
                fill="url(#plate-h-sheet-hatch)"
                fillOpacity={focusId && activeId !== 'kendal' ? 0.3 : 1}
                stroke="none"
                style={{ transition: 'fill-opacity 500ms ease' }}
              />

              <g fill="none" stroke={INK} strokeLinejoin="round">
                {PLATE_H_OUTLINE.map((ring, index) => (
                  <path
                    key={`outline-${index}`}
                    className="plate-outline"
                    d={ringPath(ring)}
                    pathLength={1}
                    strokeWidth="3.4"
                    strokeLinecap="round"
                  />
                ))}
              </g>

              <text
                x="500"
                y="44"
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

              <g
                className="plate-sea"
                fill="none"
                stroke={INK}
                strokeOpacity="0.22"
                strokeWidth="1"
                strokeDasharray="4 8"
                strokeLinecap="round"
              >
                <path d="M352 57 q 18 -5 36 0 t 36 0 t 36 0 t 36 0" />
                <path d="M376 65 q 14 -4 28 0 t 28 0 t 28 0" />
              </g>

              <g
                transform="translate(690 600)"
                fontFamily='"Book Antiqua", Georgia, "Times New Roman", serif'
                fontSize="9"
                fill={INK}
                fillOpacity="0.6"
              >
                <line
                  x1="0"
                  y1="-3"
                  x2="22"
                  y2="-3"
                  stroke={INK}
                  strokeOpacity="0.6"
                  strokeWidth="1.2"
                  strokeDasharray="4 2"
                />
                <text x="30" y="0">
                  Grobogan kini berplat K
                </text>
              </g>

              {PLATE_H_REGIONS.map((region, index) => (
                <RegionBadge
                  key={`badge-${region.id}`}
                  region={region}
                  active={activeId === region.id}
                  dimmed={Boolean(focusId) && activeId !== region.id}
                  index={index}
                />
              ))}
            </g>

            <g
              transform="translate(938 86)"
              fill={INK}
              stroke={INK}
              style={{
                opacity: focusId ? 0 : 1,
                transition: 'opacity 400ms ease',
              }}
            >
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

            <g
              transform="translate(214 588)"
              fill={INK}
              stroke={INK}
              style={{
                opacity: focusId ? 0 : 1,
                transition: 'opacity 400ms ease',
              }}
            >
              <line x1="0" y1="0" x2="112" y2="0" strokeWidth="1.4" />
              <line x1="0" y1="-5" x2="0" y2="5" strokeWidth="1" />
              <line x1="56" y1="-4" x2="56" y2="4" strokeWidth="1" />
              <line x1="112" y1="-5" x2="112" y2="5" strokeWidth="1" />
              <text x="0" y="16" textAnchor="middle" fontSize="9" stroke="none">
                0
              </text>
              <text x="56" y="16" textAnchor="middle" fontSize="9" stroke="none">
                10
              </text>
              <text x="112" y="16" textAnchor="middle" fontSize="9" stroke="none">
                20 km
              </text>
            </g>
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
  );
}
