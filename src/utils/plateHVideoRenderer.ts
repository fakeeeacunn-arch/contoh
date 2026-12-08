import {
  PLATE_H_LAND,
  PLATE_H_OUTLINE,
  PLATE_H_REGIONS,
  PLATE_H_SHAPES,
  PlateHRegion,
  PlateHRegionId,
} from '../data/plateHGeo';
import type { Point } from '../data/kendalData';
import type { VideoScene } from '../data/plateHVideoScript';

export type VideoFormat = 'landscape' | 'tiktok';

export interface ChunkTiming {
  text: string;
  start: number;
  end: number;
}

export interface RenderScene {
  scene: VideoScene;
  start: number;
  end: number;
  audioStart: number;
  audioDuration: number;
  chunks: ChunkTiming[];
}

export interface VideoTimeline {
  scenes: RenderScene[];
  duration: number;
}

const PAPER = '#e9dfc9';
const PAPER_DEEP = '#d7c7a8';
const PAPER_PALE = '#efe5cf';
const INK = '#251b13';
const ACCENT = '#9a3a22';
const DISPLAY = '"Book Antiqua", Georgia, "Times New Roman", serif';
const TEXT = 'Georgia, "Times New Roman", serif';

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const easeOut = (t: number): number => 1 - Math.pow(1 - clamp(t), 3);
const easeInOut = (t: number): number => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

