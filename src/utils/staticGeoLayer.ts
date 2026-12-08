import { DISTRICTS, Point } from '../data/kendalData';
import { NEIGHBOR_SHAPES } from '../data/kendalGeo';
import { buildOrganicPolygonPath } from './bezierMorph';

export interface GeoLayerBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const GEO_BACKDROP_BOUNDS: GeoLayerBounds = {
  x: -260,
  y: 0,
  width: 1540,
  height: 940,
};

export const GEO_TOPO_BOUNDS: GeoLayerBounds = {
  x: 120,
  y: 125,
  width: 710,
  height: 500,
};

export const GEO_RIVER_BOUNDS: GeoLayerBounds = {
  x: 130,
  y: 130,
  width: 415,
  height: 375,
};

const SORTED_DISTRICTS = [...DISTRICTS].sort((a, b) => a.labelPos[1] - b.labelPos[1]);

function ringsToPath(rings: Point[][]): string {
  let d = '';
  for (const ring of rings) {
    if (ring.length < 3) continue;
    d += `M ${ring[0][0]},${ring[0][1]}`;
    for (let i = 1; i < ring.length; i++) d += ` L ${ring[i][0]},${ring[i][1]}`;
    d += ' Z ';
  }
  return d;
}

export const STATIC_NEIGHBOR_PATHS = {
  batang: new Path2D(ringsToPath(NEIGHBOR_SHAPES.batang)),
  temanggung: new Path2D(ringsToPath(NEIGHBOR_SHAPES.temanggung)),
  kabSemarang: new Path2D(ringsToPath(NEIGHBOR_SHAPES.kabSemarang)),
  kotaSemarang: new Path2D(ringsToPath(NEIGHBOR_SHAPES.kotaSemarang)),
};

export const CONTOUR_PATHS: { p: Path2D; stroke: string; width: number }[] = [
  { p: new Path2D('M 140,510 Q 178,472 222,482 Q 236,522 204,552 Q 164,568 142,538 Z'), stroke: 'rgba(68, 34, 12, 0.42)', width: 1.05 },
  { p: new Path2D('M 155,514 Q 182,486 210,494 Q 220,520 198,542 Q 170,552 155,530 Z'), stroke: 'rgba(154, 58, 34, 0.45)', width: 1.25 },
  { p: new Path2D('M 170,516 Q 186,502 200,508 Q 204,522 192,532 Q 178,536 170,524 Z'), stroke: 'rgba(68, 34, 12, 0.44)', width: 0.95 },
  { p: new Path2D('M 234,536 Q 262,484 316,478 Q 344,504 328,532 Q 282,554 234,536 Z'), stroke: 'rgba(68, 34, 12, 0.42)', width: 1.05 },
  { p: new Path2D('M 252,530 Q 274,496 310,494 Q 326,512 314,530 Q 282,544 252,530 Z'), stroke: 'rgba(154, 58, 34, 0.46)', width: 1.3 },
  { p: new Path2D('M 270,524 Q 284,508 302,508 Q 310,518 300,528 Q 284,534 270,524 Z'), stroke: 'rgba(68, 34, 12, 0.45)', width: 1.0 },
  { p: new Path2D('M 358,476 Q 408,444 468,464 Q 478,494 432,506 Q 374,506 358,476 Z'), stroke: 'rgba(68, 34, 12, 0.4)', width: 1.0 },
  { p: new Path2D('M 378,476 Q 412,456 448,470 Q 452,488 422,494 Q 388,494 378,476 Z'), stroke: 'rgba(154, 58, 34, 0.42)', width: 1.2 },
  { p: new Path2D('M 488,478 Q 545,442 612,468 Q 624,514 574,528 Q 508,522 488,478 Z'), stroke: 'rgba(68, 34, 12, 0.4)', width: 1.0 },
  { p: new Path2D('M 514,482 Q 554,458 594,478 Q 600,506 566,514 Q 526,510 514,482 Z'), stroke: 'rgba(154, 58, 34, 0.44)', width: 1.25 },
  { p: new Path2D('M 538,486 Q 558,474 578,486 Q 578,500 558,502 Q 540,498 538,486 Z'), stroke: 'rgba(68, 34, 12, 0.42)', width: 0.95 },
  { p: new Path2D('M 632,516 Q 694,480 768,502 Q 778,568 732,606 Q 664,606 632,516 Z'), stroke: 'rgba(68, 34, 12, 0.44)', width: 1.05 },
  { p: new Path2D('M 648,530 Q 698,496 758,518 Q 766,568 726,598 Q 670,596 648,530 Z'), stroke: 'rgba(154, 58, 34, 0.48)', width: 1.35 },
  { p: new Path2D('M 664,544 Q 702,514 748,534 Q 752,570 720,590 Q 678,588 664,544 Z'), stroke: 'rgba(68, 34, 12, 0.46)', width: 1.05 },
  { p: new Path2D('M 680,558 Q 706,536 736,550 Q 738,574 714,584 Q 688,582 680,558 Z'), stroke: 'rgba(154, 58, 34, 0.48)', width: 1.25 },
  { p: new Path2D('M 695,568 Q 710,556 724,564 Q 722,576 708,578 Q 696,576 695,568 Z'), stroke: 'rgba(68, 34, 12, 0.46)', width: 0.95 },
];

