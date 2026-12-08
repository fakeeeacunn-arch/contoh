import { DISTRICTS, District, Era, ERAS, Point } from '../data/kendalData';
import {
  buildOrganicPolygonPath,
  buildSeamCubicChain,
  easeCinematicRiver,
  edgeKey,
  evalGrowingCubicSeam,
} from './bezierMorph';
import { SentenceTiming } from './sound';
import {
  GEO_BACKDROP_BOUNDS,
  GEO_RIVER_BOUNDS,
  GEO_TOPO_BOUNDS,
  KENDAL_LAND_CLIP,
  drawStaticNeighborLabels,
  drawStaticNeighborRegencies,
  drawStaticRivers,
  drawStaticTopographicContours,
} from './staticGeoLayer';

export interface RenderFrameState {
  globalTimeSec: number;
  eraIndex: number;
  prevEraIndex: number;
  eraLocalMs: number;
  morphEased: number;
  isMorphingNow: boolean;
  hasBoundaryMorph: boolean;
  showCallouts: boolean;
  calloutElapsedMs: number;
  narrationProgress: number;
  narrationAmplitude: number;
  isTalking: boolean;
  sentenceTimings: SentenceTiming[];
  activeSentenceIndex: number;
  activeSentence: SentenceTiming;
  localProgress: number;
  activeWordLimit: number;
  cameraFocus: { cx: number; cy: number; zoom: number };
  activeTargetPoint: Point;
  mascotPos: { x: number; y: number; angle: number; lookX: number; lookY: number };
}

export interface StaticLayerCache {
  width: number;
  height: number;
  bgCanvas: CanvasImageSource;
  overlayCanvas: CanvasImageSource;
  geoBackdropCanvas: CanvasImageSource;
  geoTopoCanvas: CanvasImageSource;
  geoRiversCanvas: CanvasImageSource;
}

export type CanvasSurfaceFactory = (
  w: number,
  h: number,
) => (CanvasImageSource & { getContext: (id: '2d') => CanvasRenderingContext2D | null }) | null;

// Archive atlas identity: vellum ground, iron-gall ink, muted sea, one rust accent.
// Reasons: paper ground reads as an old survey map (subject), ink strokes stay legible on it,
// and the single rust accent keeps the year and the focus ring as the only two focal points.
const PAPER = '#e9dfc9';
const PAPER_DEEP = '#dccdaf';
const INK = '#251b13';
const ACCENT = '#9a3a22';
const SEA = '#5f7a74';
const DISPLAY_FONT = '"Book Antiqua", Georgia, "Times New Roman", serif';
const TEXT_FONT = 'Georgia, "Times New Roman", serif';

function hexToRgbStr(hex: string): [number, number, number] {
  return hexToRgb(hex);
}

// District hues kept, saturation capped, blended toward paper: archive hand-tinting, not UI swatches.
// A lightness floor keeps ceded/transferred districts from turning into black slabs on vellum.
function archiveTone(color: string): string {
  if (!color.startsWith('#')) return color;
  const [r, g, b] = hexToRgbStr(color);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const muted = [r, g, b].map((c) => lum + (c - lum) * 0.24) as [number, number, number];
  const paper = hexToRgbStr(PAPER);
  let mixed = muted.map((c, i) => Math.round(c * 0.74 + paper[i] * 0.26));
  const mixedLum = 0.299 * mixed[0] + 0.587 * mixed[1] + 0.114 * mixed[2];
  if (mixedLum < 132) {
    const t = Math.min(0.62, (132 - mixedLum) / 132);
    mixed = mixed.map((c, i) => Math.round(c + (paper[i] - c) * t));
  }
  return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
}

function alphaInk(alpha: number): string {
  const [r, g, b] = hexToRgbStr(INK);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const DISTRICT_BY_ID = new Map(DISTRICTS.map((d) => [d.id, d]));
const SORTED_DISTRICTS = [...DISTRICTS].sort((a, b) => a.labelPos[1] - b.labelPos[1]);

const MAP_CONTENT_BOUNDS = (() => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const dist of DISTRICTS) {
    for (const [x, y] of dist.pts) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY };
})();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  if (t <= 0) return hexA;
  if (t >= 1) return hexB;
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return `rgb(${Math.round(r1 + (r2 - r1) * t)}, ${Math.round(g1 + (g2 - g1) * t)}, ${Math.round(b1 + (b2 - b1) * t)})`;
}

function darkenColor(color: string, factor: number): string {
  if (color.startsWith('#')) {
    const [r, g, b] = hexToRgb(color);
    return `rgb(${Math.round(r * factor)}, ${Math.round(g * factor)}, ${Math.round(b * factor)})`;
  }
  const match = color.match(/\d+/g);
  if (match && match.length >= 3) {
    return `rgb(${Math.round(Number(match[0]) * factor)}, ${Math.round(Number(match[1]) * factor)}, ${Math.round(Number(match[2]) * factor)})`;
  }
  return '#071c26';
}

function getElevationFactor(dist: District): number {
  const latNorm = Math.min(1, Math.max(0, (dist.labelPos[1] - 195) / 365));
  const zoneBoost =
    dist.zone === 'Pegunungan Selatan' ? 0.24 : dist.zone === 'Dataran Tengah' ? 0.08 : 0;
  return Math.min(1, latNorm * 0.78 + zoneBoost);
}

function getDistrictStateAtEra(dist: District, idx: number) {
  const isSplit = dist.splitEra === undefined || idx >= dist.splitEra;
  const isTransferred = dist.exKendalEra !== undefined && idx >= dist.exKendalEra;
  const parent = dist.parentId ? DISTRICT_BY_ID.get(dist.parentId) : undefined;
  const fill = isTransferred ? '#153140' : isSplit ? dist.color : parent?.color ?? dist.color;
  return { isSplit, isTransferred, fill };
}

function findDistrictRevealOrigin(dist: District, era: Era): { origin: Point; maxRadius: number } {
  const ptSet = new Set(dist.pts.map((p) => `${p[0]},${p[1]}`));
  let origin: Point = dist.labelPos;
  for (const seam of era.splitSeams) {
    const match = seam.points.find((sp) => ptSet.has(`${sp[0]},${sp[1]}`));
    if (match) {
      origin = match;
      break;
    }
  }
  let maxRadius = 40;
  for (const pt of dist.pts) {
    const d = Math.hypot(pt[0] - origin[0], pt[1] - origin[1]);
    if (d > maxRadius) maxRadius = d;
  }
  return { origin, maxRadius: maxRadius + 16 };
}

/** Evaluates CSS cubic-bezier(p1x, p1y, p2x, p2y) accurately for smooth camera/target motion */
export function cubicBezierEase(t: number, p1x = 0.22, p1y = 1, p2x = 0.36, p2y = 1): number {
  const x = Math.max(0, Math.min(1, t));
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const sampleX = (u: number) =>
    3 * (1 - u) * (1 - u) * u * p1x + 3 * (1 - u) * u * u * p2x + u * u * u;
  const sampleDX = (u: number) =>
    3 * (1 - u) * (1 - u) * p1x + 6 * (1 - u) * u * (p2x - p1x) + 3 * u * u * (1 - p2x);
  const sampleY = (u: number) =>
    3 * (1 - u) * (1 - u) * u * p1y + 3 * (1 - u) * u * u * p2y + u * u * u;

  let u = x;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(u) - x;
    const dx = sampleDX(u);
    if (Math.abs(err) < 1e-5 || Math.abs(dx) < 1e-6) break;
    u = Math.max(0, Math.min(1, u - err / dx));
  }
  return sampleY(u);
}

// Landscape frames scale type from a 1280-wide stage; portrait frames need
// their own reference width, otherwise 9:16 text would render tiny.
export function computeUiScale(width: number, height: number): number {
  return height > width ? width / 720 : width / 1280;
}