const ringPath = (ring: Point[]): string => {
  if (ring.length < 3) return '';
  return `M${ring.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
};

const SHAPE_PATHS = PLATE_H_REGIONS.reduce(
  (acc, region) => {
    acc[region.id] = new Path2D(ringPath(PLATE_H_SHAPES[region.id]));
    return acc;
  },
  {} as Record<PlateHRegionId, Path2D>,
);

const OUTLINE_PATHS = PLATE_H_OUTLINE.map((ring) => new Path2D(ringPath(ring)));
const LAND_PATHS = PLATE_H_LAND.map((ring) => new Path2D(ringPath(ring)));

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const REGION_BOUNDS = PLATE_H_REGIONS.reduce(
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
    acc[region.id] = { minX, minY, maxX, maxY };
    return acc;
  },
  {} as Record<PlateHRegionId, Bounds>,
);

const regionById = (id: PlateHRegionId): PlateHRegion =>
  PLATE_H_REGIONS.find((region) => region.id === id)!;

interface Camera {
  cx: number;
  cy: number;
  scale: number;
}

const FULL_CAMERA: Camera = { cx: 500, cy: 320, scale: 1 };

function cameraFor(
  focus: PlateHRegionId | null,
  viewW: number,
  viewH: number,
): Camera {
  if (!focus) return FULL_CAMERA;
  const box = REGION_BOUNDS[focus];
  const pad = 44;
  const width = box.maxX - box.minX + pad * 2;
  const height = box.maxY - box.minY + pad * 2;
  const maxScale = focus === 'salatiga' ? 3.2 : 2.2;
  const scale = clamp(
    Math.min(viewW / width, viewH / height) * 0.92,
    1.08,
    maxScale,
  );
  return {
    cx: (box.minX + box.maxX) / 2,
    cy: (box.minY + box.maxY) / 2,
    scale,
  };
}

const lerpCamera = (from: Camera, to: Camera, t: number): Camera => ({
  cx: lerp(from.cx, to.cx, t),
  cy: lerp(from.cy, to.cy, t),
  scale: lerp(from.scale, to.scale, t),
});

/* ------------------------------------------------------------------ */
/* Paper texture                                                       */
/* ------------------------------------------------------------------ */

const paperPatterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getPaperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const cached = paperPatterns.get(ctx);
  if (cached) return cached;

  const size = 220;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  tctx.fillStyle = PAPER;
  tctx.fillRect(0, 0, size, size);

  const random = mulberry32(20201);
  for (let i = 0; i < 900; i++) {
    const x = random() * size;
    const y = random() * size;
    const dark = random() > 0.45;
    tctx.fillStyle = dark
      ? `rgba(37, 27, 19, ${0.02 + random() * 0.04})`
      : `rgba(255, 250, 236, ${0.03 + random() * 0.05})`;
    tctx.fillRect(x, y, 1 + random() * 1.4, 1 + random() * 1.4);
  }

  for (let i = 0; i < 26; i++) {
    const x = random() * size;
    const y = random() * size;
    tctx.strokeStyle = `rgba(37, 27, 19, ${0.018 + random() * 0.02})`;
    tctx.lineWidth = 0.6;
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + 10 + random() * 34, y + (random() - 0.5) * 5);
    tctx.stroke();
  }

  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) paperPatterns.set(ctx, pattern);
  return pattern;
}

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

function textWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  spacing: number,
): number {
  let width = 0;
  for (const char of text) width += ctx.measureText(char).width + spacing;
  return Math.max(0, width - spacing);
}

function drawTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: 'left' | 'center' | 'right' = 'left',
): void {
  const width = textWidth(ctx, text, spacing);
  let cursor =
    align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  for (const char of text) {
    ctx.fillText(char, cursor, y);
    cursor += ctx.measureText(char).width + spacing;
  }
}

function drawHaloText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  fill: string,
  halo: string = PAPER,
  haloWidth = 4,
  align: CanvasTextAlign = 'center',
): void {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = halo;
  ctx.lineWidth = haloWidth;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !current) {
      current = next;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);

  if (lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      let cut = last;
      while (cut.length > 4 && ctx.measureText(`${cut}...`).width > maxWidth) {
        cut = cut.slice(0, -1);
      }
      lines[maxLines - 1] = `${cut.trimEnd()}...`;
    }
  }

  return lines;
}

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface FrameLayout {
  format: VideoFormat;
  width: number;
  height: number;
  scale: number;
  sheet: Rect;
  rail: Rect | null;
  portrait: boolean;
  unit: number;
  offsetX: number;
  offsetY: number;
  viewW: number;
  viewH: number;
}

function buildLayout(
  format: VideoFormat,
  width: number,
  height: number,
): FrameLayout {
  const portrait = format === 'tiktok';
  const scale = portrait ? width / 720 : height / 720;

  if (portrait) {
    const margin = 36 * scale;
    const sheetW = width - margin * 2;
    const sheetH = sheetW / 1.5625;
    const sheet: Rect = {
      x: margin,
      y: 286 * scale,
      w: sheetW,
      h: sheetH,
    };
    const unit = Math.min(sheet.w / 1000, sheet.h / 640);
    return {
      format,
      width,
      height,
      scale,
      sheet,
      rail: null,
      portrait,
      unit,
      offsetX: sheet.x + (sheet.w - 1000 * unit) / 2,
      offsetY: sheet.y + (sheet.h - 640 * unit) / 2,
      viewW: sheet.w / unit,
      viewH: sheet.h / unit,
    };
  }

  const rail: Rect = {
    x: 40 * scale,
    y: 36 * scale,
    w: 300 * scale,
    h: height - 72 * scale,
  };
  const sheet: Rect = {
    x: 372 * scale,
    y: 36 * scale,
    w: width - 408 * scale,
    h: height - 72 * scale,
  };
  const unit = Math.min(sheet.w / 1000, sheet.h / 640);

  return {
    format,
    width,
    height,
    scale,
    sheet,
    rail,
    portrait,
    unit,
    offsetX: sheet.x + (sheet.w - 1000 * unit) / 2,
    offsetY: sheet.y + (sheet.h - 640 * unit) / 2,
    viewW: sheet.w / unit,
    viewH: sheet.h / unit,
  };
}

function project(
  layout: FrameLayout,
  camera: Camera,
  point: Point,
): { x: number; y: number } {
  return {
    x: layout.offsetX + layout.unit * (500 + camera.scale * (point[0] - camera.cx)),
    y: layout.offsetY + layout.unit * (320 + camera.scale * (point[1] - camera.cy)),
  };
}

/* ------------------------------------------------------------------ */
/* Map drawing                                                         */
/* ------------------------------------------------------------------ */

function drawSea(
  ctx: CanvasRenderingContext2D,
  time: number,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  ctx.setLineDash([4, 8]);
  ctx.lineDashOffset = -time * 7;
  ctx.beginPath();
  ctx.moveTo(352, 57);
  ctx.quadraticCurveTo(370, 52, 388, 57);
  ctx.quadraticCurveTo(406, 62, 424, 57);
  ctx.quadraticCurveTo(442, 52, 460, 57);
  ctx.quadraticCurveTo(478, 62, 496, 57);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(376, 65);
  ctx.quadraticCurveTo(390, 61, 404, 65);
  ctx.quadraticCurveTo(418, 69, 432, 65);
  ctx.quadraticCurveTo(446, 61, 460, 65);
  ctx.stroke();
  ctx.restore();
}

function drawCompass(ctx: CanvasRenderingContext2D, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(938, 86);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.lineTo(0, -10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.lineTo(-5, -6);
  ctx.lineTo(0, -9);
  ctx.lineTo(5, -6);
  ctx.closePath();
  ctx.fill();
  ctx.font = `10px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('U', 0, 43);
  ctx.restore();
}

