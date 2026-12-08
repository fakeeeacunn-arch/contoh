const fs = require('fs');
const path = require('path');

/**
 * Official BPS (2020) kecamatan boundaries published by OCHA on HDX
 * (COD-AB Indonesia, CC BY 3.0 IGO), packaged as GeoJSON by
 * @nusawilayah/geo-data and keyed by Kemendagri kode.
 */
const GEO = path.join(
  __dirname,
  '..',
  '..',
  'node_modules',
  '@nusawilayah',
  'geo-data',
  'dist',
  'kecamatan',
  '33.geojson',
);
const collection = JSON.parse(fs.readFileSync(GEO, 'utf8'));

// GeoJSON stores [lon, lat]; the rest of this script works in [lat, lon].
const swap = (node) => (Array.isArray(node[0]) ? node.map(swap) : [node[1], node[0]]);

const rows = collection.features.map((feature) => ({
  code: feature.properties.kode,
  name: feature.properties.nama,
  geom: swap(feature.geometry.coordinates),
}));
console.log('rows', rows.length);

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

const ID_BY_CODE = {
  '33.24.01': 'plantungan',
  '33.24.02': 'pageruyung',
  '33.24.03': 'sukorejo',
  '33.24.04': 'patean',
  '33.24.05': 'singorojo',
  '33.24.06': 'limbangan',
  '33.24.07': 'boja',
  '33.24.08': 'kaliwungu',
  '33.24.09': 'brangsong',
  '33.24.10': 'pegandon',
  '33.24.11': 'gemuh',
  '33.24.12': 'weleri',
  '33.24.13': 'cepiring',
  '33.24.14': 'patebon',
  '33.24.15': 'kendal',
  '33.24.16': 'rowosari',
  '33.24.17': 'kangkung',
  '33.24.18': 'ringinarum',
  '33.24.19': 'ngampel',
  '33.24.20': 'kals',
  '33.74.14': 'mijen',
  '33.74.16': 'tugu',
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

const kendalRows = rows.filter((r) => ID_BY_CODE[r.code]);
console.log('kendal rows', kendalRows.length);

const chosen = new Map();
for (const r of kendalRows) {
  const rings = [];
  collectRings(r.geom, rings);
  const sorted = rings.map((ring) => ({ ring, area: ringArea(ring) })).sort((a, b) => b.area - a.area);
  if (sorted.length > 1) {
    console.log(
      'multi',
      r.code,
      r.name,
      sorted.map((s) => Math.round(s.area * 1e6)).join(' / '),
    );
  }
  chosen.set(r.code, sorted[0].ring);
}

let minLon = 1e9, maxLon = -1e9, minLat = 1e9, maxLat = -1e9;
for (const r of kendalRows) {
  for (const [lat, lon] of chosen.get(r.code)) {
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
console.log('bbox', { minLon, maxLon, minLat, maxLat, widthKm, heightKm });

const BOX = { x: 150, y: 135, w: 700, h: 485 };
const scale = Math.min(BOX.w / widthKm, BOX.h / heightKm);
const drawW = widthKm * scale;
const drawH = heightKm * scale;
const x0 = BOX.x + (BOX.w - drawW) / 2;
const y0 = BOX.y + (BOX.h - drawH) / 2;
console.log('scale px/km', scale.toFixed(3), 'draw', drawW.toFixed(1), drawH.toFixed(1), 'origin', x0.toFixed(1), y0.toFixed(1));

const project = ([lat, lon]) => [
  Math.round((x0 + (lon - minLon) * kmLon * scale) * 10) / 10,
  Math.round((y0 + (maxLat - lat) * kmLat * scale) * 10) / 10,
];

const cleanRing = (ring) => {
  const pts = ring.map(project);
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  return pts;
};

const shapes = {};
for (const r of kendalRows) {
  shapes[ID_BY_CODE[r.code]] = cleanRing(chosen.get(r.code));
}

const pc = require('polygon-clipping');
const closeRing = (ring) => {
  if (ring.length === 0) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) return ring;
  return [...ring, first];
};
const polyArea = (poly) => ringArea(poly[0]) - poly.slice(1).reduce((s, h) => s + ringArea(h), 0);
const toGeom = (ring) => [[closeRing(ring)]];
const roundRing = (ring) =>
  ring
    .slice(0, ring.length - 1)
    .map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);

/**
 * Historic Tugu also covered present-day Ngaliyan. Merge the two rings first;
 * the seamless pass below trims the result against every other district.
 */
const mergeSource = rows.find((r) => r.code === '33.74.15');
if (!mergeSource) throw new Error('Ngaliyan geometry missing');
{
  const rings = [];
  collectRings(mergeSource.geom, rings);
  rings.sort((x, y) => ringArea(y) - ringArea(x));
  const ngaliyan = closeRing(cleanRing(rings[0]));
  const merged = pc.union(toGeom(shapes.tugu), toGeom(ngaliyan));
  merged.sort((a, b) => polyArea(b) - polyArea(a));
  if (!merged.length) throw new Error('Tugu merge produced no polygon');
  shapes.tugu = roundRing(merged[0][0]);
}

const neighborCodes = {
  batang: '33.25.',
  temanggung: '33.23.',
  kabSemarang: '33.22.',
  kotaSemarang: '33.74.',
};
const neighbors = {};
for (const [key, prefix] of Object.entries(neighborCodes)) {
  const rings = [];
  for (const r of rows) {
    if (!r.code.startsWith(prefix)) continue;
    const raw = [];
    collectRings(r.geom, raw);
    for (const ring of raw) {
      if (ringArea(ring) < 1e-7) continue;
      rings.push(cleanRing(ring));
    }
  }
  // Merge the kecamatan rings of each neighbouring regency so their internal
  // digitisation seams cannot show through the backdrop wash.
  const merged = pc.union(...rings.map((ring) => toGeom(ring)));
  neighbors[key] = merged.map((poly) => roundRing(poly[0]));
  console.log(key, 'rings', rings.length, 'merged', neighbors[key].length);
}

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
  let a = 0, cx = 0, cy = 0;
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
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const c = centroid(ring);
  if (pointInRing(c, ring) && distToRing(c, ring) > 8) return c;
  let best = c, bestD = -1;
  const N = 30;
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= N; j++) {
      const pt = [minX + ((maxX - minX) * i) / N, minY + ((maxY - minY) * j) / N];
      if (!pointInRing(pt, ring)) continue;
      const d = distToRing(pt, ring);
      if (d > bestD) { bestD = d; best = pt; }
    }
  }
  return best;
};