export function computeMapTransform(
  width: number,
  height: number,
  focus: { cx: number; cy: number; zoom: number },
) {
  const portrait = height > width;
  const baseScale = portrait
    ? Math.min(width / 740, height / 1200)
    : Math.min(width / 820, height / 620);
  // Portrait keeps the full regency readable at the wide eras, then lets the
  // focus eras push in without cropping half the map away.
  const effectiveZoom = portrait
    ? 1 + Math.max(0, focus.zoom - 0.76) * 0.35
    : focus.zoom;
  const scale = Math.max(0.45, baseScale * effectiveZoom);
  let tx = width / 2 - focus.cx * scale;
  const ty = height * (portrait ? 0.42 : 0.48) - focus.cy * scale;
  if (portrait) {
    // Keep Kendal inside the portrait frame: the wide regency cannot afford a
    // hard pan that slices off Pageruyung or Tugu.
    const minTx = width * 0.02 - MAP_CONTENT_BOUNDS.minX * scale;
    const maxTx = width * 0.98 - MAP_CONTENT_BOUNDS.maxX * scale;
    tx =
      minTx <= maxTx
        ? Math.min(maxTx, Math.max(minTx, tx))
        : width / 2 - ((MAP_CONTENT_BOUNDS.minX + MAP_CONTENT_BOUNDS.maxX) / 2) * scale;
  }
  return { tx, ty, scale };
}

// Precomputed Path2D geometry for dynamic/animated map features
const SEA_WAVES_A = [
  new Path2D('M 210,148 Q 260,136 310,148 T 410,148'),
  new Path2D('M 570,126 Q 615,116 660,126 T 750,126'),
];

const SEA_WAVES_B = [
  new Path2D('M 275,180 Q 320,170 365,180 T 430,180'),
  new Path2D('M 605,176 Q 655,164 705,176 T 805,176'),
  new Path2D('M 650,218 Q 690,209 730,218 T 810,218'),
];

const STATIC_DISTRICT_PATHS = new Map<string, Path2D>(
  SORTED_DISTRICTS.map((dist) => [
    dist.id,
    new Path2D(buildOrganicPolygonPath(dist.pts, new Set(), 0)),
  ]),
);

const BOTTOM_WAVE_BACK = new Path2D(
  'M0,78 C180,44 340,108 540,76 C740,44 910,104 1110,72 C1260,48 1360,72 1440,86 L1440,180 L0,180 Z',
);
const BOTTOM_WAVE_BACK_LINE = new Path2D(
  'M0,78 C180,44 340,108 540,76 C740,44 910,104 1110,72 C1260,48 1360,72 1440,86',
);
const BOTTOM_WAVE_FRONT = new Path2D(
  'M0,108 C210,136 390,74 610,106 C820,136 1010,78 1220,108 C1330,124 1395,112 1440,100 L1440,180 L0,180 Z',
);
const BOTTOM_WAVE_FRONT_LINE = new Path2D(
  'M0,108 C210,136 390,74 610,106 C820,136 1010,78 1220,108 C1330,124 1395,112 1440,100',
);

// Preallocated mascot & compass Path2D shapes to avoid per-frame allocations
const MASCOT_ARM_PATH = new Path2D('M 23 -5 L 47 -4.2 L 47 4.2 L 23 5 Z');
const MASCOT_HAND_PATH = new Path2D(
  'M 47 -3.4 L 54 -2.8 C 57.5 -2.4 58.5 -0.8 58.5 0 C 58.5 0.8 57.5 2.4 54 2.8 L 47 3.4 Z',
);
const MASCOT_SASH_PATH = new Path2D('M 25 94 Q 50 100 75 94 L 73 101 Q 50 106 27 101 Z');
const MASCOT_JACKET_PATH = new Path2D(
  'M 23 95 C 23 78 32 71 50 71 C 68 71 77 78 77 95 Q 50 100 23 95 Z',
);
const MASCOT_LAPEL_PATH = new Path2D('M 41 72 L 54 79 L 54 96');
const MASCOT_COLLAR_PATH = new Path2D('M 38 70.5 Q 50 75.5 62 70.5 L 60 76 Q 50 80.5 40 76 Z');
const MASCOT_BROW_L = new Path2D('M 33.5 38.2 Q 39 35 44.5 37.8');
const MASCOT_BROW_R = new Path2D('M 55.5 37.8 Q 61 35 66.5 38.2');
const MASCOT_NOSE_PATH = new Path2D('M 48.8 50.8 Q 50 52.8 51.4 51.6');
const MASCOT_BLANGKON_CROWN = new Path2D(
  'M 20.5 35.5 C 19.5 16 33 9.5 50 9.5 C 67 9.5 80.5 16 79.5 35.5 Q 50 28 20.5 35.5 Z',
);
const MASCOT_BLANGKON_DIAMONDS = new Path2D(
  'M 35 21.5 L 39 17.5 L 43 21.5 L 39 25.5 Z M 46 19 L 50 15 L 54 19 L 50 23 Z M 57 21.5 L 61 17.5 L 65 21.5 L 61 25.5 Z',
);
const MASCOT_BLANGKON_BAND = new Path2D(
  'M 20.5 34.5 Q 50 26.5 79.5 34.5 L 78.2 39.2 Q 50 32 21.8 39.2 Z',
);
const MASCOT_BLANGKON_TRIM = new Path2D('M 25 33 Q 50 27.2 75 33');
const MASCOT_EYE_SPARKLE_L = new Path2D(
  'M 39 42.6 L 39.6 44.2 L 41.2 44.8 L 39.6 45.4 L 39 47 L 38.4 45.4 L 36.8 44.8 L 38.4 44.2 Z',
);
const MASCOT_EYE_SPARKLE_R = new Path2D(
  'M 61 42.6 L 61.6 44.2 L 63.2 44.8 L 61.6 45.4 L 61 47 L 60.4 45.4 L 58.8 44.8 L 60.4 44.2 Z',
);

const COMPASS_ORD_1 = new Path2D('M 50 50 L 67 33 L 54 48 Z');
const COMPASS_ORD_2 = new Path2D('M 50 50 L 33 67 L 46 52 Z');
const COMPASS_ORD_3 = new Path2D('M 50 50 L 67 67 L 48 54 Z');
const COMPASS_ORD_4 = new Path2D('M 50 50 L 33 33 L 52 46 Z');
const COMPASS_NORTH = new Path2D('M 50 15 L 54.5 46 L 50 50 L 45.5 46 Z');
const COMPASS_SOUTH = new Path2D('M 50 85 L 54.5 54 L 50 50 L 45.5 54 Z');
const COMPASS_EAST = new Path2D('M 85 50 L 54 54.5 L 50 50 L 54 45.5 Z');
const COMPASS_WEST = new Path2D('M 15 50 L 46 54.5 L 50 50 L 46 45.5 Z');

export interface EraMorphPrecomputed {
  activeEdges: Set<string>;
  edgeSeedMap: Map<string, number>;
  districtHasActiveEdge: Set<string>;
  specs: Map<
    string,
    {
      prevState: { isSplit: boolean; isTransferred: boolean; fill: string };
      nextState: { isSplit: boolean; isTransferred: boolean; fill: string };
      isSplittingHere: boolean;
      startElev: number;
      endElev: number;
      origin: Point;
      maxRadius: number;
    }
  >;
}