function drawScaleBar(ctx: CanvasRenderingContext2D, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(214, 588);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(112, 0);
  ctx.stroke();
  ctx.lineWidth = 1;
  [0, 56, 112].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, -5);
    ctx.lineTo(x, 5);
    ctx.stroke();
  });
  ctx.font = `9px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('0', 0, 16);
  ctx.fillText('10', 56, 16);
  ctx.fillText('20 km', 112, 16);
  ctx.restore();
}

function drawHatch(
  ctx: CanvasRenderingContext2D,
  regionId: PlateHRegionId,
  alpha: number,
): void {
  const path = SHAPE_PATHS[regionId];
  const box = REGION_BOUNDS[regionId];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.clip(path);
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 0.9;
  const start = box.minX - (box.maxY - box.minY);
  const end = box.maxX + (box.maxY - box.minY);
  for (let x = start; x < end; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, box.minY - 8);
    ctx.lineTo(x + (box.maxY - box.minY) + 16, box.maxY + 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMap(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  camera: Camera,
  time: number,
  scene: RenderScene,
  localT: number,
  dimAmount: number,
  focus: PlateHRegionId | null,
): void {
  const { unit, offsetX, offsetY, sheet } = layout;

  ctx.save();
  ctx.beginPath();
  ctx.rect(sheet.x, sheet.y, sheet.w, sheet.h);
  ctx.clip();

  const pattern = getPaperPattern(ctx);
  ctx.fillStyle = pattern ?? PAPER;
  ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(unit, unit);
  ctx.translate(500, 320);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.cx, -camera.cy);

  ctx.fillStyle = 'rgba(168, 158, 134, 0.26)';
  LAND_PATHS.forEach((path) => ctx.fill(path));

  const groboganMorph = scene.scene.id === 'grobogan' ? localT : null;

  PLATE_H_REGIONS.forEach((region) => {
    if (region.id === 'grobogan') return;
    const active = focus === region.id;
    const dim = focus && !active ? dimAmount : 0;
    const path = SHAPE_PATHS[region.id];

    ctx.save();
    ctx.globalAlpha = 1 - dim * 0.62;
    ctx.fillStyle = active ? '#e4d4b6' : PAPER_DEEP;
    ctx.fill(path);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = (active ? 0.95 : 0.72) * (1 - dim * 0.7);
    ctx.strokeStyle = INK;
    ctx.lineWidth = active ? 2.6 : 1.5;
    ctx.lineJoin = 'round';
    ctx.stroke(path);
    ctx.restore();

    if (region.id === 'kendal') {
      drawHatch(ctx, 'kendal', 0.16 * (1 - dim * 0.7));
    }
  });

  const groboganActive = focus === 'grobogan';
  const groboganDim = focus && !groboganActive ? dimAmount : 0;
  ctx.save();
  ctx.globalAlpha = 1 - groboganDim * 0.62;
  ctx.fillStyle = groboganActive ? '#e9dcc0' : PAPER_PALE;
  ctx.fill(SHAPE_PATHS.grobogan);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = (groboganActive ? 0.9 : 0.62) * (1 - groboganDim * 0.7);
  ctx.strokeStyle = INK;
  ctx.lineWidth = groboganActive ? 2.4 : 1.5;
  ctx.setLineDash([6, 4]);
  ctx.stroke(SHAPE_PATHS.grobogan);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  OUTLINE_PATHS.forEach((path) => ctx.stroke(path));
  ctx.restore();

  drawSea(ctx, time, 0.22);

  ctx.save();
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = INK;
  ctx.font = `italic 13px ${DISPLAY}`;
  drawTracked(ctx, 'LAUT JAWA', 500, 40, 5, 'center');
  ctx.restore();

  const staticAlpha = focus ? 0 : 1;
  drawCompass(ctx, staticAlpha);
  drawScaleBar(ctx, staticAlpha);

  ctx.save();
  ctx.globalAlpha = focus === 'grobogan' ? 0.15 : 0.55;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 2]);
  ctx.beginPath();
  ctx.moveTo(690, 597);
  ctx.lineTo(712, 597);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `9px ${DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.fillText('Grobogan kini berplat K', 720, 600);
  ctx.restore();

  ctx.restore();

  PLATE_H_REGIONS.forEach((region) => {
    const dim = focus && focus !== region.id ? dimAmount : 0;
    drawBadge(ctx, layout, camera, region, {
      time,
      focus,
      dim,
      groboganMorph,
    });
  });

  ctx.restore();
}

