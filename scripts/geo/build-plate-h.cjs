const fs = require('fs');
const path = require('path');

/**
 * Plate H map sheet. The six kota/kabupaten of the former Karesidenan Semarang
 * (Kedungsepur), drawn from the same official BPS (2020) boundaries published
 * by OCHA on HDX (COD-AB Indonesia, CC BY 3.0 IGO) via @nusawilayah/geo-data.
 * Five still use the H prefix; Grobogan moved to K.
 */
const GEO = path.join(
  __dirname,
  '..',
  '..',
  'node_modules',
  '@nusawilayah',
  'geo-data',
  'dist',
  'kabupaten',
  '33.geojson',
);
const collection = JSON.parse(fs.readFileSync(GEO, 'utf8'));

const REGIONS = {
  '33.74': {
    id: 'semarang-kota',
    letter: 'A',
    name: 'Kota Semarang',
    kind: 'Kota',
    series: ['F', 'G', 'H', 'P', 'Q', 'R', 'S', 'W', 'Y', 'Z'],
  },
  '33.73': {
    id: 'salatiga',
    letter: 'B',
    name: 'Kota Salatiga',
    kind: 'Kota',
    series: ['K', 'O', 'T'],
  },
  '33.22': {
    id: 'semarang-kab',
    letter: 'C',
    name: 'Kabupaten Semarang',
    kind: 'Kabupaten',
    series: ['I', 'L', 'V'],
  },
  '33.24': {
    id: 'kendal',
    letter: 'D',
    name: 'Kabupaten Kendal',
    kind: 'Kabupaten',
    series: ['M', 'U'],
  },
  '33.21': {
    id: 'demak',
    letter: 'E',
    name: 'Kabupaten Demak',
    kind: 'Kabupaten',
    series: ['J', 'N'],
  },
  '33.15': {
    id: 'grobogan',
    letter: 'K',
    formerLetter: 'H',
    name: 'Kabupaten Grobogan',
    kind: 'Kabupaten',
    series: ['F', 'J', 'P', 'Z'],
  },
};

// GeoJSON stores [lon, lat]; the rest of the script works in [lat, lon].
const swap = (node) => (Array.isArray(node[0]) ? node.map(swap) : [node[1], node[0]]);

const collectRings = (node, out) => {
  if (!Array.isArray(node)) return;
  if (
    node.length > 2 &&
    Array.isArray(node[0]) &&
    node[0].length === 2 &&
    typeof node[0][0] === 'number'
  ) {
    out.push(node);
    return;
  }
  for (const child of node) collectRings(child, out);
};

const ringArea = (ring) => {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [y1, x1] = ring[i];
    const [y2, x2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a / 2);
};

const largestRing = (feature) => {
  const rings = [];
  collectRings(swap(feature.geometry.coordinates), rings);
  rings.sort((a, b) => ringArea(b) - ringArea(a));
  return rings[0];
};

const hFeatures = collection.features.filter((f) => REGIONS[f.properties.kode]);
if (hFeatures.length !== 6) throw new Error(`expected 6 Kedungsepur regions, got ${hFeatures.length}`);

const hRings = new Map();
for (const f of hFeatures) hRings.set(REGIONS[f.properties.kode].id, largestRing(f));

let minLon = 1e9;
let maxLon = -1e9;
let minLat = 1e9;
let maxLat = -1e9;
for (const ring of hRings.values()) {
  for (const [lat, lon] of ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
}
const latMid = (minLat + maxLat) / 2;
const kmLon = 111.32 * Math.cos((latMid * Math.PI) / 180);
const kmLat = 110.57;
const widthKm = (maxLon - minLon) * kmLon;
const heightKm = (maxLat - minLat) * kmLat;

const BOX = { x: 90, y: 60, w: 820, h: 500 };
const scale = Math.min(BOX.w / widthKm, BOX.h / heightKm);
const drawW = widthKm * scale;
const drawH = heightKm * scale;
const x0 = BOX.x + (BOX.w - drawW) / 2;
const y0 = BOX.y + (BOX.h - drawH) / 2;

const project = ([lat, lon]) => [
  Math.round((x0 + (lon - minLon) * kmLon * scale) * 10) / 10,
  Math.round((y0 + (maxLat - lat) * kmLat * scale) * 10) / 10,
];

const cleanRing = (ring) => {
  const pts = ring.map(project);
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
    pts.pop();
  }
  return pts;
};