/**
 * Seamless partition. The source dataset digitizes every kecamatan on its own,
 * so neighbours overlap in places and leave enclosed slivers in others. Claim
 * overlaps in a fixed order, then hand each enclosed hole to its nearest
 * district. The result tiles the regency without gaps or double coverage.
 */
const districtIds = Object.keys(shapes);
const claimed = [];
for (const id of districtIds) {
  let geom = toGeom(shapes[id]);
  if (claimed.length) geom = pc.difference(geom, claimed);
  geom = geom.filter((poly) => polyArea(poly) > 0.2);
  geom.sort((a, b) => polyArea(b) - polyArea(a));
  if (!geom.length) throw new Error(`district ${id} vanished during overlap cleanup`);
  if (geom.length > 1) {
    console.log('fragment', id, geom.length, 'dropped area', polyArea(geom[1]).toFixed(1));
  }
  shapes[id] = roundRing(geom[0][0]);
  claimed.push(geom[0]);
}

const allUnion = pc.union(...districtIds.map((id) => toGeom(shapes[id])));
const footprint = pc.union(...allUnion.map((poly) => [poly[0]]));
const gapArea = (gaps) => gaps.reduce((s, poly) => s + polyArea(poly), 0);

for (let pass = 0; pass < 4; pass++) {
  const gaps = pc
    .difference(footprint, ...districtIds.map((id) => toGeom(shapes[id])))
    .filter((poly) => polyArea(poly) > 0.1);
  if (!gaps.length) break;
  console.log('gap pass', pass, 'polygons', gaps.length, 'area', gapArea(gaps).toFixed(1));
  for (const gap of gaps) {
    const candidates = districtIds
      .map((id) => {
        let d = Infinity;
        for (const pt of gap[0]) d = Math.min(d, distToRing(pt, shapes[id]));
        return { id, d };
      })
      .sort((a, b) => a.d - b.d);
    let absorbed = false;
    for (const { id, d } of candidates) {
      const before = ringArea(shapes[id]);
      const merged = pc.union(toGeom(shapes[id]), gap);
      merged.sort((a, b) => polyArea(b) - polyArea(a));
      const gained = polyArea(merged[0]) - before;
      if (merged.length === 1 && gained > polyArea(gap) * 0.5) {
        shapes[id] = roundRing(merged[0][0]);
        absorbed = true;
        break;
      }
      if (d < 0.5) {
        console.log(
          'not absorbed by adjacent',
          id,
          'gap area',
          polyArea(gap).toFixed(1),
          'polys',
          merged.length,
          'gained',
          gained.toFixed(1),
        );
      }
    }
    if (!absorbed) {
      const xs = gap[0].map((p) => p[0]);
      const ys = gap[0].map((p) => p[1]);
      console.log(
        'unabsorbed gap',
        polyArea(gap).toFixed(1),
        'bbox',
        Math.min(...xs).toFixed(1),
        Math.min(...ys).toFixed(1),
        Math.max(...xs).toFixed(1),
        Math.max(...ys).toFixed(1),
        'pts',
        gap[0].length,
      );
    }
  }
}

{
  const rest = pc.difference(footprint, ...districtIds.map((id) => toGeom(shapes[id])));
  console.log('residual gap', gapArea(rest).toFixed(2), 'polygons', rest.length);
}