interface BadgeOptions {
  time: number;
  focus: PlateHRegionId | null;
  dim: number;
  groboganMorph: number | null;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  camera: Camera,
  region: PlateHRegion,
  opts: BadgeOptions,
): void {
  const { time, focus, dim, groboganMorph } = opts;
  const { scale, sheet } = layout;
  const active = focus === region.id;
  const former = Boolean(region.formerLetter);
  const isKendal = region.id === 'kendal';
  const stroke = isKendal ? ACCENT : INK;
  const alpha = active ? 1 : clamp(1 - dim * 1.15);
  if (alpha <= 0.01) return;

  const bw = 94 * scale;
  const bh = 54 * scale;
  const nameFont = `700 ${10 * scale}px ${DISPLAY}`;
  const nameLabel = (layout.portrait
    ? region.name.replace('Kabupaten', 'Kab.')
    : region.name
  ).toUpperCase();
  ctx.save();
  ctx.font = nameFont;
  const nameW = ctx.measureText(nameLabel).width;
  ctx.restore();

  const projected = project(layout, camera, region.label);
  const pad = 12 * scale;
  const halfW = Math.max(bw, nameW) / 2 + pad;
  const halfH = bh / 2 + 28 * scale;
  const x = clamp(projected.x, sheet.x + halfW, sheet.x + sheet.w - halfW);
  const y = clamp(
    projected.y,
    sheet.y + halfH + 10 * scale,
    sheet.y + sheet.h - halfH,
  );

  if (region.anchor) {
    const anchor = project(layout, camera, region.anchor);
    const edge = x - bw / 2;
    ctx.save();
    ctx.globalAlpha = alpha * 0.7;
    ctx.strokeStyle = INK;
    ctx.setLineDash([3 * scale, 3 * scale]);
    ctx.lineWidth = 1 * scale;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(edge, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 2.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  if (former) {
    drawHaloText(
      ctx,
      'DULU H',
      0,
      -bh / 2 - 13 * scale,
      `700 ${9 * scale}px ${DISPLAY}`,
      'rgba(37, 27, 19, 0.55)',
      PAPER,
      3 * scale,
    );
  }

  if (active) {
    const pulse = 0.5 + 0.22 * Math.sin(time * 2.4);
    ctx.save();
    ctx.globalAlpha = alpha * pulse;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1 * scale;
    ctx.setLineDash([2 * scale, 4 * scale]);
    ctx.lineDashOffset = -time * 10 * scale;
    roundedRect(
      ctx,
      -bw / 2 - 7 * scale,
      -bh / 2 - 7 * scale,
      bw + 14 * scale,
      bh + 14 * scale,
      5 * scale,
    );
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#f3ead6';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = active ? 3 * scale : isKendal ? 2.2 * scale : 1.8 * scale;
  ctx.setLineDash(former ? [5 * scale, 3 * scale] : []);
  roundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 4 * scale);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  if (!former) {
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = alpha * 0.35;
    ctx.lineWidth = 1 * scale;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.17, -bh * 0.27);
    ctx.lineTo(-bw * 0.17, bh * 0.27);
    ctx.stroke();
    ctx.globalAlpha = alpha;

    drawHaloText(
      ctx,
      'H',
      -bw * 0.33,
      1 * scale,
      `700 ${15 * scale}px ${DISPLAY}`,
      stroke,
      PAPER,
      3 * scale,
    );
    drawHaloText(
      ctx,
      region.letter,
      bw * 0.17,
      1 * scale,
      `700 ${36 * scale}px ${DISPLAY}`,
      stroke,
      PAPER,
      4 * scale,
    );
  } else if (groboganMorph !== null && groboganMorph < 2.9) {
    const hAlpha = 1 - clamp((groboganMorph - 2.1) / 0.5);
    const kAlpha = clamp((groboganMorph - 1.7) / 0.5);
    if (hAlpha > 0.01) {
      ctx.globalAlpha = alpha * hAlpha;
      drawHaloText(
        ctx,
        'H',
        0,
        1 * scale,
        `700 ${38 * scale}px ${DISPLAY}`,
        INK,
        PAPER,
        4 * scale,
      );
    }
    if (kAlpha > 0.01) {
      ctx.globalAlpha = alpha * kAlpha;
      drawHaloText(
        ctx,
        'K',
        0,
        1 * scale,
        `700 ${38 * scale}px ${DISPLAY}`,
        INK,
        PAPER,
        4 * scale,
      );
    }
    const strike = clamp((groboganMorph - 1.1) / 0.45);
    if (strike > 0) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2.6 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-20 * scale, 2 * scale);
      ctx.lineTo((-20 + 40 * strike) * scale, 2 * scale);
      ctx.stroke();
    }
  } else {
    drawHaloText(
      ctx,
      'K',
      0,
      1 * scale,
      `700 ${38 * scale}px ${DISPLAY}`,
      INK,
      PAPER,
      4 * scale,
    );
  }

  ctx.globalAlpha = alpha * 0.86;
  drawHaloText(
    ctx,
    nameLabel,
    0,
    bh / 2 + 15 * scale,
    nameFont,
    INK,
    PAPER,
    3 * scale,
  );

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Frame composition                                                   */
/* ------------------------------------------------------------------ */

