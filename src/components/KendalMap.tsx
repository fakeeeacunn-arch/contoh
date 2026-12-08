import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DISTRICTS, District, Era, Point } from '../data/kendalData';
import {
  buildOrganicPolygonPath,
  buildSeamCubicChain,
  easeCinematicRiver,
  edgeKey,
  evalGrowingCubicSeam,
} from '../utils/bezierMorph';
import {
  GEO_BACKDROP_BOUNDS,
  GEO_RIVER_BOUNDS,
  GEO_TOPO_BOUNDS,
  GeoLayerBounds,
  drawStaticNeighborRegencies,
  drawStaticRivers,
  drawStaticTopographicContours,
} from '../utils/staticGeoLayer';

interface KendalMapProps {
  era: Era;
  eraIndex: number;
  prevEraIndex: number;
  morphTriggerId: number;
  hasBoundaryMorph: boolean;
  paused?: boolean;
  showCallouts: boolean;
  activeTargetPoint?: Point | null;
  onComputedTransform?: (transform: {
    tx: number;
    ty: number;
    scale: number;
    width: number;
    height: number;
  }) => void;
  onMorphMilestone?: () => void;
  onMorphComplete?: () => void;
}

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

// District hues kept, saturation capped, blended toward paper: archive hand-tinting, not UI swatches.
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

const MORPH_DURATION_MS = 1550;
const DISTRICT_BY_ID = new Map(DISTRICTS.map((d) => [d.id, d]));
const SORTED_DISTRICTS = [...DISTRICTS].sort((a, b) => a.labelPos[1] - b.labelPos[1]);