/**
 * Chaikin corner cutting. The source rings are sparse (some kecamatan have a
 * dozen vertices), which looks like a saw blade once the regency border is
 * drawn bold. Smoothing is local, so shared edges stay watertight.
 */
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
for (const id of districtIds) shapes[id] = chaikin(shapes[id], 1);

// Split seams: index runs on the child ring that face the parent district.
const SEAM_PAIRS = {
  sukorejo: 'pageruyung',
  rowosari: 'weleri',
  kangkung: 'cepiring',
  ringinarum: 'gemuh',
  ngampel: 'pegandon',
  kals: 'kaliwungu',
};
const seamRun = (child, parent) => {
  const ring = shapes[child];
  const near = ring.map((pt) => distToRing(pt, shapes[parent]) < 6);
  const n = near.length;
  let best = { len: 0, start: 0 };
  for (let i = 0; i < n; i++) {
    if (!near[i]) continue;
    let len = 0;
    while (len < n && near[(i + len) % n]) len++;
    if (len > best.len) best = { len, start: i };
  }
  const out = [];
  for (let k = 0; k < best.len; k++) out.push((best.start + k) % n);
  return out;
};
const SEAM_INDEX = {};
for (const [child, parent] of Object.entries(SEAM_PAIRS)) {
  SEAM_INDEX[child] = seamRun(child, parent);
  console.log('seam', child, 'vs', parent, 'indices', SEAM_INDEX[child].join(','));
}

const labels = {};
const areas = {};
for (const id of Object.keys(shapes)) {
  const ring = shapes[id];
  const c = poleOfInaccessibility(ring);
  labels[id] = [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10];
  areas[id] = ringArea(ring);
}
const areaVals = Object.values(areas).sort((a, b) => a - b);
const median = areaVals[Math.floor(areaVals.length / 2)];
for (const id of Object.keys(shapes)) {
  console.log(
    id.padEnd(12),
    'pts',
    String(shapes[id].length).padStart(2),
    'area',
    Math.round(areas[id]).toString().padStart(6),
    'label',
    labels[id].join(','),
  );
}
console.log('median area', median);

const fmtPts = (pts) => '[' + pts.map((p) => `[${p[0]}, ${p[1]}]`).join(', ') + ']';

// Hand-tuned nudges so neighbouring labels do not collide on the canvas.
const LABEL_OVERRIDES = {
  ngampel: [543, 334],
  kals: [652, 377],
  weleri: [398, 330],
  ringinarum: [455, 352],
  gemuh: [446, 411],
};
for (const [id, pos] of Object.entries(LABEL_OVERRIDES)) {
  if (labels[id]) labels[id] = pos;
}
const labelScale = (area) =>
  Math.round(Math.min(0.97, Math.max(0.7, 0.7 + ((Math.sqrt(area) - 45) / 100) * 0.28)) * 100) / 100;
let out = '';
out += '// Generated from BPS (2020) kecamatan boundaries published by OCHA on HDX\n';
out += '// (COD-AB Indonesia, CC BY 3.0 IGO) via @nusawilayah/geo-data.\n';
out += '// Do not hand-edit coordinates: run scripts/geo/build.cjs to regenerate.\n';
out += "import type { Point } from './kendalData';\n\n";
out += 'export const DISTRICT_SHAPES: Record<string, Point[]> = {\n';
for (const id of Object.keys(shapes)) out += `  ${id}: ${fmtPts(shapes[id])},\n`;
out += '};\n\n';
out += 'export const DISTRICT_LABELS: Record<string, Point> = {\n';
for (const id of Object.keys(labels)) out += `  ${id}: [${labels[id][0]}, ${labels[id][1]}],\n`;
out += '};\n\n';
out += 'export const DISTRICT_AREAS: Record<string, number> = {\n';
for (const id of Object.keys(areas)) out += `  ${id}: ${Math.round(areas[id])},\n`;
out += '};\n\n';
out += 'export const DISTRICT_LABEL_SCALE: Record<string, number> = {\n';
for (const id of Object.keys(areas)) out += `  ${id}: ${labelScale(areas[id])},\n`;
out += '};\n\n';
out += 'export const SPLIT_SEAMS: Record<string, Point[]> = {\n';
for (const id of Object.keys(SEAM_INDEX)) {
  out += `  ${id}: ${fmtPts(SEAM_INDEX[id].map((i) => shapes[id][i]))},\n`;
}
out += '};\n\n';
out += 'export const NEIGHBOR_SHAPES: Record<string, Point[][]> = {\n';
for (const key of Object.keys(neighbors)) {
  out += `  ${key}: [\n`;
  for (const ring of neighbors[key]) out += `    ${fmtPts(ring)},\n`;
  out += '  ],\n';
}
out += '};\n';

const outPath = path.join(__dirname, '..', '..', 'src', 'data', 'kendalGeo.ts');
fs.writeFileSync(outPath, out, 'utf8');
console.log('wrote', outPath, out.length, 'bytes');