function drawFrameBorder(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
): void {
  const { width, height, scale } = layout;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 1.3 * scale;
  ctx.strokeRect(11 * scale, 11 * scale, width - 22 * scale, height - 22 * scale);
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 0.7 * scale;
  ctx.strokeRect(18 * scale, 18 * scale, width - 36 * scale, height - 36 * scale);
  ctx.restore();
}

function drawBrandRow(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  scene: RenderScene,
  index: number,
  total: number,
  alpha: number,
): void {
  const { scale, width, rail, portrait } = layout;
  const x = rail ? rail.x : 36 * scale;
  const y = rail ? rail.y : 40 * scale;

  ctx.save();
  ctx.globalAlpha = alpha;

  const box = 30 * scale;
  ctx.fillStyle = '#f1e8d4';
  ctx.strokeStyle = 'rgba(37, 27, 19, 0.55)';
  ctx.lineWidth = 1.2 * scale;
  ctx.fillRect(x, y, box, box);
  ctx.strokeRect(x, y, box, box);
  ctx.fillStyle = INK;
  ctx.font = `700 ${17 * scale}px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', x + box / 2, y + box / 2 + 1 * scale);

  ctx.fillStyle = 'rgba(37, 27, 19, 0.6)';
  ctx.font = `700 ${9 * scale}px ${DISPLAY}`;
  drawTracked(ctx, 'ATLAS PLAT H', x + box + 11 * scale, y + 10 * scale, 2 * scale);

  ctx.fillStyle = ACCENT;
  ctx.font = `700 ${9 * scale}px ${DISPLAY}`;
  drawTracked(
    ctx,
    scene.scene.kicker.toUpperCase(),
    x + box + 11 * scale,
    y + 27 * scale,
    1.6 * scale,
  );

  ctx.fillStyle = 'rgba(37, 27, 19, 0.42)';
  ctx.font = `700 ${10 * scale}px ${DISPLAY}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(
    `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`,
    portrait ? width - 36 * scale : x + (rail?.w ?? 0),
    y + 12 * scale,
  );

  ctx.strokeStyle = 'rgba(37, 27, 19, 0.22)';
  ctx.lineWidth = 1 * scale;
  ctx.beginPath();
  ctx.moveTo(x, y + 40 * scale);
  ctx.lineTo(portrait ? width - 36 * scale : x + (rail?.w ?? 0), y + 40 * scale);
  ctx.stroke();

  ctx.restore();
}

