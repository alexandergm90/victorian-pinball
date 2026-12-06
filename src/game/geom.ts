import type { Placement, Vec } from './types';

export const DEG = Math.PI / 180;

/** Transform a point from a placement's local frame (mirror, then rotate, then translate). */
export function toWorld(p: Placement, lx: number, ly: number): Vec {
  const x = p.mirror ? -lx : lx;
  const a = p.rot * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x + x * c - ly * s, y: p.y + x * s + ly * c };
}

/** Rotate a direction from local to world (applies mirror). */
export function dirToWorld(p: Placement, dx: number, dy: number): Vec {
  const x = p.mirror ? -dx : dx;
  const a = p.rot * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: x * c - dy * s, y: x * s + dy * c };
}

/** Transform a world point into the placement's local frame. */
export function toLocal(p: Placement, wx: number, wy: number): Vec {
  const dx = wx - p.x;
  const dy = wy - p.y;
  const a = -p.rot * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = dx * c - dy * s;
  const y = dx * s + dy * c;
  return { x: p.mirror ? -x : x, y };
}

export function obbCorners(cx: number, cy: number, w: number, h: number, rotDeg: number): Vec[] {
  const a = rotDeg * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const hw = w / 2;
  const hh = h / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }));
}

function project(poly: Vec[], ax: number, ay: number): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/** Separating-axis overlap test for two convex polygons. */
export function polysOverlap(a: Vec[], b: Vec[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const ax = -(p2.y - p1.y);
      const ay = p2.x - p1.x;
      const [aMin, aMax] = project(a, ax, ay);
      const [bMin, bMax] = project(b, ax, ay);
      if (aMax <= bMin || bMax <= aMin) return false;
    }
  }
  return true;
}

/** Distance from a point to a convex polygon (0 if inside). */
export function pointPolyDistance(pt: Vec, poly: Vec[]): number {
  let inside = true;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const cross = ex * (pt.y - a.y) - ey * (pt.x - a.x);
    if (cross < 0) inside = false;
    const len2 = ex * ex + ey * ey;
    let t = len2 > 0 ? ((pt.x - a.x) * ex + (pt.y - a.y) * ey) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const dx = a.x + ex * t - pt.x;
    const dy = a.y + ey * t - pt.y;
    best = Math.min(best, Math.hypot(dx, dy));
  }
  // Corners are generated clockwise in screen space (y-down) which gives positive cross inside.
  return inside ? 0 : best;
}

export function snap(v: number, step: number): number {
  return Math.round(v / step) * step;
}

export function normDeg(d: number): number {
  let r = d % 360;
  if (r < 0) r += 360;
  return r;
}

/** Small deterministic PRNG (mulberry32). */
export function makeRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