function hexToRgb(hex: string): [number, number, number] {
  const rgbMatch = hex.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hexToRgbStr(hex: string): [number, number, number] {
  return hexToRgb(hex);
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  if (t <= 0) return hexA;
  if (t >= 1) return hexB;
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${b})`;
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
  return '#251b13';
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
  const fill = isTransferred ? '#153140' : isSplit ? archiveTone(dist.color) : archiveTone(parent?.color ?? dist.color);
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

/** Renders static geographic features once onto a cached offscreen-backed canvas */
const CachedStaticGeoCanvas = memo(function CachedStaticGeoCanvas({
  bounds,
  rasterScale,
  draw,
}: {
  bounds: GeoLayerBounds;
  rasterScale: number;
  draw: (ctx: CanvasRenderingContext2D, offsetX: number, offsetY: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pixelW = Math.round(bounds.width * rasterScale);
    const pixelH = Math.round(bounds.height * rasterScale);
    if (canvas.width !== pixelW) canvas.width = pixelW;
    if (canvas.height !== pixelH) canvas.height = pixelH;

    let cancelled = false;
    const render = () => {
      if (cancelled) return;
      ctx.setTransform(rasterScale, 0, 0, rasterScale, 0, 0);
      ctx.clearRect(0, 0, bounds.width, bounds.height);
      draw(ctx, -bounds.x, -bounds.y);
    };

    render();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(render).catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [bounds, rasterScale, draw]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{
        left: `${bounds.x}px`,
        top: `${bounds.y}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`,
      }}
    />
  );
});

export const KendalMap = memo(function KendalMap({
  era,
  eraIndex,
  prevEraIndex,
  morphTriggerId,
  hasBoundaryMorph,
  paused = false,
  showCallouts,
  activeTargetPoint = null,
  onComputedTransform,
  onMorphMilestone,
  onMorphComplete,
}: KendalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 1000, height: 700 });
  const [morphingActive, setMorphingActive] = useState(false);

  // Direct SVG element refs for 60 FPS rAF updates without React re-renders
  const shadowRefs = useRef<Record<string, SVGPathElement | null>>({});
  const cliffRefs = useRef<Record<string, SVGPathElement | null>>({});
  const basePathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const revealPathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const revealCircleRefs = useRef<Record<string, SVGCircleElement | null>>({});
  const shimmerRefs = useRef<Record<string, SVGPathElement | null>>({});
  const labelRefs = useRef<Record<string, SVGTextElement | null>>({});
  const seamGlowRefs = useRef<(SVGPathElement | null)[]>([]);
  const seamCoreRefs = useRef<(SVGPathElement | null)[]>([]);
  const seamTipRefs = useRef<(SVGCircleElement | null)[]>([]);

  const progressRef = useRef(hasBoundaryMorph ? 0 : 1);
  const morphingActiveRef = useRef(false);
  const morphLoopStateRef = useRef({
    elapsedMs: 0,
    lastNow: 0,
    milestoneSent: false,
    running: false,
  });
  const rafRef = useRef<number>(0);
  const callbacksRef = useRef({ onMorphMilestone, onMorphComplete });
  callbacksRef.current = { onMorphMilestone, onMorphComplete };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const transform = useMemo(() => {
    const baseScale = Math.min(size.width / 820, size.height / 620);
    const scale = Math.max(0.45, baseScale * era.focus.zoom);
    const tx = size.width / 2 - era.focus.cx * scale;
    const ty = size.height * 0.48 - era.focus.cy * scale;
    return { tx, ty, scale, width: size.width, height: size.height };
  }, [size, era.focus]);

  useEffect(() => {
    onComputedTransform?.(transform);
  }, [transform, onComputedTransform]);

  const zoomFactor = Math.min(1, Math.max(0, (era.focus.zoom - 1.04) / 0.62));

  // Precompute seam edges and organic alternating curve directions once per era
  const { activeEdges, edgeSeedMap, districtHasActiveEdge, districtMorphSpecs } = useMemo(() => {
    const edges = new Set<string>();
    const seeds = new Map<string, number>();

    era.splitSeams.forEach((seam) => {
      for (let i = 0; i < seam.points.length - 1; i++) {
        const key = edgeKey(seam.points[i], seam.points[i + 1]);
        edges.add(key);
        seeds.set(key, i % 2 === 0 ? 1 : -1);
      }
    });

    const touchedIds = new Set<string>();
    SORTED_DISTRICTS.forEach((dist) => {
      for (let i = 0; i < dist.pts.length; i++) {
        const a = dist.pts[i];
        const b = dist.pts[(i + 1) % dist.pts.length];
        if (edges.has(edgeKey(a, b))) {
          touchedIds.add(dist.id);
          break;
        }
      }
    });

    const specs = new Map(
      SORTED_DISTRICTS.map((dist) => {
        const prevState = getDistrictStateAtEra(dist, prevEraIndex);
        const nextState = getDistrictStateAtEra(dist, eraIndex);
        const isSplittingHere = !prevState.isSplit && nextState.isSplit;
        const isTransferringHere = !prevState.isTransferred && nextState.isTransferred;
        const parent = dist.parentId ? DISTRICT_BY_ID.get(dist.parentId) : undefined;
        const startElev =
          !prevState.isSplit && parent ? getElevationFactor(parent) : getElevationFactor(dist);
        const endElev =
          !nextState.isSplit && parent ? getElevationFactor(parent) : getElevationFactor(dist);
        const { origin, maxRadius } = isSplittingHere
          ? findDistrictRevealOrigin(dist, era)
          : { origin: dist.labelPos, maxRadius: 80 };

        return [
          dist.id,
          {
            prevState,
            nextState,
            isSplittingHere,
            isTransferringHere,
            startElev,
            endElev,
            origin,
            maxRadius,
            staticPathD: buildOrganicPolygonPath(dist.pts, edges, 0, seeds),
          },
        ];
      }),
    );

    return {
      activeEdges: edges,
      edgeSeedMap: seeds,
      districtHasActiveEdge: touchedIds,
      districtMorphSpecs: specs,
    };
  }, [era, eraIndex, prevEraIndex]);

  // Union silhouette used for the bold regency border and the land underlay.
  const landPathD = useMemo(
    () => SORTED_DISTRICTS.map((d) => districtMorphSpecs.get(d.id)!.staticPathD).join(' '),
    [districtMorphSpecs],
  );

  const applyMorphFrameRef = useRef<(eased: number, isMorphingNow: boolean) => void>(() => {});

  applyMorphFrameRef.current = (eased: number, isMorphingNow: boolean) => {
    progressRef.current = eased;

    // Peak S-curve river flex in mid-transition, settling cleanly to 0 at end
    const flexAmount =
      hasBoundaryMorph && eased > 0 && eased < 1
        ? Math.sin(eased * Math.PI) * (1 - eased * 0.16)
        : 0;

    // 1. Update District Polygons & 2.5D Relief
    for (const dist of SORTED_DISTRICTS) {
      const spec = districtMorphSpecs.get(dist.id);
      if (!spec) continue;

      const { prevState, nextState, isSplittingHere, startElev, endElev, maxRadius } = spec;
      const touchesSeam = districtHasActiveEdge.has(dist.id);
      const pathD =
        touchesSeam && Math.abs(flexAmount) > 0.002
          ? buildOrganicPolygonPath(dist.pts, activeEdges, flexAmount, edgeSeedMap)
          : spec.staticPathD;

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
      // Districts sit flat at rest so their borders stay watertight. The 2.5D
      // lift only appears while a boundary morph is running, then settles back
      // to zero instead of leaving each kecamatan floating on its own shadow.
      const depth = isMorphingNow ? Math.sin(Math.PI * eased) : 0;
      const liftY = depth * (1.4 + currentElev * 6.2) * (1 - transferredAlpha * 0.52);

      const shadowDx = depth * (1.6 + currentElev * 4.2);
      const shadowDy = depth * (2.4 + currentElev * 5.8);

      const effectiveFill = isSplittingHere
        ? prevState.fill
        : lerpHex(prevState.fill, nextState.fill, eased);
      const cliffColor = darkenColor(
        isSplittingHere ? lerpHex(prevState.fill, nextState.fill, eased) : effectiveFill,
        0.82,
      );

      let strokeColor = `rgba(37,27,19,${(0.46 * splitAlpha).toFixed(2)})`;
      let strokeWidth = 1.0;

      if (isSplittingHere) {
        // Base polygon stays fused with parent color until clipped reveal wave sweeps over
        strokeColor = prevState.fill;
        strokeWidth = 1.2;
      } else if (splitAlpha < 0.05) {
        strokeColor = effectiveFill;
        strokeWidth = 1.2;
      } else if (era.highlightIds.includes(dist.id) && eased > 0.25 && eased < 0.99) {
        strokeColor = ACCENT;
        strokeWidth = 2.4;
      } else if (transferredAlpha > 0.5) {
        strokeColor = `rgba(154, 58, 34, ${(0.52 * transferredAlpha).toFixed(2)})`;
        strokeWidth = 1.4;
      }

      const shadowEl = shadowRefs.current[dist.id];
      if (shadowEl) {
        if (touchesSeam) shadowEl.setAttribute('d', pathD);
        const baseShadowOpacity = depth * (0.09 + currentElev * 0.11);
        shadowEl.setAttribute('fill', `rgba(37, 27, 19, ${baseShadowOpacity.toFixed(2)})`);
        shadowEl.setAttribute('transform', `translate(${shadowDx.toFixed(1)}, ${shadowDy.toFixed(1)})`);
      }

      const cliffEl = cliffRefs.current[dist.id];
      if (cliffEl) {
        if (touchesSeam) cliffEl.setAttribute('d', pathD);
        cliffEl.setAttribute('fill', cliffColor);
        cliffEl.setAttribute(
          'transform',
          `translate(0, ${(depth * Math.max(0.5, 1.8 - liftY * 0.2)).toFixed(1)})`,
        );
      }

      const baseEl = basePathRefs.current[dist.id];
      if (baseEl) {
        if (touchesSeam) baseEl.setAttribute('d', pathD);
        baseEl.setAttribute('fill', effectiveFill);
        baseEl.setAttribute(
          'fill-opacity',
          transferredAlpha > 0.5
            ? '0.88'
            : era.highlightIds.includes(dist.id) && eased > 0.25
              ? '0.98'
              : '0.92',
        );
        baseEl.setAttribute('stroke', strokeColor);
        baseEl.setAttribute('stroke-width', String(strokeWidth));
        if (transferredAlpha > 0.65) {
          baseEl.setAttribute('stroke-dasharray', '5 3');
        } else if (splitAlpha > 0.5) {
          baseEl.setAttribute('stroke-dasharray', '5 3.5');
        } else {
          baseEl.removeAttribute('stroke-dasharray');
        }
        baseEl.setAttribute('transform', `translate(0, ${(-liftY).toFixed(1)})`);
      }

      // Organic progressive color bloom clipped from seam origin for splitting child districts
      if (isSplittingHere) {
        const revealEl = revealPathRefs.current[dist.id];
        const circleEl = revealCircleRefs.current[dist.id];
        const revealSpan = Math.min(1, Math.max(0, (eased - 0.06) / 0.88));
        const revealEase = 1 - Math.pow(1 - revealSpan, 3);
        const radius = maxRadius * revealEase;

        if (circleEl) {
          circleEl.setAttribute('r', radius.toFixed(1));
        }
        if (revealEl) {
          if (touchesSeam) revealEl.setAttribute('d', pathD);
          revealEl.setAttribute('transform', `translate(0, ${(-liftY).toFixed(1)})`);
          revealEl.setAttribute(
            'stroke',
            `rgba(37,27,19,${(0.42 * Math.min(1, eased * 1.15)).toFixed(2)})`,
          );
          revealEl.setAttribute('stroke-width', '1.05');
          revealEl.style.opacity = eased <= 0.02 ? '0' : '1';
        }
      }

      // Golden shimmer border
      const shimmerEl = shimmerRefs.current[dist.id];
      if (shimmerEl) {
        if (touchesSeam) shimmerEl.setAttribute('d', pathD);
        shimmerEl.setAttribute('transform', `translate(0, ${(-liftY).toFixed(1)})`);
        const showShimmer =
          era.highlightIds.includes(dist.id) &&
          eased >= 0.72 &&
          (nextState.isSplit || eased < 0.8);
        shimmerEl.setAttribute('opacity', showShimmer ? '0.72' : '0');
      }

      // District label sync
      const labelEl = labelRefs.current[dist.id];
      if (labelEl) {
        const labelOpacity =
          prevState.isSplit === nextState.isSplit
            ? nextState.isSplit
              ? 1
              : 0
            : nextState.isSplit
              ? Math.max(0, (eased - 0.32) / 0.68)
              : Math.max(0, 1 - eased * 1.4);

        const isTransferred =
          nextState.isTransferred && (prevState.isTransferred || eased > 0.55);

        let rawLabelY = dist.labelPos[1];
        if (dist.id === 'pageruyung') {
          const sukoSpec = districtMorphSpecs.get('sukorejo');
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

        labelEl.setAttribute('y', (rawLabelY - liftY).toFixed(1));
        labelEl.setAttribute('opacity', labelOpacity.toFixed(2));
        labelEl.setAttribute('fill', isTransferred ? ACCENT : INK);
        labelEl.setAttribute(
          'stroke',
          isTransferred ? 'rgba(233, 223, 201, 0.95)' : 'rgba(233, 223, 201, 0.94)',
        );
      }
    }

    // 2. Update Growing Cubic Bezier River Split Seams via De Casteljau
    era.splitSeams.forEach((seam, idx) => {
      const glowEl = seamGlowRefs.current[idx];
      const coreEl = seamCoreRefs.current[idx];
      const tipEl = seamTipRefs.current[idx];

      if (!isMorphingNow || eased <= 0.002 || eased >= 1) {
        if (glowEl) glowEl.setAttribute('d', '');
        if (coreEl) coreEl.setAttribute('d', '');
        if (tipEl) tipEl.setAttribute('opacity', '0');
        return;
      }

      const growRatio = Math.min(1, eased * 1.16);
      const fadeOut = eased > 0.78 ? Math.max(0, 1 - (eased - 0.78) / 0.22) : Math.min(1, eased * 5);

      const chain = buildSeamCubicChain(seam.points, flexAmount, edgeSeedMap);
      const { d, tip } = evalGrowingCubicSeam(chain, growRatio);

      if (glowEl) {
        glowEl.setAttribute('d', d);
        glowEl.style.opacity = fadeOut.toFixed(3);
      }
      if (coreEl) {
        coreEl.setAttribute('d', d);
        coreEl.style.opacity = fadeOut.toFixed(3);
      }
      if (tipEl && tip) {
        const tipFade = growRatio < 0.96 ? fadeOut : fadeOut * (1 - (growRatio - 0.96) / 0.04);
        tipEl.setAttribute('cx', tip[0].toFixed(1));
        tipEl.setAttribute('cy', tip[1].toFixed(1));
        tipEl.setAttribute('opacity', Math.max(0, tipFade).toFixed(2));
      }
    });
  };

  // Reset to t=0 cleanly when entering a new era awaiting its focus-pan morph trigger
  useLayoutEffect(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    morphLoopStateRef.current = { elapsedMs: 0, lastNow: 0, milestoneSent: false, running: false };
    morphingActiveRef.current = false;
    setMorphingActive(false);
    progressRef.current = hasBoundaryMorph ? 0 : 1;
    applyMorphFrameRef.current(progressRef.current, false);
  }, [eraIndex, prevEraIndex, hasBoundaryMorph]);

  // Synchronously re-apply current rAF frame after any React commit (e.g. showCallouts at 72%)
  useLayoutEffect(() => {
    applyMorphFrameRef.current(progressRef.current, morphingActiveRef.current);
  }, [showCallouts, morphingActive, activeTargetPoint, zoomFactor]);

  // Initialize morph run state when morphTriggerId fires after camera focus pan
  useEffect(() => {
    if (!hasBoundaryMorph || morphTriggerId === 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      morphLoopStateRef.current.running = false;
      morphingActiveRef.current = false;
      setMorphingActive(false);
      progressRef.current = 1;
      applyMorphFrameRef.current(1, false);
      callbacksRef.current.onMorphMilestone?.();
      callbacksRef.current.onMorphComplete?.();
      return;
    }

    morphLoopStateRef.current = {
      elapsedMs: 0,
      lastNow: performance.now(),
      milestoneSent: false,
      running: true,
    };
    morphingActiveRef.current = true;
    setMorphingActive(true);

    return () => {
      morphLoopStateRef.current.running = false;
      morphingActiveRef.current = false;
    };
  }, [morphTriggerId, hasBoundaryMorph]);

  // Drive or pause the 60 FPS rAF Bezier morph loop cleanly
  useEffect(() => {
    const state = morphLoopStateRef.current;
    if (!state.running || paused) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      return;
    }

    let cancelled = false;
    state.lastNow = performance.now();

    const step = (now: number) => {
      if (cancelled || !state.running) return;
      state.elapsedMs += Math.max(0, now - state.lastNow);
      state.lastNow = now;

      const raw = Math.min(1, state.elapsedMs / MORPH_DURATION_MS);
      const eased = easeCinematicRiver(raw);

      applyMorphFrameRef.current(eased, raw < 1);

      if (!state.milestoneSent && eased >= 0.72) {
        state.milestoneSent = true;
        callbacksRef.current.onMorphMilestone?.();
      }

      if (raw < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = 0;
        state.running = false;
        morphingActiveRef.current = false;
        setMorphingActive(false);
        applyMorphFrameRef.current(1, false);
        callbacksRef.current.onMorphComplete?.();
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      cancelled = true;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [morphTriggerId, hasBoundaryMorph, paused]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden select-none"
    >
      <div
        className="absolute top-0 left-0 h-[720px] w-[1000px] origin-top-left will-change-transform"
        style={{
          transform: `translate3d(${transform.tx}px, ${transform.ty}px, 0) scale(${transform.scale})`,
          transition: 'transform 0.9s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Cached Static Backdrop Layer: Neighbor Regencies & Java Sea Title */}
        <CachedStaticGeoCanvas
          bounds={GEO_BACKDROP_BOUNDS}
          rasterScale={2}
          draw={drawStaticNeighborRegencies}
        />

        {/* Lower SVG Layer: Animated Sea Waves + Morphing District Polygons & Shimmer */}
        <svg
          className="relative block h-[720px] w-[1000px] overflow-visible"
          viewBox="0 0 1000 720"
          width={1000}
          height={720}
          role="img"
          aria-label="Peta sejarah pemekaran wilayah Kabupaten Kendal"
        >
          <defs>
            {SORTED_DISTRICTS.map((dist) => {
              const spec = districtMorphSpecs.get(dist.id);
              if (!spec?.isSplittingHere) return null;
              return (
                <clipPath
                  key={`reveal-clip-${dist.id}`}
                  id={`reveal-clip-${dist.id}`}
                  clipPathUnits="userSpaceOnUse"
                >
                  <circle
                    ref={(el) => {
                      revealCircleRefs.current[dist.id] = el;
                    }}
                    cx={spec.origin[0]}
                    cy={spec.origin[1]}
                    r={0}
                  />
                </clipPath>
              );
            })}
            <clipPath id="outside-kendal" clipPathUnits="userSpaceOnUse">
              <path
                d={`M -40 -40 H 1040 V 760 H -40 Z ${landPathD}`}
                clipRule="evenodd"
              />
            </clipPath>
          </defs>

          {/* Land underlay: closes hairline gaps between independently simplified district borders */}
          <path
            d={landPathD}
            fill="#dccdaf"
            className="pointer-events-none"
          />

          {/* Regency silhouette: bold archive border drawn outside the land mask,
              so internal kecamatan edges stay light and dashed like the reference. */}
          <g
            clipPath="url(#outside-kendal)"
            className="pointer-events-none"
            opacity={morphingActive ? 0 : 1}
            style={{ transition: 'opacity 0.45s ease' }}
          >
            {SORTED_DISTRICTS.map((dist) => (
              <path
                key={`outline-glow-${dist.id}`}
                d={districtMorphSpecs.get(dist.id)!.staticPathD}
                fill="none"
                stroke="rgba(154, 58, 34, 0.15)"
                strokeWidth={9}
                strokeLinejoin="round"
              />
            ))}
            {SORTED_DISTRICTS.map((dist) => (
              <path
                key={`outline-ink-${dist.id}`}
                d={districtMorphSpecs.get(dist.id)!.staticPathD}
                fill="none"
                stroke="rgba(37, 27, 19, 0.82)"
                strokeWidth={4.6}
                strokeLinejoin="round"
              />
            ))}
          </g>

          {/* Morphed District Paths with 2.5D Geographic Elevation Relief (North -> South) */}
          <g>
            {SORTED_DISTRICTS.map((dist) => {
              const spec = districtMorphSpecs.get(dist.id)!;
              const { prevState, isSplittingHere, staticPathD } = spec;

              return (
                <g key={dist.id}>
                  <path
                    ref={(el) => {
                      shadowRefs.current[dist.id] = el;
                    }}
                    d={staticPathD}
                    fill="rgba(37, 27, 19, 0)"
                    className="pointer-events-none"
                    transform="translate(0, 0)"
                  />
                  <path
                    ref={(el) => {
                      cliffRefs.current[dist.id] = el;
                    }}
                    d={staticPathD}
                    fill={darkenColor(prevState.fill, 0.82)}
                    fillOpacity={0.94}
                    className="pointer-events-none"
                    transform="translate(0, 0)"
                  />
                  <path
                    ref={(el) => {
                      basePathRefs.current[dist.id] = el;
                    }}
                    d={staticPathD}
                    fill={prevState.fill}
                    fillOpacity={0.92}
                    stroke={prevState.isSplit ? 'rgba(37,27,19,0.46)' : prevState.fill}
                    strokeWidth={1.0}
                    strokeDasharray={prevState.isSplit ? '5 3.5' : undefined}
                    strokeLinejoin="round"
                    className="pointer-events-none"
                    transform="translate(0, 0)"
                  />
                  {isSplittingHere && (
                    <path
                      ref={(el) => {
                        revealPathRefs.current[dist.id] = el;
                      }}
                      d={staticPathD}
                      fill={archiveTone(dist.color)}
                      fillOpacity={0.95}
                      stroke="rgba(37,27,19,0.46)"
                      strokeWidth={1.0}
                      strokeLinejoin="round"
                      clipPath={`url(#reveal-clip-${dist.id})`}
                      className="pointer-events-none"
                      transform="translate(0, 0)"
                      style={{ opacity: 0 }}
                    />
                  )}
                </g>
              );
            })}
          </g>

          {/* Single static rust outline on highlighted districts */}
          <g className="pointer-events-none">
            {SORTED_DISTRICTS.map((dist) => {
              const spec = districtMorphSpecs.get(dist.id)!;
              return (
                <path
                  key={`shimmer-${dist.id}`}
                  ref={(el) => {
                    shimmerRefs.current[dist.id] = el;
                  }}
                  d={spec.staticPathD}
                  fill="none"
                  stroke={ACCENT}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0}
                />
              );
            })}
          </g>
        </svg>

        {/* Cached Static Midground Layer: Topographic Contours + Elevation Labels + Rivers */}
        <CachedStaticGeoCanvas
          bounds={GEO_TOPO_BOUNDS}
          rasterScale={2.5}
          draw={drawStaticTopographicContours}
        />
        <CachedStaticGeoCanvas
          bounds={GEO_RIVER_BOUNDS}
          rasterScale={2.5}
          draw={drawStaticRivers}
        />

        {/* Upper SVG Overlay: Growing Split Seams + District Labels + Spotlight Ring */}
        <svg
          className="pointer-events-none absolute top-0 left-0 h-[720px] w-[1000px] overflow-visible"
          viewBox="0 0 1000 720"
          width={1000}
          height={720}
          aria-hidden="true"
        >
          {/* Growing Cubic Bezier River-Like Split Seam Overlay */}
          <g className="pointer-events-none" transform="translate(0, 0)">
            {era.splitSeams.map((seam, idx) => (
              <g key={`${era.id}-seam-${idx}`}>
                <path
                  ref={(el) => {
                    seamGlowRefs.current[idx] = el;
                  }}
                  d=""
                  fill="none"
                  stroke={ACCENT}
                  strokeWidth={7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.44}
                />
                <path
                  ref={(el) => {
                    seamCoreRefs.current[idx] = el;
                  }}
                  d=""
                  fill="none"
                  stroke="rgba(37, 27, 19, 0.55)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  ref={(el) => {
                    seamTipRefs.current[idx] = el;
                  }}
                  cx={seam.points[0][0]}
                  cy={seam.points[0][1]}
                  r={4.2}
                  fill="#e9dfc9"
                  stroke={ACCENT}
                  strokeWidth={2}
                  opacity={0}
                />
              </g>
            ))}
          </g>

          {/* Glowing Spotlight Target Ring where Joni is pointing */}
          {activeTargetPoint && (
            <g
              className="pointer-events-none"
              style={{
                transform: `translate(${activeTargetPoint[0]}px, ${activeTargetPoint[1].toFixed(1)}px)`,
                transition: 'transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <circle r={28} fill="rgba(154, 58, 34, 0.12)" />
              <circle
                r={22}
                fill="none"
                stroke={ACCENT}
                strokeWidth={2.2}
                className=""
              />
              <circle
                r={13}
                fill="none"
                stroke="rgba(37, 27, 19, 0.55)"
                strokeWidth={1.6}
                strokeDasharray="4 3"
                opacity={0.85}
              />
              <circle r={3.6} fill={ACCENT} stroke={INK} strokeWidth={1.3} />
            </g>
          )}

          {/* Zoom-Adaptive District Labels drawn above the spotlight so the
              ring never masks a district name. */}
          <g className="pointer-events-none">
            {SORTED_DISTRICTS.map((dist) => {
              const baseScale = dist.labelScale ?? 0.9;
              const adaptiveFontSize = 9.8 * (baseScale + (1.02 - baseScale) * zoomFactor);

              return (
                <text
                  key={`label-${dist.id}`}
                  ref={(el) => {
                    labelRefs.current[dist.id] = el;
                  }}
                  x={dist.labelPos[0]}
                  y={dist.labelPos[1]}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={adaptiveFontSize}
                  fontWeight={800}
                  fill={INK}
                  stroke="rgba(233, 223, 201, 0.94)"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  opacity={0}
                  style={{
                    paintOrder: 'stroke fill',
                    transition: 'font-size 0.75s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {dist.name}
                </text>
              );
            })}
          </g>
        </svg>

        {/* Callout speech bubbles inside map coordinate space */}
        {showCallouts && (
          <div className="pointer-events-none absolute top-0 left-0 h-[720px] w-[1000px] overflow-visible">
            {era.callouts.map((c) => {
              const toneColor = c.tone === 'emerald' ? SEA : ACCENT;

              return (
                <div
                  key={`${era.id}-${c.id}`}
                  className="animate-callout-pop absolute z-20"
                  style={{ left: `${c.x}px`, top: `${c.y}px` }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      background: PAPER,
                      border: `1.5px solid ${INK}`,
                      borderLeft: `4px solid ${toneColor}`,
                      borderRadius: 2,
                      padding: '4px 9px',
                      fontFamily: TEXT_FONT,
                      fontSize: 11,
                      fontWeight: 700,
                      lineHeight: 1.3,
                      color: INK,
                      whiteSpace: 'nowrap',
                      boxShadow: '0 1px 0 rgba(37, 27, 19, 0.2)',
                    }}
                  >
                    {c.text}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});