function drawTitleBlock(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  scene: RenderScene,
  alpha: number,
): void {
  const { scale, rail, portrait, width } = layout;
  const x = rail ? rail.x : 36 * scale;
  const y = rail ? rail.y + 74 * scale : 112 * scale;
  const maxWidth = rail ? rail.w : width - 72 * scale;
  const titleSize = portrait ? 37 * scale : 42 * scale;
  const titleLead = portrait ? 41 * scale : 46 * scale;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.font = `700 ${titleSize}px ${DISPLAY}`;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const lines = wrapText(ctx, scene.scene.title, maxWidth, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, x, y + i * titleLead);
  });

  const afterTitle = y + (lines.length - 1) * titleLead;
  ctx.fillStyle = ACCENT;
  ctx.font = `600 ${15 * scale}px ${TEXT}`;
  drawTracked(
    ctx,
    scene.scene.code.toUpperCase(),
    x,
    afterTitle + 28 * scale,
    1.8 * scale,
  );

  if (rail) {
    ctx.fillStyle = 'rgba(37, 27, 19, 0.68)';
    ctx.font = `italic ${15 * scale}px ${TEXT}`;
    ctx.textAlign = 'left';
    const noteLines = wrapText(ctx, scene.scene.note, rail.w, 3);
    noteLines.forEach((line, i) => {
      ctx.fillText(line, x, afterTitle + 58 * scale + i * 20 * scale);
    });
  }

  ctx.restore();
}