export const RIVER_PATHS: { p: Path2D; width: number }[] = [];

export const KENDAL_LAND_CLIP = (() => {
  const combined = new Path2D();
  for (const dist of SORTED_DISTRICTS) {
    combined.addPath(new Path2D(buildOrganicPolygonPath(dist.pts, new Set(), 0)));
  }
  return combined;
})();

const ELEVATION_LABELS: [string, number, number][] = [
  ['10m', 522, 176],
  ['120m', 450, 325],
  ['350m', 252, 422],
  ['700m', 306, 534],
  ['950m', 734, 592],
];

export function drawStaticNeighborLabels(
  ctx: CanvasRenderingContext2D,
  clamp?: {
    minX: number;
    maxX: number;
    minY?: number;
    maxY?: number;
    skipOut?: boolean;
  },
): void {
  ctx.save();
  const spacingCtx = ctx as CanvasRenderingContext2D & { letterSpacing: string };
  spacingCtx.letterSpacing = '1.4px';
  ctx.font = '700 11px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(222, 208, 179, 0.85)';

  const drawLabel = (text: string, x: number, y: number, fill: string) => {
    const half = ctx.measureText(text).width / 2 + 4;
    if (clamp?.skipOut) {
      if (
        x < clamp.minX + half ||
        x > clamp.maxX - half ||
        (clamp.minY !== undefined && y < clamp.minY) ||
        (clamp.maxY !== undefined && y > clamp.maxY)
      ) {
        return;
      }
    }
    let drawX = x;
    if (clamp) {
      drawX = Math.min(clamp.maxX - half, Math.max(clamp.minX + half, x));
    }
    ctx.strokeText(text, drawX, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, drawX, y);
  };

  drawLabel('KAB. BATANG', 84, 392, 'rgba(37, 27, 19, 0.62)');
  drawLabel('KAB. TEMANGGUNG', 380, 652, 'rgba(37, 27, 19, 0.62)');
  drawLabel('KAB. SEMARANG', 862, 585, 'rgba(37, 27, 19, 0.62)');
  drawLabel('KOTA SEMARANG', 905, 360, 'rgba(154, 58, 34, 0.82)');
  spacingCtx.letterSpacing = '0px';

  ctx.font = 'italic 700 13px "Book Antiqua", Georgia, serif';
  ctx.fillStyle = 'rgba(37, 27, 19, 0.38)';
  ctx.fillText('L a u t   J a w a', 510, 132);
  ctx.restore();
}

export function drawStaticNeighborRegencies(
  ctx: CanvasRenderingContext2D,
  offsetX = 0,
  offsetY = 0,
  drawLabels = true,
): void {
  ctx.save();
  if (offsetX !== 0 || offsetY !== 0) {
    ctx.translate(offsetX, offsetY);
  }

  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.4;
  // Neighbouring regencies are a deeper khaki than any Kendal district. The
  // old tan sat too close to the yellow districts, which made Patebon and
  // Mijen look like holes punched through the regency.
  ctx.fillStyle = 'rgba(168, 158, 134, 0.97)';
  ctx.strokeStyle = 'rgba(168, 158, 134, 0.97)';
  for (const p of [
    STATIC_NEIGHBOR_PATHS.batang,
    STATIC_NEIGHBOR_PATHS.temanggung,
    STATIC_NEIGHBOR_PATHS.kabSemarang,
  ]) {
    ctx.fill(p);
    ctx.stroke(p);
  }
  ctx.fillStyle = 'rgba(152, 142, 119, 0.98)';
  ctx.strokeStyle = 'rgba(152, 142, 119, 0.98)';
  ctx.fill(STATIC_NEIGHBOR_PATHS.kotaSemarang);
  ctx.stroke(STATIC_NEIGHBOR_PATHS.kotaSemarang);

  if (drawLabels) {
    drawStaticNeighborLabels(ctx);
  }
  ctx.restore();
}

export function drawStaticTopographicContours(
  ctx: CanvasRenderingContext2D,
  offsetX = 0,
  offsetY = 0,
): void {
  ctx.save();
  ctx.translate(offsetX, offsetY - 3.8);
  ctx.clip(KENDAL_LAND_CLIP);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const c of CONTOUR_PATHS) {
    ctx.strokeStyle = c.stroke;
    ctx.lineWidth = c.width;
    ctx.stroke(c.p);
  }
  ctx.font = 'italic 700 6px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(48, 22, 6, 0.4)';
  ctx.fillStyle = 'rgba(120, 96, 70, 0.55)';
  for (const [label, lx, ly] of ELEVATION_LABELS) {
    ctx.strokeText(label, lx, ly);
    ctx.fillText(label, lx, ly);
  }
  ctx.restore();
}

export function drawStaticRivers(
  ctx: CanvasRenderingContext2D,
  offsetX = 0,
  offsetY = 0,
): void {
  ctx.save();
  ctx.translate(offsetX, offsetY - 3.2);
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = '#5f7a74';
  ctx.lineCap = 'round';
  for (const r of RIVER_PATHS) {
    ctx.lineWidth = r.width;
    ctx.stroke(r.p);
  }
  ctx.restore();
}