export function precomputeEraMorph(eraIndex: number, prevEraIndex: number): EraMorphPrecomputed {
  const era = ERAS[eraIndex];
  const activeEdges = new Set<string>();
  const edgeSeedMap = new Map<string, number>();

  era.splitSeams.forEach((seam) => {
    for (let i = 0; i < seam.points.length - 1; i++) {
      const key = edgeKey(seam.points[i], seam.points[i + 1]);
      activeEdges.add(key);
      edgeSeedMap.set(key, i % 2 === 0 ? 1 : -1);
    }
  });

  const districtHasActiveEdge = new Set<string>();
  SORTED_DISTRICTS.forEach((dist) => {
    for (let i = 0; i < dist.pts.length; i++) {
      const a = dist.pts[i];
      const b = dist.pts[(i + 1) % dist.pts.length];
      if (activeEdges.has(edgeKey(a, b))) {
        districtHasActiveEdge.add(dist.id);
        break;
      }
    }
  });

  const specs = new Map<
    string,
    {
      prevState: { isSplit: boolean; isTransferred: boolean; fill: string };
      nextState: { isSplit: boolean; isTransferred: boolean; fill: string };
      isSplittingHere: boolean;
      startElev: number;
      endElev: number;
      origin: Point;
      maxRadius: number;
    }
  >();

  for (const dist of SORTED_DISTRICTS) {
    const prevState = getDistrictStateAtEra(dist, prevEraIndex);
    const nextState = getDistrictStateAtEra(dist, eraIndex);
    const isSplittingHere = !prevState.isSplit && nextState.isSplit;
    const parent = dist.parentId ? DISTRICT_BY_ID.get(dist.parentId) : undefined;
    const startElev =
      !prevState.isSplit && parent ? getElevationFactor(parent) : getElevationFactor(dist);
    const endElev =
      !nextState.isSplit && parent ? getElevationFactor(parent) : getElevationFactor(dist);
    const { origin, maxRadius } = isSplittingHere
      ? findDistrictRevealOrigin(dist, era)
      : { origin: dist.labelPos, maxRadius: 80 };

    specs.set(dist.id, {
      prevState,
      nextState,
      isSplittingHere,
      startElev,
      endElev,
      origin,
      maxRadius,
    });
  }

  return { activeEdges, edgeSeedMap, districtHasActiveEdge, specs };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawNarratorMascotCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sizePx: number,
  timeSec: number,
  talking: boolean,
  amplitude: number,
  pointingAngle: number,
  lookX: number,
  lookY: number,
) {
  const amp = talking ? Math.min(1, Math.max(0, amplitude)) : 0;
  const lx = Math.max(-1, Math.min(1, lookX));
  const ly = Math.max(-1, Math.min(1, lookY));

  const floatPhase = (timeSec % 3.2) / 3.2;
  const floatWave = Math.sin(floatPhase * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  const floatY = -7 * floatWave;
  const floatRot = (-3 + 6 * floatWave) * (Math.PI / 180);

  const auraScale = talking ? 0.94 + amp * 0.44 : 0.85;
  const auraOpacity = talking ? 0.24 + amp * 0.76 : 0;

  ctx.save();
  ctx.translate(x, y + floatY);
  ctx.rotate(floatRot);

  // Golden talking aura
  if (auraOpacity > 0.01) {
    const auraR = sizePx * 0.72 * auraScale;
    const auraGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, auraR);
    auraGrad.addColorStop(0, `rgba(255,210,63,${(0.65 * auraOpacity).toFixed(3)})`);
    auraGrad.addColorStop(0.46, `rgba(56,189,248,${(0.2 * auraOpacity).toFixed(3)})`);
    auraGrad.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Map 100x108 viewBox onto sizePx x (sizePx * 1.08)
  const scale = sizePx / 100;
  ctx.translate(-sizePx / 2, -(sizePx * 1.08) / 2);
  ctx.scale(scale, scale);

  const beskapGrad = ctx.createLinearGradient(23, 71, 77, 100);
  beskapGrad.addColorStop(0, '#1b4358');
  beskapGrad.addColorStop(1, '#091f2c');

  const blangkonGrad = ctx.createLinearGradient(20, 10, 80, 38);
  blangkonGrad.addColorStop(0, '#945a37');
  blangkonGrad.addColorStop(1, '#4e2b18');

  const skinGrad = ctx.createRadialGradient(43, 38, 2, 50, 46.5, 30);
  skinGrad.addColorStop(0, '#ffe5cc');
  skinGrad.addColorStop(1, '#f0ba8e');

  // Pointing arm
  const nudge = Math.sin((timeSec / 0.85) * Math.PI * 2) * 2.25 + 2.25;
  ctx.save();
  ctx.translate(50, 76);
  ctx.rotate((pointingAngle * Math.PI) / 180);
  ctx.translate(nudge, 0);

  ctx.save();
  ctx.strokeStyle = 'rgba(255,210,63,0.72)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(56, 0);
  ctx.lineTo(78, 0);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = beskapGrad;
  ctx.strokeStyle = '#071e29';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.fill(MASCOT_ARM_PATH);
  ctx.stroke(MASCOT_ARM_PATH);

  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(45, -4.2);
  ctx.lineTo(45, 4.2);
  ctx.stroke();

  ctx.fillStyle = '#fbd1a7';
  ctx.strokeStyle = '#071e29';
  ctx.lineWidth = 2;
  ctx.fill(MASCOT_HAND_PATH);
  ctx.stroke(MASCOT_HAND_PATH);

  ctx.fillStyle = ACCENT;
  ctx.strokeStyle = '#071e29';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(58.5, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Torso
  ctx.save();
  ctx.translate(lx * 0.9, ly * 0.6);
  ctx.fillStyle = '#7c4a2d';
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.2;
  ctx.fill(MASCOT_SASH_PATH);
  ctx.stroke(MASCOT_SASH_PATH);

  ctx.fillStyle = beskapGrad;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.fill(MASCOT_JACKET_PATH);
  ctx.stroke(MASCOT_JACKET_PATH);

  ctx.strokeStyle = 'rgba(255, 210, 63, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.stroke(MASCOT_LAPEL_PATH);

  ctx.fillStyle = '#0a2330';
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.6;
  ctx.fill(MASCOT_COLLAR_PATH);
  ctx.stroke(MASCOT_COLLAR_PATH);

  ctx.fillStyle = ACCENT;
  for (const cy of [81, 87, 93]) {
    ctx.beginPath();
    ctx.arc(50, cy, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Mondolan knot
  const headCheerY = -amp * 1.6;
  ctx.save();
  ctx.translate(-lx * 4.4, ly * 1.4);
  ctx.globalAlpha = Math.abs(lx) > 0.18 ? 0.94 : 0.55;
  ctx.fillStyle = '#5c341d';
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(52 - lx * 14, 33, 8, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Ears
  ctx.save();
  ctx.translate(-lx * 1.4, ly * 0.9 + headCheerY * 0.7);
  ctx.fillStyle = '#f0ba8e';
  ctx.strokeStyle = '#071e29';
  ctx.lineWidth = 2;
  for (const ex of [20.5, 79.5]) {
    ctx.beginPath();
    ctx.arc(ex, 48, 5.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Head base
  ctx.save();
  ctx.translate(lx * 1.7, ly * 1.3 + headCheerY);
  ctx.fillStyle = skinGrad;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(50, 46.5, 28.5, 26.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Face features
  ctx.save();
  ctx.translate(lx * 5.1, ly * 3.9 + headCheerY * 0.85);

  const blushOpacity = 0.42 + amp * 0.44;
  const blushScale = 1 + amp * 0.14;
  for (const [cx, lines] of [
    [32.5, [[30.5, 54.8, 32, 52.4], [33.2, 54.8, 34.7, 52.4]]],
    [67.5, [[65.3, 54.8, 66.8, 52.4], [68, 54.8, 69.5, 52.4]]],
  ] as [number, number[][]][]) {
    ctx.save();
    ctx.globalAlpha = blushOpacity;
    ctx.translate(cx, 53.5);
    ctx.scale(blushScale, blushScale);
    ctx.translate(-cx, -53.5);
    ctx.fillStyle = '#ff6b81';
    ctx.beginPath();
    ctx.ellipse(cx, 53.5, 5.8, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    for (const [x1, y1, x2, y2] of lines) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Eyebrows
  const eyebrowLift = -amp * 3.1;
  const eyebrowBounce = (amp * 5.5 * Math.PI) / 180;
  ctx.save();
  ctx.translate(0, eyebrowLift);
  ctx.strokeStyle = '#3d2112';
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.save();
  ctx.translate(39, 37);
  ctx.rotate(-eyebrowBounce);
  ctx.translate(-39, -37);
  ctx.stroke(MASCOT_BROW_L);
  ctx.restore();
  ctx.save();
  ctx.translate(61, 37);
  ctx.rotate(eyebrowBounce);
  ctx.translate(-61, -37);
  ctx.stroke(MASCOT_BROW_R);
  ctx.restore();
  ctx.restore();

  // Blinking eyes
  const blinkCycle = (timeSec % 4) / 4;
  const blinkScaleY =
    blinkCycle > 0.92 ? 1 - 0.9 * Math.sin(((blinkCycle - 0.92) / 0.08) * Math.PI) : 1;
  ctx.save();
  ctx.translate(50, 46.2);
  ctx.scale(1, blinkScaleY);
  ctx.translate(-50, -46.2);

  ctx.fillStyle = '#ffffff';
  for (const ex of [39, 61]) {
    ctx.beginPath();
    ctx.ellipse(ex, 46.2, 5.2, 5.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(lx * 1.9, ly * 1.5);
  ctx.fillStyle = '#071e29';
  for (const ex of [39, 61]) {
    ctx.beginPath();
    ctx.arc(ex, 46.6, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  for (const ex of [40.3, 62.3]) {
    ctx.beginPath();
    ctx.arc(ex, 44.9, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#bae6fd';
  for (const ex of [37.6, 59.6]) {
    ctx.beginPath();
    ctx.arc(ex, 48.2, 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  const sparkleScale = (talking ? 0.85 + amp * 0.55 : 0.45) * 0.62;
  const sparkleOpacity = talking ? 0.55 + amp * 0.45 : 0.25;
  ctx.globalAlpha = sparkleOpacity;
  ctx.fillStyle = '#fffbeb';
  for (const [ex, spPath] of [
    [39, MASCOT_EYE_SPARKLE_L],
    [61, MASCOT_EYE_SPARKLE_R],
  ] as [number, Path2D][]) {
    ctx.save();
    ctx.translate(ex, 44.8);
    ctx.scale(sparkleScale, sparkleScale);
    ctx.translate(-ex, -44.8);
    ctx.fill(spPath);
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();

  // Nose
  ctx.strokeStyle = '#c98b5b';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.stroke(MASCOT_NOSE_PATH);

  // Expressive Mouth
  const mouthDrop = 59.5 + amp * 4.2;
  const mouthWidthOffset = amp * 1.3;
  const talkPulse = talking && amp > 0.04 ? Math.sin((timeSec / 0.14) * Math.PI) * 0.5 + 0.5 : 0;
  const mouthScaleY = 1 + amp * (0.14 + talkPulse * 0.58);
  const mouthScaleX = 1 + amp * (0.03 - talkPulse * 0.09);

  ctx.save();
  ctx.translate(50, 57.5);
  ctx.scale(mouthScaleX, mouthScaleY);
  ctx.translate(-50, -57.5);
  const mouthPath = new Path2D(
    `M ${(42.2 - mouthWidthOffset).toFixed(2)} 56.2 Q 50 ${mouthDrop.toFixed(2)} ${(57.8 + mouthWidthOffset).toFixed(2)} 56.2${
      amp > 0.14 ? ` Q 50 55.2 ${(42.2 - mouthWidthOffset).toFixed(2)} 56.2 Z` : ''
    }`,
  );
  if (amp > 0.14) {
    ctx.fillStyle = '#071e29';
    ctx.fill(mouthPath);
  }
  ctx.strokeStyle = '#071e29';
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(mouthPath);
  ctx.restore();

  ctx.restore(); // end face features

  // Tilted Blangkon
  const blangkonTilt = ((-7.5 + lx * 4.2 + amp * 1.4) * Math.PI) / 180;
  ctx.save();
  ctx.translate(lx * 2.7, ly * 1.9 + headCheerY * 1.1);
  ctx.translate(50, 35);
  ctx.rotate(blangkonTilt);
  ctx.translate(-50, -35);

  ctx.fillStyle = blangkonGrad;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.fill(MASCOT_BLANGKON_CROWN);
  ctx.stroke(MASCOT_BLANGKON_CROWN);

  ctx.fillStyle = 'rgba(255, 210, 63, 0.32)';
  ctx.fill(MASCOT_BLANGKON_DIAMONDS);

  ctx.fillStyle = '#63361e';
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.4;
  ctx.fill(MASCOT_BLANGKON_BAND);
  ctx.stroke(MASCOT_BLANGKON_BAND);

  ctx.strokeStyle = 'rgba(255, 210, 63, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke(MASCOT_BLANGKON_TRIM);

  ctx.fillStyle = ACCENT;
  ctx.strokeStyle = '#4e2b18';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(50, 30.8, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawCompassRose(ctx: CanvasRenderingContext2D, width: number) {
  const size = Math.round(width * 0.056);
  const cx = width - Math.round(width * 0.032) - size / 2;
  const cy = Math.round(width * 0.038) + size / 2;
  const s = size / 100;

  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(s, s);

  ctx.save();
  ctx.strokeStyle = alphaInk(0.2);
  ctx.lineWidth = 0.9;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.arc(50, 50, 38, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = alphaInk(0.16);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(50, 50, 27, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = alphaInk(0.22);
  ctx.fill(COMPASS_ORD_1);
  ctx.fill(COMPASS_ORD_2);
  ctx.fillStyle = alphaInk(0.16);
  ctx.fill(COMPASS_ORD_3);
  ctx.fill(COMPASS_ORD_4);

  ctx.fillStyle = ACCENT;
  ctx.fill(COMPASS_NORTH);
  ctx.fillStyle = alphaInk(0.3);
  ctx.fill(COMPASS_SOUTH);
  ctx.fill(COMPASS_EAST);
  ctx.fill(COMPASS_WEST);

  ctx.fillStyle = PAPER;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(50, 50, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `700 8px ${DISPLAY_FONT}`;
  ctx.fillStyle = ACCENT;
  ctx.fillText('U', 50, 10.5);
  ctx.font = `600 7px ${TEXT_FONT}`;
  ctx.fillStyle = alphaInk(0.5);
  ctx.fillText('T', 92, 52.5);
  ctx.fillText('S', 50, 95);
  ctx.fillText('B', 8, 52.5);

  ctx.restore();
}

function drawStaticBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const vellum = ctx.createRadialGradient(
    width * 0.42,
    height * 0.34,
    0,
    width * 0.5,
    height * 0.45,
    Math.max(width, height) * 0.92,
  );
  vellum.addColorStop(0, '#f0e7d3');
  vellum.addColorStop(0.55, PAPER);
  vellum.addColorStop(1, PAPER_DEEP);
  ctx.fillStyle = vellum;
  ctx.fillRect(0, 0, width, height);

  // Sea wash: flat, low-contrast so land shapes stay the figure and water stays ground.
  const seaWash = ctx.createLinearGradient(0, 0, 0, height * 0.42);
  seaWash.addColorStop(0, `rgba(95, 122, 116, 0.34)`);
  seaWash.addColorStop(1, 'rgba(95, 122, 116, 0)');
  ctx.fillStyle = seaWash;
  ctx.fillRect(0, 0, width, height * 0.42);
}

function drawStaticOverlay(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const uiScale = computeUiScale(width, height);
  const portrait = height > width;
  const vig = ctx.createLinearGradient(0, 0, 0, height);
  vig.addColorStop(0, alphaInk(0.16));
  vig.addColorStop(0.2, alphaInk(0));
  vig.addColorStop(0.74, alphaInk(0));
  vig.addColorStop(1, alphaInk(0.2));
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  const footerScrimH = (portrait ? 260 : 190) * uiScale;
  const footerGrad = ctx.createLinearGradient(0, height - footerScrimH, 0, height);
  footerGrad.addColorStop(0, alphaInk(0));
  footerGrad.addColorStop(0.34, alphaInk(0.62));
  footerGrad.addColorStop(1, alphaInk(0.9));
  ctx.fillStyle = footerGrad;
  ctx.fillRect(0, height - footerScrimH, width, footerScrimH);

  // Title scrim: keeps the cartouche legible when the camera pushes map labels under it.
  const headScrimH = (portrait ? 190 : 150) * uiScale;
  const headGrad = ctx.createLinearGradient(0, 0, 0, headScrimH);
  headGrad.addColorStop(0, 'rgba(233, 223, 201, 0.93)');
  headGrad.addColorStop(0.55, 'rgba(233, 223, 201, 0.72)');
  headGrad.addColorStop(1, 'rgba(233, 223, 201, 0)');
  ctx.fillStyle = headGrad;
  ctx.fillRect(0, 0, width, headScrimH);

  drawCompassRose(ctx, width);
}

function defaultCreateOffscreenSurface(
  width: number,
  height: number,
): (CanvasImageSource & { getContext: (id: '2d') => CanvasRenderingContext2D | null }) | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height) as unknown as CanvasImageSource & {
      getContext: (id: '2d') => CanvasRenderingContext2D | null;
    };
  }
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  return null;
}

export function createStaticLayerCache(
  width: number,
  height: number,
  createSurface: CanvasSurfaceFactory = defaultCreateOffscreenSurface,
): StaticLayerCache | null {
  const geoScale = width >= 1920 ? 2 : 1.5;
  const topoScale = width >= 1920 ? 3 : 2;

  const bgCanvas = createSurface(width, height);
  const overlayCanvas = createSurface(width, height);
  const geoBackdropCanvas = createSurface(
    Math.round(GEO_BACKDROP_BOUNDS.width * geoScale),
    Math.round(GEO_BACKDROP_BOUNDS.height * geoScale),
  );
  const geoTopoCanvas = createSurface(
    Math.round(GEO_TOPO_BOUNDS.width * topoScale),
    Math.round(GEO_TOPO_BOUNDS.height * topoScale),
  );
  const geoRiversCanvas = createSurface(
    Math.round(GEO_RIVER_BOUNDS.width * topoScale),
    Math.round(GEO_RIVER_BOUNDS.height * topoScale),
  );

  if (!bgCanvas || !overlayCanvas || !geoBackdropCanvas || !geoTopoCanvas || !geoRiversCanvas) {
    return null;
  }

  const bgCtx = bgCanvas.getContext('2d');
  const ovCtx = overlayCanvas.getContext('2d');
  const geoBackdropCtx = geoBackdropCanvas.getContext('2d');
  const geoTopoCtx = geoTopoCanvas.getContext('2d');
  const geoRiversCtx = geoRiversCanvas.getContext('2d');

  if (!bgCtx || !ovCtx || !geoBackdropCtx || !geoTopoCtx || !geoRiversCtx) {
    return null;
  }

  drawStaticBackdrop(bgCtx, width, height);
  drawStaticOverlay(ovCtx, width, height);

  geoBackdropCtx.save();
  geoBackdropCtx.scale(geoScale, geoScale);
  drawStaticNeighborRegencies(
    geoBackdropCtx,
    -GEO_BACKDROP_BOUNDS.x,
    -GEO_BACKDROP_BOUNDS.y,
    !(height > width),
  );
  geoBackdropCtx.restore();

  geoTopoCtx.save();
  geoTopoCtx.scale(topoScale, topoScale);
  drawStaticTopographicContours(geoTopoCtx, -GEO_TOPO_BOUNDS.x, -GEO_TOPO_BOUNDS.y);
  geoTopoCtx.restore();

  geoRiversCtx.save();
  geoRiversCtx.scale(topoScale, topoScale);
  drawStaticRivers(geoRiversCtx, -GEO_RIVER_BOUNDS.x, -GEO_RIVER_BOUNDS.y);
  geoRiversCtx.restore();

  return {
    width,
    height,
    bgCanvas,
    overlayCanvas,
    geoBackdropCanvas,
    geoTopoCanvas,
    geoRiversCanvas,
  };
}

export function renderMp4Frame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderFrameState,
  precomputedEras: EraMorphPrecomputed[],
  staticCache: StaticLayerCache | null = null,
): void {
  const era = ERAS[state.eraIndex];
  const precomputed = precomputedEras[state.eraIndex];
  const { tx, ty, scale } = computeMapTransform(width, height, state.cameraFocus);
  const zoomFactor = Math.min(1, Math.max(0, (state.cameraFocus.zoom - 1.04) / 0.62));
  const uiScale = computeUiScale(width, height);
  const portrait = height > width;
  const hasStaticCache =
    staticCache !== null && staticCache.width === width && staticCache.height === height;

  // 1. Deep Sea Backdrop + Oceanic Grid (cached offscreen when available)
  if (hasStaticCache) {
    ctx.drawImage(staticCache.bgCanvas, 0, 0);
  } else {
    drawStaticBackdrop(ctx, width, height);
  }

  // 2. Map Camera Space (1000x720 -> Viewport)
  ctx.save();
  ctx.translate(tx, ty);
  ctx.scale(scale, scale);

  // Neighboring regencies & Java Sea title (cached offscreen when available)
  if (hasStaticCache) {
    ctx.drawImage(
      staticCache.geoBackdropCanvas,
      GEO_BACKDROP_BOUNDS.x,
      GEO_BACKDROP_BOUNDS.y,
      GEO_BACKDROP_BOUNDS.width,
      GEO_BACKDROP_BOUNDS.height,
    );
  } else {
    drawStaticNeighborRegencies(ctx);
  }

  // Animated Java Sea waves
  ctx.save();

  const wavePhaseA = Math.sin((state.globalTimeSec / 6.5) * Math.PI * 2);
  ctx.save();
  ctx.translate(2 + wavePhaseA * 16, -1.5 - wavePhaseA * 1.5);
  ctx.globalAlpha = 0.3 + wavePhaseA * 0.08;
  ctx.strokeStyle = 'rgba(95, 122, 116, 0.55)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.1;
  ctx.stroke(SEA_WAVES_A[0]);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(95, 122, 116, 0.35)';
  ctx.stroke(SEA_WAVES_A[1]);
  ctx.restore();

  const wavePhaseB = Math.sin((state.globalTimeSec / 8) * Math.PI * 2);
  ctx.save();
  ctx.translate(-wavePhaseB * 16, wavePhaseB * 1.5);
  ctx.globalAlpha = 0.26 - wavePhaseB * 0.06;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(95, 122, 116, 0.4)';
  ctx.lineWidth = 1.8;
  ctx.stroke(SEA_WAVES_B[0]);
  ctx.strokeStyle = 'rgba(95, 122, 116, 0.5)';
  ctx.lineWidth = 2.1;
  ctx.stroke(SEA_WAVES_B[1]);
  ctx.strokeStyle = 'rgba(95, 122, 116, 0.3)';
  ctx.lineWidth = 1.6;
  ctx.stroke(SEA_WAVES_B[2]);
  ctx.restore();
  ctx.restore();

  // District polygons with 2.5D relief + organic Bezier morph
  const eased = state.morphEased;
  const flexAmount =
    state.hasBoundaryMorph && eased > 0 && eased < 1
      ? Math.sin(eased * Math.PI) * (1 - eased * 0.16)
      : 0;

  const districtRuntimeCache = new Map<string, { path2d: Path2D; liftY: number }>();

  for (const dist of SORTED_DISTRICTS) {
    const spec = precomputed.specs.get(dist.id)!;
    const { prevState, nextState, isSplittingHere, startElev, endElev, origin, maxRadius } = spec;
    const touchesSeam = precomputed.districtHasActiveEdge.has(dist.id);

    const path2d =
      touchesSeam && Math.abs(flexAmount) > 0.002
        ? new Path2D(
            buildOrganicPolygonPath(
              dist.pts,
              precomputed.activeEdges,
              flexAmount,
              precomputed.edgeSeedMap,
            ),
          )
        : STATIC_DISTRICT_PATHS.get(dist.id)!;

    const splitAlpha =
      prevState.isSplit === nextState.isSplit
        ? nextState.isSplit
          ? 1
          : 0
        : prevState.isSplit
          ? 1 - eased
          : eased;

    const transferredAlpha =
      prevState.isTransferred === nextState.isTransferred
        ? nextState.isTransferred
          ? 1
          : 0
        : prevState.isTransferred
          ? 1 - eased
          : eased;

    const currentElev = startElev + (endElev - startElev) * eased;
    const depth = state.isMorphingNow ? Math.sin(Math.PI * eased) : 0;
    const liftY = depth * (1.4 + currentElev * 6.2) * (1 - transferredAlpha * 0.52);
    const shadowDx = depth * (1.6 + currentElev * 4.2);
    const shadowDy = depth * (2.4 + currentElev * 5.8);

    districtRuntimeCache.set(dist.id, { path2d, liftY });

    const effectiveFill = isSplittingHere
      ? prevState.fill
      : lerpHex(prevState.fill, nextState.fill, eased);
    const inkedFill = archiveTone(effectiveFill);
    const cliffColor = darkenColor(inkedFill, 0.72);

    let strokeColor = alphaInk(0.46 * splitAlpha);
    let strokeWidth = 1.0;

    if (isSplittingHere) {
      strokeColor = archiveTone(prevState.fill);
      strokeWidth = 1.1;
    } else if (splitAlpha < 0.05) {
      strokeColor = inkedFill;
      strokeWidth = 1.1;
    } else if (era.highlightIds.includes(dist.id) && eased > 0.25 && eased < 0.99) {
      strokeColor = ACCENT;
      strokeWidth = 2.2;
    } else if (transferredAlpha > 0.5) {
      strokeColor = `rgba(154, 58, 34, ${(0.5 * transferredAlpha).toFixed(2)})`;
      strokeWidth = 1.3;
    }

    // Shadow
    ctx.save();
    ctx.translate(shadowDx, shadowDy);
    const baseShadowOpacity = depth * (0.14 + currentElev * 0.18);
    ctx.fillStyle = `rgba(64, 44, 26, ${baseShadowOpacity.toFixed(2)})`;
    ctx.fill(path2d);
    ctx.restore();

    // Cliff
    ctx.save();
    ctx.translate(0, depth * Math.max(0.5, 1.8 - liftY * 0.2));
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = cliffColor;
    ctx.fill(path2d);
    ctx.restore();

    // Raised base polygon
    ctx.save();
    ctx.translate(0, -liftY);
    ctx.globalAlpha =
      transferredAlpha > 0.5
        ? 0.9
        : era.highlightIds.includes(dist.id) && eased > 0.25
          ? 1
          : 0.96;
    ctx.fillStyle = inkedFill;
    ctx.fill(path2d);

    ctx.globalAlpha = 1;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    if (transferredAlpha > 0.65) {
      ctx.setLineDash([5, 3]);
    } else if (splitAlpha > 0.5) {
      ctx.setLineDash([5, 3.5]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.stroke(path2d);
    ctx.restore();

    // Radial clipped color reveal for splitting child district
    if (isSplittingHere && eased > 0.02) {
      const revealSpan = Math.min(1, Math.max(0, (eased - 0.06) / 0.88));
      const revealEase = 1 - Math.pow(1 - revealSpan, 3);
      const radius = maxRadius * revealEase;

      ctx.save();
      ctx.beginPath();
      ctx.arc(origin[0], origin[1], Math.max(0.1, radius), 0, Math.PI * 2);
      ctx.clip();
      ctx.translate(0, -liftY);
      ctx.globalAlpha = 0.97;
      ctx.fillStyle = archiveTone(dist.color);
      ctx.fill(path2d);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = alphaInk(0.5);
      ctx.lineWidth = 1.15;
      ctx.lineJoin = 'round';
      ctx.stroke(path2d);
      ctx.restore();
    }
  }

  // Bold regency silhouette. Stroke the land paths while clipped to the
  // outside of the union, so only the outer half of each stroke survives and
  // internal kecamatan edges stay light and dashed.
  const outlineAlpha = state.isMorphingNow
    ? Math.max(0, 1 - Math.sin(Math.PI * eased) * 1.15)
    : 1;
  if (outlineAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = outlineAlpha;
    const outsideLand = new Path2D();
    outsideLand.rect(-40, -40, 1080, 800);
    outsideLand.addPath(KENDAL_LAND_CLIP);
    ctx.clip(outsideLand, 'evenodd');
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(154, 58, 34, 0.15)';
    ctx.lineWidth = 9;
    for (const dist of SORTED_DISTRICTS) {
      const cached = districtRuntimeCache.get(dist.id);
      if (cached) ctx.stroke(cached.path2d);
    }
    ctx.strokeStyle = 'rgba(37, 27, 19, 0.82)';
    ctx.lineWidth = 4.6;
    for (const dist of SORTED_DISTRICTS) {
      const cached = districtRuntimeCache.get(dist.id);
      if (cached) ctx.stroke(cached.path2d);
    }
    ctx.restore();
  }

  // Accent rule on highlighted districts: one rust outline that draws in and then holds.
  // (No marching rainbow gradient: motion is reserved for the boundary morph itself.)
  const highlightDrawIn = Math.min(1, Math.max(0, (eased - 0.62) / 0.3));
  if (highlightDrawIn > 0) {
    for (const dist of SORTED_DISTRICTS) {
      if (!era.highlightIds.includes(dist.id)) continue;
      const cached = districtRuntimeCache.get(dist.id)!;
      ctx.save();
      ctx.translate(0, -cached.liftY);
      ctx.globalAlpha = 0.85 * highlightDrawIn;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(cached.path2d);
      ctx.restore();
    }
  }

  // Topographic Contours (cached offscreen when available)
  if (hasStaticCache) {
    ctx.drawImage(
      staticCache.geoTopoCanvas,
      GEO_TOPO_BOUNDS.x,
      GEO_TOPO_BOUNDS.y,
      GEO_TOPO_BOUNDS.width,
      GEO_TOPO_BOUNDS.height,
    );
  } else {
    drawStaticTopographicContours(ctx);
  }

  // Growing Cubic Bezier River Split Seams
  if (state.isMorphingNow && eased > 0.002 && eased < 1) {
    const growRatio = Math.min(1, eased * 1.16);
    const fadeOut =
      eased > 0.78 ? Math.max(0, 1 - (eased - 0.78) / 0.22) : Math.min(1, eased * 5);

    ctx.save();
    ctx.translate(0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const seam of era.splitSeams) {
      const chain = buildSeamCubicChain(seam.points, flexAmount, precomputed.edgeSeedMap);
      const { d, tip } = evalGrowingCubicSeam(chain, growRatio);
      if (!d) continue;
      const seamPath = new Path2D(d);

      ctx.save();
      ctx.globalAlpha = fadeOut * 0.4;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 6;
      ctx.stroke(seamPath);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = fadeOut;
      ctx.strokeStyle = 'rgba(37, 27, 19, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.stroke(seamPath);
      ctx.restore();

      if (tip) {
        const tipFade = growRatio < 0.96 ? fadeOut : fadeOut * (1 - (growRatio - 0.96) / 0.04);
        ctx.save();
        ctx.globalAlpha = Math.max(0, tipFade);
        ctx.fillStyle = PAPER;
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(tip[0], tip[1], 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Rivers (cached offscreen when available)
  if (hasStaticCache) {
    ctx.drawImage(
      staticCache.geoRiversCanvas,
      GEO_RIVER_BOUNDS.x,
      GEO_RIVER_BOUNDS.y,
      GEO_RIVER_BOUNDS.width,
      GEO_RIVER_BOUNDS.height,
    );
  } else {
    drawStaticRivers(ctx);
  }

  // District Labels
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const dist of SORTED_DISTRICTS) {
    const spec = precomputed.specs.get(dist.id)!;
    const { prevState, nextState } = spec;
    const labelOpacity =
      prevState.isSplit === nextState.isSplit
        ? nextState.isSplit
          ? 1
          : 0
        : nextState.isSplit
          ? Math.max(0, (eased - 0.32) / 0.68)
          : Math.max(0, 1 - eased * 1.4);

    if (labelOpacity <= 0.01) continue;

    const isTransferred =
      nextState.isTransferred && (prevState.isTransferred || eased > 0.55);
    const baseScale = dist.labelScale ?? 0.9;
    const adaptiveFontSize = 9.8 * (baseScale + (1.02 - baseScale) * zoomFactor);
    const liftY = districtRuntimeCache.get(dist.id)?.liftY ?? 2;

    let rawLabelY = dist.labelPos[1];
    if (dist.id === 'pageruyung') {
      const sukoSpec = precomputed.specs.get('sukorejo');
      const sukoRatio = sukoSpec
        ? sukoSpec.prevState.isSplit === sukoSpec.nextState.isSplit
          ? sukoSpec.nextState.isSplit
            ? 1
            : 0
          : sukoSpec.nextState.isSplit
            ? eased
            : 1 - eased
        : 1;
      rawLabelY = 442 + (dist.labelPos[1] - 442) * sukoRatio;
    }

    ctx.globalAlpha = labelOpacity;
    ctx.font = `700 ${adaptiveFontSize.toFixed(2)}px ${TEXT_FONT}`;
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(247, 240, 226, 0.95)';
    ctx.fillStyle = isTransferred ? ACCENT : INK;
    ctx.strokeText(dist.name, dist.labelPos[0], rawLabelY - liftY);
    ctx.fillText(dist.name, dist.labelPos[0], rawLabelY - liftY);
  }
  ctx.restore();

  // Portrait frames crop the wide neighbour wash, so redraw its labels with a
  // live clamp against the visible map window instead of the baked cache.
  if (portrait) {
    drawStaticNeighborLabels(ctx, {
      minX: -tx / scale + 8,
      maxX: (width - tx) / scale - 8,
      minY: (190 * uiScale - ty) / scale,
      maxY: (height - 300 * uiScale - ty) / scale,
      skipOut: true,
    });
  }

  // Focus ring: single rust halo, settles once instead of pulsing forever.
  ctx.save();
  ctx.translate(state.activeTargetPoint[0], state.activeTargetPoint[1]);
  ctx.fillStyle = 'rgba(154, 58, 34, 0.12)';
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fill();

  const ringScale = 1;
  ctx.save();
  ctx.scale(ringScale, ringScale);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = ACCENT;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Callout Speech Bubbles (map space)
  if (!portrait && state.showCallouts && era.callouts.length > 0) {
    const popT = Math.min(1, state.calloutElapsedMs / 500);
    const popScale =
      popT < 0.65
        ? 0.72 + (1.06 - 0.72) * (popT / 0.65)
        : 1.06 - 0.06 * ((popT - 0.65) / 0.35);
    const popAlpha = Math.min(1, popT / 0.45);

    ctx.save();
    ctx.font = `700 11.5px ${TEXT_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const viewMinX = -tx / scale;
    const viewMaxX = (width - tx) / scale;

    for (const c of era.callouts) {
      const textW = ctx.measureText(c.text).width;
      const boxW = textW + 24;
      const boxH = 26;
      const calloutX = Math.min(
        viewMaxX - boxW / 2 - 6,
        Math.max(viewMinX + boxW / 2 + 6, c.x),
      );
      // Tones map onto the atlas palette: rust for growth, sea for landmarks, paper for the rest.
      const accentBar = c.tone === 'coral' ? ACCENT : c.tone === 'emerald' ? SEA : PAPER_DEEP;

      ctx.save();
      ctx.globalAlpha = popAlpha;
      ctx.translate(calloutX, c.y - boxH / 2);
      ctx.scale(popScale, popScale);

      ctx.fillStyle = 'rgba(247, 240, 226, 0.97)';
      ctx.strokeStyle = alphaInk(0.55);
      ctx.lineWidth = 1.6;
      drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accentBar;
      drawRoundedRect(ctx, -boxW / 2, -boxH / 2, 4, boxH, 2);
      ctx.fill();

      ctx.fillStyle = INK;
      ctx.fillText(c.text, 2, 0.5);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore(); // End Map Camera Transform

  // Portrait callouts become a stacked lower-third chip row: map-space bubbles
  // collide with Joni and with each other once the 16:9 frame turns vertical.
  if (portrait && state.showCallouts && era.callouts.length > 0) {
    const popT = Math.min(1, state.calloutElapsedMs / 500);
    const popScale =
      popT < 0.65
        ? 0.72 + (1.06 - 0.72) * (popT / 0.65)
        : 1.06 - 0.06 * ((popT - 0.65) / 0.35);
    const popAlpha = Math.min(1, popT / 0.45);
    const boxH = 26 * uiScale;
    const gap = 9 * uiScale;
    const totalH = era.callouts.length * boxH + (era.callouts.length - 1) * gap;
    const baseY = height - 330 * uiScale - totalH;

    ctx.save();
    ctx.font = `700 ${(11.5 * uiScale).toFixed(2)}px ${TEXT_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    era.callouts.forEach((c, i) => {
      const textW = ctx.measureText(c.text).width;
      const boxW = Math.min(width - 56 * uiScale, textW + 24 * uiScale);
      const centerY = baseY + boxH / 2 + i * (boxH + gap);
      const accentBar = c.tone === 'coral' ? ACCENT : c.tone === 'emerald' ? SEA : PAPER_DEEP;

      ctx.save();
      ctx.globalAlpha = popAlpha;
      ctx.translate(width / 2, centerY);
      ctx.scale(popScale, popScale);

      ctx.fillStyle = 'rgba(247, 240, 226, 0.97)';
      ctx.strokeStyle = alphaInk(0.55);
      ctx.lineWidth = 1.6 * uiScale;
      drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 5 * uiScale);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accentBar;
      drawRoundedRect(ctx, -boxW / 2, -boxH / 2, 4 * uiScale, boxH, 2 * uiScale);
      ctx.fill();

      ctx.fillStyle = INK;
      ctx.fillText(c.text, 2 * uiScale, 0.5 * uiScale);
      ctx.restore();
    });
    ctx.restore();
  }

  // 3. Atmospheric Viewport Layers (Bottom Sea Waves + Cached Vignette/Scrim/Compass)
  ctx.save();
  const waveH = height * 0.24;
  const waveBaseY = height - waveH;
  const swayB = Math.sin((state.globalTimeSec / 14.5) * Math.PI * 2);
  ctx.save();
  ctx.translate((-0.06 + 0.022 * swayB) * width, waveBaseY + (1 - swayB) * 3 * uiScale);
  ctx.scale((width * 1.12) / 1440, waveH / 180);
  const wgBack = ctx.createLinearGradient(0, 0, 0, 180);
  wgBack.addColorStop(0, 'rgba(95, 122, 116, 0.1)');
  wgBack.addColorStop(0.55, 'rgba(70, 92, 88, 0.12)');
  wgBack.addColorStop(1, 'rgba(37, 27, 19, 0.14)');
  ctx.fillStyle = wgBack;
  ctx.fill(BOTTOM_WAVE_BACK);
  ctx.strokeStyle = alphaInk(0.14);
  ctx.lineWidth = 1.2;
  ctx.stroke(BOTTOM_WAVE_BACK_LINE);
  ctx.restore();

  const swayA = Math.sin((state.globalTimeSec / 11) * Math.PI * 2);
  ctx.save();
  ctx.translate((-0.06 - 0.025 * swayA) * width, waveBaseY + (1 + swayA) * 2.5 * uiScale);
  ctx.scale((width * 1.12) / 1440, waveH / 180);
  const wgFront = ctx.createLinearGradient(0, 0, 0, 180);
  wgFront.addColorStop(0, 'rgba(95, 122, 116, 0.12)');
  wgFront.addColorStop(0.48, 'rgba(64, 86, 82, 0.16)');
  wgFront.addColorStop(1, 'rgba(30, 22, 15, 0.22)');
  ctx.fillStyle = wgFront;
  ctx.fill(BOTTOM_WAVE_FRONT);
  ctx.strokeStyle = alphaInk(0.18);
  ctx.lineWidth = 1.4;
  ctx.stroke(BOTTOM_WAVE_FRONT_LINE);
  ctx.restore();
  ctx.restore();

  if (staticCache && staticCache.width === width && staticCache.height === height) {
    ctx.drawImage(staticCache.overlayCanvas, 0, 0);
  } else {
    drawStaticOverlay(ctx, width, height);
  }

  // 4. Floating Map-Roaming Joni Mascot
  drawNarratorMascotCanvas(
    ctx,
    state.mascotPos.x,
    state.mascotPos.y,
    74 * uiScale,
    state.globalTimeSec,
    state.isTalking,
    state.narrationAmplitude,
    state.mascotPos.angle,
    state.mascotPos.lookX,
    state.mascotPos.lookY,
  );

  // 5. Top Progress Rule: one ink track, one accent fill (no rainbow gradient).
  const progressFraction = (state.eraIndex + 1) / ERAS.length;
  ctx.fillStyle = alphaInk(0.12);
  ctx.fillRect(0, 0, width, 2.4 * uiScale);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, 0, width * progressFraction, 2.4 * uiScale);

  // 6. Top-Left Editorial Header: archive cartouche type, one accent line for the count.
  ctx.save();
  const hx = (portrait ? 34 : 28) * uiScale;
  const hy = (portrait ? 32 : 26) * uiScale;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.font = `600 ${(12 * uiScale).toFixed(1)}px ${TEXT_FONT}`;
  ctx.fillStyle = alphaInk(0.62);
  const metaPrefix = 'Geografi · Kabupaten Kendal · ';
  ctx.fillText(metaPrefix, hx, hy);
  const prefixW = ctx.measureText(metaPrefix).width;
  ctx.font = `700 ${(12 * uiScale).toFixed(1)}px ${TEXT_FONT}`;
  ctx.fillStyle = ACCENT;
  ctx.fillText(era.badge, hx + prefixW, hy);

  const titleY = hy + 20 * uiScale;
  ctx.font = `700 ${(38 * uiScale).toFixed(1)}px ${DISPLAY_FONT}`;
  ctx.fillStyle = INK;
  ctx.fillText(era.year, hx, titleY);
  const yearW = ctx.measureText(era.year).width;

  ctx.font = `600 ${(13.5 * uiScale).toFixed(1)}px ${TEXT_FONT}`;
  const countLabel = `${era.districtCount} Kecamatan Aktif`;
  ctx.fillStyle = ACCENT;
  ctx.fillText(countLabel, hx + yearW + 12 * uiScale, titleY + 18 * uiScale);

  ctx.font = `italic 400 ${(15 * uiScale).toFixed(1)}px ${TEXT_FONT}`;
  ctx.fillStyle = alphaInk(0.74);
  ctx.fillText(era.subtitle, hx, titleY + 47.5 * uiScale);
  ctx.restore();

  // 7. Bottom Cinematic Word-by-Word Karaoke Subtitles (fast crisp strokeText instead of per-word shadowBlur)
  ctx.save();
  const subMaxW = Math.min((portrait ? 660 : 768) * uiScale, width - 64 * uiScale);
  const subLeft = (width - subMaxW) / 2;

  const fontSize = (portrait ? 23 : 22) * uiScale;
  const lineHeight = fontSize * 1.5;
  ctx.font = `400 ${fontSize.toFixed(1)}px ${TEXT_FONT}`;

  const words = state.activeSentence.words;
  const spaceW = ctx.measureText(' ').width;
  const lines: { word: string; idx: number; width: number }[][] = [[]];
  let curLineW = 0;

  words.forEach((word, idx) => {
    const w = ctx.measureText(word).width;
    const needed = curLineW === 0 ? w : spaceW + w;
    if (curLineW > 0 && curLineW + needed > subMaxW) {
      lines.push([{ word, idx, width: w }]);
      curLineW = w;
    } else {
      lines[lines.length - 1].push({ word, idx, width: w });
      curLineW += needed;
    }
  });

  const bottomPad = (portrait ? 104 : 30) * uiScale;
  const barY = height - bottomPad;
  const textBottomY = barY - 14 * uiScale;
  const textTopY = textBottomY - lines.length * lineHeight;
  const kickerY = textTopY - 22 * uiScale;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `italic 400 ${(12 * uiScale).toFixed(1)}px ${TEXT_FONT}`;
  ctx.fillStyle = 'rgba(226, 196, 178, 0.7)';
  ctx.fillText('Joni · Pemandu Wisata', subLeft, kickerY);

  ctx.font = `400 ${fontSize.toFixed(1)}px ${TEXT_FONT}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2 * uiScale;
  ctx.strokeStyle = 'rgba(28, 19, 13, 0.9)';

  lines.forEach((line, lIdx) => {
    let cursorX = subLeft;
    const ly = textTopY + lIdx * lineHeight;
    line.forEach((token, wPos) => {
      const spoken = token.idx < state.activeWordLimit;
      const isCurrentWord = token.idx === state.activeWordLimit - 1 && state.isTalking;

      ctx.strokeText(token.word, cursorX, ly);
      ctx.fillStyle = isCurrentWord
        ? '#f0b49a'
        : spoken
          ? '#f7f0e2'
          : 'rgba(214, 200, 178, 0.45)';
      ctx.fillText(token.word, cursorX, ly);

      cursorX += token.width + (wPos < line.length - 1 ? spaceW : 0);
    });
  });

  // Segmented sentence progress hairlines
  const segCount = Math.max(1, state.sentenceTimings.length);
  const segGap = 6 * uiScale;
  const segW = (subMaxW - segGap * (segCount - 1)) / segCount;
  const segH = 2.2 * uiScale;

  state.sentenceTimings.forEach((_seg, sIdx) => {
    const sx = subLeft + sIdx * (segW + segGap);
    ctx.fillStyle = 'rgba(247, 240, 226, 0.14)';
    ctx.fillRect(sx, barY, segW, segH);

    const fill =
      sIdx < state.activeSentenceIndex
        ? 1
        : sIdx === state.activeSentenceIndex
          ? state.localProgress
          : 0;
    if (fill > 0) {
      ctx.fillStyle = ACCENT;
      ctx.fillRect(sx, barY, segW * fill, segH);
    }
  });

  ctx.restore();
}