const chaikin = (ring, iterations) => {
  let pts = ring;
  for (let it = 0; it < iterations; it++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      out.push([
        Math.round((p[0] * 0.75 + q[0] * 0.25) * 10) / 10,
        Math.round((p[1] * 0.75 + q[1] * 0.25) * 10) / 10,
      ]);
      out.push([
        Math.round((p[0] * 0.25 + q[0] * 0.75) * 10) / 10,
        Math.round((p[1] * 0.25 + q[1] * 0.75) * 10) / 10,
      ]);
    }
    pts = out;
  }
  return pts;
};

const pointInRing = (pt, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
};
const distToRing = (pt, ring) => {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    let t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    best = Math.min(best, Math.hypot(pt[0] - (a[0] + dx * t), pt[1] - (a[1] + dy * t)));
  }
  return best;
};
const centroid = (ring) => {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    const cross = x1 * y2 - x2 * y1;
    a += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  a *= 0.5;
  return [cx / (6 * a), cy / (6 * a)];
};
const poleOfInaccessibility = (ring) => {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const c = centroid(ring);
  if (pointInRing(c, ring) && distToRing(c, ring) > 8) return c;
  let best = c;
  let bestD = -1;
  const N = 40;
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= N; j++) {
      const pt = [minX + ((maxX - minX) * i) / N, minY + ((maxY - minY) * j) / N];
      if (!pointInRing(pt, ring)) continue;
      const d = distToRing(pt, ring);
      if (d > bestD) {
        bestD = d;
        best = pt;
      }
    }
  }
  return best;
};

const shapes = {};
for (const [code, region] of Object.entries(REGIONS)) {
  const feature = hFeatures.find((f) => f.properties.kode === code);
  const ring = cleanRing(largestRing(feature));
  shapes[region.id] = chaikin(ring, 1);
}

// One bold silhouette around the five areas that still use H, so they read as
// a single cartographic block. Grobogan is drawn separately with a dashed edge
// because it now belongs to the K region.
const pc = require('polygon-clipping');
const closeRing = (ring) => [...ring, ring[0]];
const currentRegions = Object.values(REGIONS).filter((region) => !region.formerLetter);
const merged = pc.union(
  ...currentRegions.map((region) => [[closeRing(shapes[region.id])]]),
);
merged.sort((a, b) => ringArea(a[0]) - ringArea(b[0]));
const outline = merged.map((poly) => {
  const ring = poly[0].slice(0, -1).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  return ring;
});
console.log('outline rings', outline.length);

const labels = {};
for (const [id, ring] of Object.entries(shapes)) {
  const c = poleOfInaccessibility(ring);
  labels[id] = [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10];
}

// Hand-tuned label anchors so the plate badges sit inside the readable part of
// each region and the Salatiga badge can use a leader line.
const LABEL_OVERRIDES = {
  'semarang-kota': [392, 252],
  salatiga: [540, 505],
  'semarang-kab': [440, 410],
  kendal: [250, 285],
  demak: [528, 191],
  grobogan: [712, 319],
};
for (const [id, pos] of Object.entries(LABEL_OVERRIDES)) labels[id] = pos;

const anchors = {
  salatiga: [
    Math.round(poleOfInaccessibility(shapes.salatiga)[0] * 10) / 10,
    Math.round(poleOfInaccessibility(shapes.salatiga)[1] * 10) / 10,
  ],
};