function drawRegionIndex(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  scene: RenderScene,
  alpha: number,
): void {
  const { rail, scale } = layout;
  if (!rail) return;

  const x = rail.x;
  const y0 = rail.y + 246 * scale;
  const rowH = 30 * scale;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = 'rgba(37, 27, 19, 0.45)';
  ctx.font = `700 ${8 * scale}px ${DISPLAY}`;
  drawTracked(ctx, 'INDEKS WILAYAH', x, y0, 1.6 * scale);

  PLATE_H_REGIONS.forEach((region, index) => {
    const active = scene.scene.focus === region.id;
    const rowY = y0 + 18 * scale + index * rowH;
    const box = 20 * scale;

    if (active) {
      ctx.fillStyle = 'rgba(154, 58, 34, 0.07)';
      ctx.fillRect(x - 6 * scale, rowY - 4 * scale, rail.w + 12 * scale, rowH - 4 * scale);
      ctx.fillStyle = ACCENT;
      ctx.fillRect(x - 6 * scale, rowY - 4 * scale, 2 * scale, rowH - 4 * scale);
    }

    ctx.strokeStyle = active ? ACCENT : 'rgba(37, 27, 19, 0.32)';
    ctx.lineWidth = 1 * scale;
    ctx.strokeRect(x, rowY, box, box);
    ctx.fillStyle = active ? ACCENT : INK;
    ctx.font = `700 ${11 * scale}px ${DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(region.letter, x + box / 2, rowY + box / 2 + 1 * scale);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = active ? ACCENT : 'rgba(37, 27, 19, 0.72)';
    ctx.font = `700 ${9.5 * scale}px ${DISPLAY}`;
    const label =
      region.id === 'grobogan'
        ? 'GROBOGAN'
        : region.name.toUpperCase();
    ctx.fillText(label, x + box + 10 * scale, rowY + box * 0.72);

    ctx.textAlign = 'right';
    ctx.fillStyle = active ? ACCENT : 'rgba(37, 27, 19, 0.4)';
    ctx.font = `700 ${8 * scale}px ${DISPLAY}`;
    ctx.fillText(
      region.id === 'grobogan' ? 'K' : `H-${region.letter}`,
      x + rail.w,
      rowY + box * 0.72,
    );
  });

  ctx.restore();
}

function drawPlateStrip(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  scene: RenderScene,
  alpha: number,
): void {
  const { scale, sheet, rail, portrait } = layout;
  const focus = scene.scene.focus;
  const region = focus ? regionById(focus) : null;
  const prefix = focus === 'grobogan' ? 'K' : 'H';
  const suffix = focus === 'grobogan' ? 'F' : region?.letter ?? 'D';
  const caption =
    focus === 'grobogan'
      ? 'DULU H, KINI K'
      : region
        ? region.name.toUpperCase()
        : 'CONTOH PLAT KENDAL';

  const x = rail ? rail.x : sheet.x;
  const w = rail ? rail.w : sheet.w;
  const h = (portrait ? 82 : 88) * scale;
  const y = rail
    ? rail.y + rail.h - 170 * scale
    : sheet.y + sheet.h + 22 * scale;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(243, 234, 214, 0.78)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(37, 27, 19, 0.38)';
  ctx.lineWidth = 1.2 * scale;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = 'rgba(37, 27, 19, 0.52)';
  ctx.font = `700 ${9 * scale}px ${DISPLAY}`;
  drawTracked(ctx, caption, x + 14 * scale, y + 17 * scale, 1.5 * scale);

  ctx.fillStyle = INK;
  ctx.font = `700 ${34 * scale}px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${prefix} 1234 ${suffix}`,
    x + w / 2,
    y + h * 0.55,
  );

  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.3 * scale;
  ctx.beginPath();
  ctx.moveTo(x + 14 * scale, y + h - 12 * scale);
  ctx.lineTo(x + 14 * scale + 56 * scale, y + h - 12 * scale);
  ctx.stroke();

  if (region) {
    ctx.fillStyle = 'rgba(37, 27, 19, 0.5)';
    ctx.font = `700 ${7.5 * scale}px ${DISPLAY}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(
      `SERI ${region.series.join(' · ')}`,
      x + w - 14 * scale,
      y + h - 11 * scale,
    );
  }

  ctx.restore();
}

function drawNoteCard(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  scene: RenderScene,
  alpha: number,
): void {
  if (!layout.portrait) return;
  const { scale, sheet } = layout;
  const x = sheet.x;
  const y = sheet.y + sheet.h + 22 * scale + 82 * scale + 28 * scale;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 34 * scale, y);
  ctx.stroke();

  ctx.fillStyle = 'rgba(37, 27, 19, 0.66)';
  ctx.font = `italic ${16 * scale}px ${TEXT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const lines = wrapText(ctx, scene.scene.note, sheet.w, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, x, y + 22 * scale + i * 21 * scale);
  });
  ctx.restore();
}

function activeChunk(scene: RenderScene, time: number): ChunkTiming | null {
  for (const chunk of scene.chunks) {
    if (time >= chunk.start && time < chunk.end) return chunk;
  }
  return null;
}

function drawSubtitle(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  scene: RenderScene,
  time: number,
): void {
  const { width, height, portrait, sheet, scale } = layout;
  const chunk = activeChunk(scene, time);
  if (!chunk) return;

  const fade = Math.min(
    clamp((time - chunk.start) / 0.14),
    clamp((chunk.end - time) / 0.14),
  );
  if (fade <= 0.01) return;

  const maxWidth = portrait
    ? width * 0.8
    : Math.min(sheet.w * 0.86, 780 * scale);
  const maxLines = portrait ? 3 : 2;
  let fontSize = (portrait ? 31 : 29) * scale;
  let lineHeight = fontSize * 1.34;
  let lines: string[] = [];
  let font = '';

  for (let attempt = 0; attempt < 5; attempt++) {
    font = `500 ${fontSize}px ${TEXT}`;
    ctx.save();
    ctx.font = font;
    lines = wrapText(ctx, chunk.text, maxWidth, maxLines);
    ctx.restore();
    if (lines.length < maxLines) break;
    fontSize *= 0.92;
    lineHeight = fontSize * 1.34;
  }

  const centerX = portrait ? width / 2 : sheet.x + sheet.w / 2;
  const bandW = Math.min(
    portrait ? width * 0.9 : sheet.w * 0.94,
    Math.max(...lines.map((line) => {
      ctx.save();
      ctx.font = font;
      const w = ctx.measureText(line).width;
      ctx.restore();
      return w;
    })) + (portrait ? 66 : 62) * scale,
  );
  const bandH = lines.length * lineHeight + (portrait ? 34 : 28) * scale;
  const bottom = portrait ? height - 200 * scale : height - 44 * scale;
  const bandX = centerX - bandW / 2;
  const bandY = bottom - bandH;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(243, 234, 214, 0.95)';
  ctx.fillRect(bandX, bandY, bandW, bandH);
  ctx.strokeStyle = 'rgba(37, 27, 19, 0.42)';
  ctx.lineWidth = 1 * scale;
  ctx.beginPath();
  ctx.moveTo(bandX, bandY);
  ctx.lineTo(bandX + bandW, bandY);
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.fillRect(bandX, bandY, 3 * scale, bandH);

  ctx.fillStyle = INK;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const firstY = bandY + bandH / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, centerX, firstY + i * lineHeight);
  });
  ctx.restore();
}

function drawProgress(
  ctx: CanvasRenderingContext2D,
  layout: FrameLayout,
  timeline: VideoTimeline,
  time: number,
): void {
  const { width, height, scale } = layout;
  const inset = 24 * scale;
  const y = height - 15 * scale;
  const w = width - inset * 2;

  ctx.save();
  ctx.fillStyle = 'rgba(37, 27, 19, 0.15)';
  ctx.fillRect(inset, y, w, 3 * scale);

  timeline.scenes.forEach((scene) => {
    const ratio = clamp(scene.start / Math.max(0.001, timeline.duration));
    ctx.fillStyle = 'rgba(37, 27, 19, 0.28)';
    ctx.fillRect(inset + w * ratio, y - 2 * scale, 1 * scale, 7 * scale);
  });

  ctx.fillStyle = ACCENT;
  ctx.fillRect(inset, y, w * clamp(time / Math.max(0.001, timeline.duration)), 3 * scale);

  ctx.fillStyle = 'rgba(37, 27, 19, 0.42)';
  ctx.font = `400 ${8 * scale}px ${TEXT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(
    'Batas: BPS 2020 via OCHA COD-AB, CC BY 3.0 IGO',
    width - inset,
    y - 7 * scale,
  );
  ctx.restore();
}

export function drawPlateHFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeline: VideoTimeline,
  time: number,
  format: VideoFormat,
): void {
  const layout = buildLayout(format, width, height);
  const scenes = timeline.scenes;
  if (scenes.length === 0) return;

  let index = 0;
  while (index < scenes.length - 1 && time >= scenes[index].end) index++;
  const current = scenes[index];
  const previous = index > 0 ? scenes[index - 1] : current;
  const localT = Math.max(0, time - current.start);

  const focusNow = current.scene.focus;
  const focusBefore = previous.scene.focus;

  const cameraTo = cameraFor(focusNow, layout.viewW, layout.viewH);
  const cameraFrom = cameraFor(focusBefore, layout.viewW, layout.viewH);
  const cameraT = easeInOut(clamp(localT / 1.15));
  const camera = lerpCamera(cameraFrom, cameraTo, cameraT);

  const dimAmount = focusNow
    ? easeOut(clamp(localT / 0.7))
    : focusBefore
      ? 1 - easeOut(clamp(localT / 0.9))
      : 0;

  const visualFocus = focusNow ?? (localT < 0.9 ? focusBefore : null);

  const pattern = getPaperPattern(ctx);
  ctx.fillStyle = pattern ?? PAPER;
  ctx.fillRect(0, 0, width, height);

  drawMap(
    ctx,
    layout,
    camera,
    time,
    current,
    localT,
    dimAmount,
    visualFocus,
  );

  // Archival frame around the map sheet.
  ctx.save();
  ctx.strokeStyle = 'rgba(37, 27, 19, 0.42)';
  ctx.lineWidth = 1.2 * layout.scale;
  ctx.strokeRect(layout.sheet.x, layout.sheet.y, layout.sheet.w, layout.sheet.h);
  ctx.strokeStyle = 'rgba(37, 27, 19, 0.16)';
  ctx.lineWidth = 0.7 * layout.scale;
  ctx.strokeRect(
    layout.sheet.x + 6 * layout.scale,
    layout.sheet.y + 6 * layout.scale,
    layout.sheet.w - 12 * layout.scale,
    layout.sheet.h - 12 * layout.scale,
  );
  ctx.restore();

  if (layout.rail) {
    ctx.save();
    ctx.strokeStyle = 'rgba(37, 27, 19, 0.24)';
    ctx.lineWidth = 1 * layout.scale;
    ctx.beginPath();
    ctx.moveTo(layout.sheet.x - 16 * layout.scale, layout.rail.y);
    ctx.lineTo(layout.sheet.x - 16 * layout.scale, layout.rail.y + layout.rail.h);
    ctx.stroke();
    ctx.restore();
  }

  drawFrameBorder(ctx, layout);

  const titleAlpha = easeOut(clamp(localT / 0.45));
  drawBrandRow(ctx, layout, current, index, scenes.length, titleAlpha);
  drawTitleBlock(ctx, layout, current, titleAlpha);
  drawRegionIndex(ctx, layout, current, titleAlpha);
  drawPlateStrip(ctx, layout, current, titleAlpha);
  drawNoteCard(ctx, layout, current, titleAlpha);
  drawSubtitle(ctx, layout, current, time);
  drawProgress(ctx, layout, timeline, time);

  const vignette = ctx.createRadialGradient(
    width / 2,
    height * 0.46,
    Math.min(width, height) * 0.22,
    width / 2,
    height * 0.46,
    Math.max(width, height) * 0.72,
  );
  vignette.addColorStop(0, 'rgba(37, 27, 19, 0)');
  vignette.addColorStop(1, 'rgba(37, 27, 19, 0.08)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}
