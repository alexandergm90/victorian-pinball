import {
  APRONS,
  BUILD_MARGIN,
  DRAIN_GAP,
  DISPENSER_ZONE,
  DRAIN_BAND_Y,
  FIXED_PEGS,
  FIXED_PEG_R,
  FLIPPER_MIN_Y,
  MARBLE_R,
  WORLD_H,
  WORLD_W,
} from './constants';
import { DEFS } from './defs';
import { obbCorners, pointPolyDistance, polysOverlap } from './geom';
import type { Placement, Vec } from './types';

export function footprintPoly(p: Placement, pad = 0): Vec[] {
  const f = DEFS[p.type].footprint;
  return obbCorners(p.x, p.y, f.w + pad * 2, f.h + pad * 2, p.rot);
}

export interface PlacementCheck {
  ok: boolean;
  reason?: string;
}

/**
 * Validate one placement against the cabinet and the other installed parts.
 * `others` should not include `p` itself.
 */
export function checkPlacement(p: Placement, others: Placement[]): PlacementCheck {
  const poly = footprintPoly(p);
  for (const c of poly) {
    if (c.x < BUILD_MARGIN || c.x > WORLD_W - BUILD_MARGIN || c.y < BUILD_MARGIN || c.y > WORLD_H - 0.05) {
      return { ok: false, reason: 'Must sit inside the cabinet' };
    }
  }
  const dz = DISPENSER_ZONE;
  const dzPoly: Vec[] = [
    { x: dz.x0, y: dz.y0 },
    { x: dz.x1, y: dz.y0 },
    { x: dz.x1, y: dz.y1 },
    { x: dz.x0, y: dz.y1 },
  ];
  if (polysOverlap(poly, dzPoly)) return { ok: false, reason: 'Blocks the marble dispenser' };

  if (p.type !== 'flipper') {
    for (const ap of apronPolys()) {
      if (polysOverlap(poly, ap)) return { ok: false, reason: 'Cannot sit on the apron' };
    }
  }

  if (DEFS[p.type].lowerOnly && p.y < FLIPPER_MIN_Y) {
    return { ok: false, reason: 'Flippers fit only in the lower section' };
  }

  const shrunk = footprintPoly(p, -0.02);
  for (const o of others) {
    if (polysOverlap(shrunk, footprintPoly(o, -0.02))) return { ok: false, reason: 'Overlaps another part' };
  }
  for (const peg of FIXED_PEGS) {
    if (pointPolyDistance(peg, poly) < FIXED_PEG_R + 0.04) return { ok: false, reason: 'Overlaps a fixed peg' };
  }
  if (sealsDrain([...others, p])) return { ok: false, reason: 'Would seal off the drain' };
  return { ok: true };
}

export function apronPolys(): Vec[][] {
  return APRONS.map(({ a, b }) => [a, b, { x: b.x, y: WORLD_H + 1 }, { x: a.x, y: WORLD_H + 1 }]).map((poly) =>
    // keep clockwise winding (y-down) for the overlap helpers
    poly[0].x < poly[1].x ? poly : [...poly].reverse(),
  );
}

/**
 * The drain must stay reachable: across the band above the drain there must be
 * at least one horizontal gap wide enough for a marble.
 */
export function sealsDrain(all: Placement[]): boolean {
  const intervals: [number, number][] = [];
  for (const p of all) {
    const poly = footprintPoly(p);
    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of poly) {
      minX = Math.min(minX, c.x);
      maxX = Math.max(maxX, c.x);
      maxY = Math.max(maxY, c.y);
    }
    if (maxY >= DRAIN_BAND_Y) intervals.push([minX, maxX]);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  const need = MARBLE_R * 2.5;
  let cursor = DRAIN_GAP.x0;
  for (const [a, b] of intervals) {
    if (b <= cursor) continue;
    if (Math.min(a, DRAIN_GAP.x1) - cursor >= need) return false;
    cursor = Math.max(cursor, b);
    if (cursor >= DRAIN_GAP.x1) return true;
  }
  return DRAIN_GAP.x1 - cursor < need;
}

export function validateLayout(all: Placement[]): PlacementCheck {
  for (let i = 0; i < all.length; i++) {
    const others = all.filter((_, j) => j !== i);
    const r = checkPlacement(all[i], others);
    if (!r.ok) return { ok: false, reason: `${all[i].type}: ${r.reason}` };
  }
  return { ok: true };
}