// The rest of Central Java becomes a pale context wash behind the six. Union
// every kabupaten ring so the wash reads as one landmass without digitisation
// slivers or internal seams.
const context = [];
for (const f of collection.features) {
  if (REGIONS[f.properties.kode]) continue;
  const rings = [];
  collectRings(swap(f.geometry.coordinates), rings);
  rings.sort((a, b) => ringArea(b) - ringArea(a));
  const ring = cleanRing(rings[0]);
  if (ring.length >= 3) context.push(chaikin(ring, 1));
}
const landUnion = pc.union(
  ...[...Object.values(shapes), ...context].map((ring) => [[closeRing(ring)]]),
);
const land = landUnion.map((poly) => {
  const ring = poly[0].slice(0, -1).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  return ring;
});
console.log('land rings', land.length);

const fmtPts = (pts) => '[' + pts.map((p) => `[${p[0]}, ${p[1]}]`).join(', ') + ']';
const fmtStr = (value) => JSON.stringify(value);

let out = '';
out += '// Generated from BPS (2020) kabupaten/kota boundaries published by OCHA on HDX\n';
out += '// (COD-AB Indonesia, CC BY 3.0 IGO) via @nusawilayah/geo-data.\n';
out += '// Do not hand-edit coordinates: run scripts/geo/build-plate-h.cjs to regenerate.\n';
out += "import type { Point } from './kendalData';\n\n";
out += 'export type PlateHRegionId =\n';
for (const region of Object.values(REGIONS)) out += `  | '${region.id}'\n`;
out = out.replace(/\n$/, ';\n\n');
out += 'export interface PlateHRegion {\n';
out += '  id: PlateHRegionId;\n';
out += '  letter: string;\n';
out += '  formerLetter?: string;\n';
out += '  name: string;\n';
out += "  kind: 'Kota' | 'Kabupaten';\n";
out += '  series: string[];\n';
out += '  label: Point;\n';
out += '  anchor?: Point;\n';
out += '}\n\n';
out += 'export const PLATE_H_REGIONS: PlateHRegion[] = [\n';
for (const region of Object.values(REGIONS)) {
  const anchor = anchors[region.id];
  out += '  {\n';
  out += `    id: '${region.id}',\n`;
  out += `    letter: '${region.letter}',\n`;
  if (region.formerLetter) out += `    formerLetter: '${region.formerLetter}',\n`;
  out += `    name: '${region.name}',\n`;
  out += `    kind: '${region.kind}',\n`;
  out += `    series: ${fmtStr(region.series)},\n`;
  out += `    label: [${labels[region.id][0]}, ${labels[region.id][1]}],\n`;
  if (anchor) out += `    anchor: [${anchor[0]}, ${anchor[1]}],\n`;
  out += '  },\n';
}
out += '];\n\n';
out += 'export const PLATE_H_SHAPES: Record<PlateHRegionId, Point[]> = {\n';
for (const region of Object.values(REGIONS)) {
  out += `  '${region.id}': ${fmtPts(shapes[region.id])},\n`;
}
out += '};\n\n';
out += 'export const PLATE_H_OUTLINE: Point[][] = [\n';
for (const ring of outline) out += `  ${fmtPts(ring)},\n`;
out += '];\n\n';
out += 'export const PLATE_H_LAND: Point[][] = [\n';
for (const ring of land) out += `  ${fmtPts(ring)},\n`;
out += '];\n';

const outPath = path.join(__dirname, '..', '..', 'src', 'data', 'plateHGeo.ts');
fs.writeFileSync(outPath, out, 'utf8');

console.log('bbox', { minLon, maxLon, minLat, maxLat, widthKm, heightKm });
console.log('scale', scale.toFixed(3), 'draw', drawW.toFixed(1), drawH.toFixed(1), 'origin', x0.toFixed(1), y0.toFixed(1));
for (const region of Object.values(REGIONS)) {
  console.log(region.id, 'label', labels[region.id].join(','), 'pts', shapes[region.id].length);
}
console.log('context rings', context.length, 'wrote', outPath, out.length, 'bytes');
