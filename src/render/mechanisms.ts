import type { SkCanvas } from '@shopify/react-native-skia';
import { FIXED_PEG_R, MARBLE_R } from '../game/constants';
import { BELL, BUMPER, DEFS, FLIPPER, LIFT, PEG, PINWHEEL, RAMP, SPLITTER, SPRING, flipperBladePoly } from '../game/defs';
import { DEG, toWorld } from '../game/geom';
import type { CompRuntime } from '../game/Simulation';
import type { Placement } from '../game/types';
import {
  BRASS_POS,
  BRASS_STOPS,
  C,
  blur,
  cachedPath,
  fill,
  glowPaint,
  linear,
  radial,
  rect,
  rrect,
  stroke,
} from './paint';

/**
 * Mechanism artwork. Everything here draws in world metres; the caller has
 * already applied the board transform (translate + scale by pixels-per-metre).
 * Geometry comes from game/defs.ts so sprites match the collision bodies.
 */

const SH = '#000000';

function withLocal(canvas: SkCanvas, p: Placement, draw: () => void, mirror = false) {
  canvas.save();
  canvas.translate(p.x, p.y);
  canvas.rotate(p.rot, 0, 0);
  if (mirror && p.mirror) canvas.scale(-1, 1);
  draw();
  canvas.restore();
}

function brassDisc(canvas: SkCanvas, key: string, x: number, y: number, r: number) {
  canvas.drawCircle(x, y, r, radial(`disc${key}${r}`, x - r * 0.35, y - r * 0.4, r * 1.5, [C.brassShine, C.brassLight, C.brass, C.brassDark], [0, 0.2, 0.55, 1]));
  canvas.drawCircle(x, y, r, stroke(C.brassDark, r * 0.12));
}

function bolt(canvas: SkCanvas, x: number, y: number, r = 0.035) {
  canvas.drawCircle(x, y, r, fill(C.brassDark));
  canvas.drawCircle(x - r * 0.25, y - r * 0.25, r * 0.55, fill(C.brassLight));
}

// ---------------------------------------------------------------------------

export function drawRamp(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  const L = RAMP.halfLen;
  const t = RAMP.halfThick;
  withLocal(canvas, p, () => {
    canvas.drawRRect(rrect(-L - t + 0.05, -t + 0.09, 2 * (L + t), 2 * t, t), blur(SH, 0.45, 0.06));
    // walnut plank
    canvas.drawRRect(rrect(-L - t, -t, 2 * (L + t), 2 * t, t), linear('rampWood', 0, -t, 0, t, ['#9a5a2a', C.walnutMid, C.walnut, '#3a1d0c'], [0, 0.3, 0.7, 1]));
    // grain
    const grain = stroke('#3a1d0c', 0.012, 0.55);
    canvas.drawLine(-L + 0.1, -0.03, L - 0.3, -0.04, grain);
    canvas.drawLine(-L + 0.4, 0.035, L - 0.05, 0.03, grain);
    // brass top rail
    canvas.drawRRect(rrect(-L - t + 0.02, -t, 2 * (L + t) - 0.04, 0.045, 0.02), linear('rampRail', 0, -t, 0, -t + 0.045, [C.brassShine, C.brass, C.brassDark]));
    // end caps and bolts
    brassDisc(canvas, 'ramp', -L, 0, t * 0.9);
    brassDisc(canvas, 'ramp', L, 0, t * 0.9);
    bolt(canvas, -L * 0.33, 0.02);
    bolt(canvas, L * 0.33, 0.02);
    if (rt && rt.glow > 0) {
      canvas.drawRRect(rrect(-L - t, -t, 2 * (L + t), 2 * t, t), glowPaint(C.brassLight, rt.glow * 0.5, 0.08));
    }
  });
}

export function drawPeg(canvas: SkCanvas, x: number, y: number, r: number, glow: number) {
  canvas.drawCircle(x + 0.05, y + 0.07, r, blur(SH, 0.5, 0.05));
  if (glow > 0) canvas.drawCircle(x, y, r * 2.4, glowPaint('#ffd36b', glow * 0.8, r * 1.2));
  canvas.save();
  canvas.translate(x, y);
  canvas.drawCircle(0, 0, r, radial(`pegs${r}`, -r * 0.35, -r * 0.4, r * 1.6, [C.brassShine, C.brassLight, C.brass, C.brassDark], [0, 0.25, 0.6, 1]));
  canvas.drawCircle(0, 0, r, stroke(C.brassDark, r * 0.18));
  canvas.drawCircle(-r * 0.3, -r * 0.32, r * 0.28, fill(C.brassShine, 0.85));
  if (glow > 0) canvas.drawCircle(0, 0, r * 0.75, fill('#fff2b0', glow * 0.8));
  canvas.restore();
}

export function drawPegComp(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  drawPeg(canvas, p.x, p.y, PEG.r, rt?.glow ?? 0);
}

export function drawFixedPeg(canvas: SkCanvas, x: number, y: number, glow: number) {
  drawPeg(canvas, x, y, FIXED_PEG_R, glow);
}

export function drawBumper(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  const squash = rt ? rt.anim : 0;
  const glow = rt ? rt.glow : 0;
  canvas.save();
  canvas.translate(p.x, p.y);
  const R = BUMPER.r;
  canvas.drawCircle(0.06, 0.09, R + 0.06, blur(SH, 0.5, 0.07));
  // brass skirt
  canvas.drawCircle(0, 0, R + 0.06, radial('bumpBase', -0.15, -0.18, R * 1.6, [C.brassShine, C.brass, C.brassDark], [0, 0.45, 1]));
  canvas.drawCircle(0, 0, R + 0.06, stroke(C.brassDark, 0.02));
  if (glow > 0) canvas.drawCircle(0, 0, R * 1.5, glowPaint('#ff7a52', glow * 0.7, 0.18));
  // red rubber ring (compresses when struck)
  const rr = R * (1 - squash * 0.14);
  canvas.drawCircle(0, 0, rr, radial('bumpRubber', -0.1, -0.14, R * 1.2, ['#ff7a62', C.red, '#7a1410'], [0, 0.45, 1]));
  canvas.drawCircle(0, 0, rr, stroke('#4a0a08', 0.02));
  // cream enamel cap
  const cr = R * 0.6 * (1 + squash * 0.05);
  canvas.drawCircle(0, 0, cr, radial('bumpCap', -0.06, -0.08, cr * 1.6, ['#fffaf0', C.cream, C.creamDark], [0, 0.55, 1]));
  canvas.drawCircle(0, 0, cr, stroke(C.brass, 0.025));
  // engraved star
  const star = cachedPath('bumperStar', (b) => {
    const n = 8;
    for (let i = 0; i < n * 2; i++) {
      const a = (i * Math.PI) / n - Math.PI / 2;
      const r = i % 2 === 0 ? 0.16 : 0.07;
      if (i === 0) b.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else b.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    b.close();
  });
  canvas.drawPath(star, fill(C.burgundy, 0.85));
  brassDisc(canvas, 'bumpDome', 0, 0, 0.06);
  canvas.drawCircle(-0.12, -0.2, 0.06, fill('#ffffff', 0.35));
  canvas.restore();
}

export function drawSpring(canvas: SkCanvas, p: Placement, rt: CompRuntime | null, maxChargesHint?: number) {
  const a = rt ? rt.anim : 0;
  // compression then overshoot
  const offset = a > 0 ? Math.sin((1 - a) * Math.PI * 2.2) * 0.16 * a : 0;
  const charges = rt ? rt.charges : (maxChargesHint ?? DEFS.spring.charges ?? 6);
  const max = rt ? rt.maxCharges : (maxChargesHint ?? DEFS.spring.charges ?? 6);
  const depleted = rt !== null && charges <= 0;
  withLocal(canvas, p, () => {
    const h = SPRING.housing;
    canvas.drawRRect(rrect(-h.hw + 0.05, h.cy - h.hh + 0.08, h.hw * 2, h.hh * 2, 0.06), blur(SH, 0.5, 0.06));
    // mounting bracket
    canvas.drawRRect(rrect(-h.hw, h.cy - h.hh, h.hw * 2, h.hh * 2, 0.06), linear('springHousing', 0, h.cy - h.hh, 0, h.cy + h.hh, BRASS_STOPS, BRASS_POS));
    canvas.drawRRect(rrect(-h.hw, h.cy - h.hh, h.hw * 2, h.hh * 2, 0.06), stroke(C.brassDark, 0.02));
    bolt(canvas, -h.hw + 0.07, h.cy);
    bolt(canvas, h.hw - 0.07, h.cy);
    // charge lamps
    const n = Math.min(max, 8);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.075;
      const lit = i < charges;
      canvas.drawCircle(x, h.cy + 0.05, 0.026, fill(lit ? '#ffd76a' : '#3a2a14'));
      if (lit) canvas.drawCircle(x, h.cy + 0.05, 0.05, glowPaint('#ffcf55', 0.6, 0.03));
    }
    // coil
    const top = h.cy - h.hh;
    const plate = -0.2 + offset;
    const turns = 6;
    const coil = depleted ? '#5a4a44' : C.red;
    for (let i = 0; i <= turns; i++) {
      const y = top + ((plate + 0.04 - top) * i) / turns;
      canvas.drawLine(-0.2, y, 0.2, y - 0.03, stroke(coil, 0.06));
      canvas.drawLine(-0.16, y - 0.012, 0.14, y - 0.034, stroke('#ff9a8a', 0.015, depleted ? 0.2 : 0.7));
    }
    canvas.drawLine(-0.2, top, -0.2, plate + 0.04, stroke('#3a0a08', 0.02, 0.6));
    // plunger plate
    canvas.drawRRect(rrect(-0.3, plate - 0.05, 0.6, 0.09, 0.03), linear('springPlate', 0, -0.05, 0, 0.05, BRASS_STOPS, BRASS_POS));
    canvas.drawRRect(rrect(-0.3, plate - 0.05, 0.6, 0.09, 0.03), stroke(C.brassDark, 0.015));
    // direction chevron
    const chev = cachedPath('springChev', (b) => {
      b.moveTo(-0.1, 0.03).lineTo(0, -0.05).lineTo(0.1, 0.03);
    });
    canvas.save();
    canvas.translate(0, plate - 0.13);
    canvas.drawPath(chev, stroke(depleted ? '#6a5a40' : C.cream, 0.03, 0.85));
    canvas.restore();
  });
}

export function drawPinwheel(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  const ang = rt ? rt.angle : p.rot * DEG;
  const glow = rt ? rt.glow : 0;
  canvas.save();
  canvas.translate(p.x, p.y);
  // mounting plate (does not spin)
  canvas.drawCircle(0.05, 0.08, 0.3, blur(SH, 0.45, 0.06));
  canvas.drawCircle(0, 0, 0.3, radial('pwPlate', -0.1, -0.1, 0.45, [C.burgundyLight, C.burgundy, C.burgundyDark]));
  canvas.drawCircle(0, 0, 0.3, stroke(C.brass, 0.03));
  canvas.rotate(ang / DEG, 0, 0);
  const L = PINWHEEL.bladeLen;
  const t = PINWHEEL.bladeHalfThick;
  for (let k = 0; k < PINWHEEL.blades; k++) {
    canvas.save();
    canvas.rotate((k * 360) / PINWHEEL.blades, 0, 0);
    canvas.drawRRect(rrect(0.02, -t + 0.07, L, t * 2, t), blur(SH, 0.35, 0.05));
    canvas.drawRRect(rrect(0, -t, L, t * 2, t), linear('pwBlade', 0, -t, 0, t, BRASS_STOPS, BRASS_POS));
    canvas.drawRRect(rrect(L - 0.22, -t, 0.22, t * 2, t), fill(C.cream));
    canvas.drawRRect(rrect(0, -t, L, t * 2, t), stroke(C.brassDark, 0.015));
    bolt(canvas, L * 0.45, 0, 0.025);
    canvas.restore();
  }
  // geared hub
  const gear = cachedPath('pwGear', (b) => {
    const teeth = 10;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const r = i % 2 === 0 ? 0.2 : 0.16;
      const a2 = a + Math.PI / teeth;
      if (i === 0) b.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else b.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      b.lineTo(Math.cos(a2) * r, Math.sin(a2) * r);
    }
    b.close();
  });
  canvas.drawPath(gear, linear('pwGearFill', -0.2, -0.2, 0.2, 0.2, [C.brassShine, C.brass, C.brassDark]));
  canvas.drawPath(gear, stroke(C.brassDark, 0.012));
  brassDisc(canvas, 'pwHub', 0, 0, 0.09);
  canvas.restore();
  if (glow > 0) canvas.drawCircle(p.x, p.y, 0.9, glowPaint('#ffd36b', glow * 0.35, 0.25));
}

export function drawBell(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  const swing = rt ? rt.swing : 0;
  const glow = rt ? rt.glow : 0;
  withLocal(canvas, p, () => {
    const py = BELL.pivotY;
    // bracket
    canvas.drawLine(-0.42, py - 0.02, 0.42, py - 0.02, stroke(C.brassDark, 0.09));
    canvas.drawLine(-0.42, py - 0.04, 0.42, py - 0.04, stroke(C.brassLight, 0.03));
    brassDisc(canvas, 'bellPivot', 0, py, 0.08);
    if (glow > 0) canvas.drawCircle(0, 0.05, 0.9, glowPaint('#ffd36b', glow * 0.6, 0.25));
    canvas.save();
    canvas.rotate(swing * 18, 0, py);
    // yoke
    canvas.drawLine(0, py, 0, -0.32, stroke(C.brassDark, 0.07));
    const body = cachedPath('bellBody', (b) => {
      b.moveTo(-0.17, -0.34);
      b.cubicTo(-0.17, -0.48, 0.17, -0.48, 0.17, -0.34);
      b.cubicTo(0.26, -0.1, 0.27, 0.22, 0.46, 0.4);
      b.quadTo(0, 0.5, -0.46, 0.4);
      b.cubicTo(-0.27, 0.22, -0.26, -0.1, -0.17, -0.34);
      b.close();
    });
    canvas.save();
    canvas.translate(0.05, 0.08);
    canvas.drawPath(body, blur(SH, 0.45, 0.06));
    canvas.restore();
    canvas.drawPath(body, linear('bellGrad', -0.46, 0, 0.46, 0, [C.brassDark, C.brass, C.brassShine, C.brassLight, C.brass, C.brassDark], [0, 0.2, 0.38, 0.5, 0.75, 1]));
    canvas.drawPath(body, stroke(C.brassDark, 0.02));
    // decorative bands
    canvas.drawLine(-0.24, 0.0, 0.24, 0.0, stroke(C.brassDark, 0.018, 0.7));
    canvas.drawLine(-0.33, 0.24, 0.33, 0.24, stroke(C.brassDark, 0.018, 0.7));
    // lip
    canvas.drawOval(rect(-0.47, 0.36, 0.94, 0.1), linear('bellLip', 0, 0.36, 0, 0.46, [C.brassLight, C.brassDark]));
    // clapper
    canvas.drawCircle(swing * -0.06, 0.48, 0.07, radial('clapper', -0.02, 0.46, 0.1, [C.brassLight, C.brassDark]));
    canvas.restore();
    if (glow > 0) {
      const w = stroke(C.brassLight, 0.03, glow);
      for (let i = 1; i <= 2; i++) {
        const r = 0.5 + i * 0.12 + (1 - glow) * 0.2;
        canvas.drawArc(rect(-r, -r + 0.05, r * 2, r * 2), -30, 60, false, w);
        canvas.drawArc(rect(-r, -r + 0.05, r * 2, r * 2), 150, 60, false, w);
      }
    }
  });
}

export function drawSplitter(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  const charges = rt ? rt.charges : (DEFS.splitter.charges ?? 3);
  const max = rt ? rt.maxCharges : (DEFS.splitter.charges ?? 3);
  const flash = rt ? rt.anim : 0;
  const depleted = rt !== null && charges <= 0;
  withLocal(canvas, p, () => {
    const housing = cachedPath('splitHousing', (b) => {
      const pts = SPLITTER.housing;
      b.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) b.lineTo(pts[i].x, pts[i].y);
      b.close();
    });
    // outlet spouts
    for (const o of SPLITTER.outlets) {
      const sx = o.x * 0.55;
      const sy = o.y * 0.7;
      canvas.drawLine(sx * 0.4, sy * 0.4, o.x - o.dx * 0.05, o.y - o.dy * 0.12, stroke(C.brassDark, 0.2));
      canvas.drawLine(sx * 0.4, sy * 0.4, o.x - o.dx * 0.05, o.y - o.dy * 0.12, stroke(C.brass, 0.14));
      canvas.drawLine(sx * 0.4 - 0.02, sy * 0.4 - 0.02, o.x - o.dx * 0.05 - 0.02, o.y - o.dy * 0.12 - 0.02, stroke(C.brassShine, 0.03, 0.7));
    }
    canvas.save();
    canvas.translate(0.05, 0.08);
    canvas.drawPath(housing, blur(SH, 0.5, 0.06));
    canvas.restore();
    canvas.drawPath(housing, linear('splitBody', 0, -0.3, 0, 0.4, [C.burgundyLight, C.burgundy, C.burgundyDark]));
    canvas.drawPath(housing, stroke(C.brass, 0.04));
    // inlet funnel
    const funnel = cachedPath('splitFunnel', (b) => {
      b.moveTo(-0.34, -0.6).lineTo(0.34, -0.6).lineTo(0.16, -0.3).lineTo(-0.16, -0.3).close();
    });
    canvas.drawPath(funnel, linear('splitFunnelFill', 0, -0.6, 0, -0.3, BRASS_STOPS, BRASS_POS));
    canvas.drawPath(funnel, stroke(C.brassDark, 0.02));
    canvas.drawOval(rect(-0.34, -0.64, 0.68, 0.08), fill(depleted ? '#2a1a10' : '#0e0805'));
    if (depleted) canvas.drawLine(-0.3, -0.6, 0.3, -0.6, stroke(C.brassDark, 0.05));
    // fleur ornament
    canvas.drawCircle(0, -0.05, 0.08, fill(C.brass));
    canvas.drawCircle(0, -0.05, 0.04, fill(C.burgundyDark));
    // charge lamps
    for (let i = 0; i < max && i < 6; i++) {
      const x = (i - (Math.min(max, 6) - 1) / 2) * 0.12;
      const lit = i < charges;
      canvas.drawCircle(x, 0.2, 0.04, fill(lit ? '#ffd76a' : '#2a1208'));
      canvas.drawCircle(x, 0.2, 0.04, stroke(C.brassDark, 0.012));
      if (lit) canvas.drawCircle(x, 0.2, 0.07, glowPaint('#ffcf55', 0.55 + flash * 0.4, 0.04));
    }
    if (flash > 0) canvas.drawPath(housing, glowPaint('#ffe9a8', flash * 0.6, 0.1));
  });
}

export function drawLift(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  const charges = rt ? rt.charges : (DEFS.lift.charges ?? 4);
  const max = rt ? rt.maxCharges : (DEFS.lift.charges ?? 4);
  const active = rt ? rt.anim : 0;
  withLocal(
    canvas,
    p,
    () => {
      const pp = LIFT.pipe;
      const x = pp.cx;
      const y0 = pp.cy - pp.hh;
      const y1 = pp.cy + pp.hh;
      // shadow
      canvas.drawRRect(rrect(x - pp.hw + 0.06, y0 + 0.08, pp.hw * 2, pp.hh * 2, pp.hw), blur(SH, 0.45, 0.07));
      // copper pipe
      canvas.drawRRect(rrect(x - pp.hw, y0, pp.hw * 2, pp.hh * 2, pp.hw), linear('liftPipe', x - pp.hw, 0, x + pp.hw, 0, [C.copperDark, C.copper, C.copperLight, C.copper, C.copperDark], [0, 0.25, 0.45, 0.7, 1]));
      // glass window section
      const gy = y0 + 0.5;
      const gh = pp.hh * 2 - 1.1;
      canvas.drawRRect(rrect(x - pp.hw * 0.75, gy, pp.hw * 1.5, gh, 0.06), fill('#0d2626', 0.85));
      canvas.drawRRect(rrect(x - pp.hw * 0.75, gy, pp.hw * 1.5, gh, 0.06), linear('liftGlass', x - pp.hw, 0, x + pp.hw, 0, ['#ffffff', C.glass, '#5f8f8f'], [0, 0.2, 1]));
      canvas.drawRRect(rrect(x - pp.hw * 0.75, gy, pp.hw * 1.5, gh, 0.06), fill('#0d2626', 0.55));
      canvas.drawLine(x - pp.hw * 0.4, gy + 0.08, x - pp.hw * 0.4, gy + gh - 0.08, stroke('#ffffff', 0.025, 0.55));
      // brass collars
      for (const cy of [y0 + 0.12, gy - 0.02, gy + gh + 0.02, y1 - 0.12]) {
        canvas.drawRRect(rrect(x - pp.hw - 0.03, cy - 0.05, pp.hw * 2 + 0.06, 0.1, 0.03), linear('liftCollar', 0, -0.05, 0, 0.05, BRASS_STOPS, BRASS_POS));
      }
      // top outlet elbow toward the spout
      const o = LIFT.outlet;
      canvas.drawLine(x, y0 + 0.05, o.x + 0.05, o.y + 0.02, stroke(C.copperDark, 0.28));
      canvas.drawLine(x, y0 + 0.05, o.x + 0.05, o.y + 0.02, stroke(C.copper, 0.2));
      canvas.drawLine(x - 0.02, y0, o.x + 0.05, o.y - 0.04, stroke(C.copperLight, 0.04, 0.8));
      brassDisc(canvas, 'liftSpout', o.x + 0.02, o.y + 0.01, 0.13);
      canvas.drawCircle(o.x + 0.02, o.y + 0.01, 0.07, fill('#120a05'));
      // funnel at the bottom
      const f = LIFT.funnel;
      canvas.drawLine(f.cx + 0.05, f.cy - 0.05, x, y1 - 0.05, stroke(C.copperDark, 0.24));
      canvas.drawLine(f.cx + 0.05, f.cy - 0.05, x, y1 - 0.05, stroke(C.copper, 0.16));
      const funnel = cachedPath('liftFunnel', (b) => {
        b.moveTo(f.cx - f.hw - 0.06, f.cy - f.hh - 0.02)
          .lineTo(f.cx + f.hw + 0.06, f.cy - f.hh - 0.02)
          .lineTo(f.cx + 0.12, f.cy + f.hh)
          .lineTo(f.cx - 0.12, f.cy + f.hh)
          .close();
      });
      canvas.drawPath(funnel, linear('liftFunnelFill', 0, f.cy - f.hh, 0, f.cy + f.hh, BRASS_STOPS, BRASS_POS));
      canvas.drawPath(funnel, stroke(C.brassDark, 0.02));
      canvas.drawOval(rect(f.cx - f.hw - 0.06, f.cy - f.hh - 0.07, (f.hw + 0.06) * 2, 0.1), fill(charges > 0 ? '#0e0805' : '#3a2a1a'));
      // pressure gauge
      const gx = x + 0.02;
      const gyc = pp.cy + 0.55;
      canvas.drawCircle(gx, gyc, 0.2, radial('gaugeRim', gx - 0.05, gyc - 0.05, 0.28, [C.brassShine, C.brass, C.brassDark]));
      canvas.drawCircle(gx, gyc, 0.15, fill(C.cream));
      for (let i = 0; i <= 4; i++) {
        const a = (-210 + i * 60) * DEG;
        canvas.drawLine(gx + Math.cos(a) * 0.11, gyc + Math.sin(a) * 0.11, gx + Math.cos(a) * 0.14, gyc + Math.sin(a) * 0.14, stroke(C.ink, 0.012));
      }
      const frac = max > 0 ? charges / max : 0;
      const na = (-210 + frac * 240 + Math.sin(active * 20) * active * 8) * DEG;
      canvas.drawLine(gx, gyc, gx + Math.cos(na) * 0.12, gyc + Math.sin(na) * 0.12, stroke(C.burgundy, 0.025));
      canvas.drawCircle(gx, gyc, 0.025, fill(C.brassDark));
      // valve wheel
      const vy = pp.cy - 0.75;
      canvas.drawCircle(x + 0.02, vy, 0.12, stroke(C.burgundy, 0.04));
      canvas.drawLine(x - 0.1, vy, x + 0.14, vy, stroke(C.burgundy, 0.025));
      canvas.drawLine(x + 0.02, vy - 0.12, x + 0.02, vy + 0.12, stroke(C.burgundy, 0.025));
      brassDisc(canvas, 'valve', x + 0.02, vy, 0.04);
    },
    true,
  );
}

export function drawFlipper(canvas: SkCanvas, p: Placement, rt: CompRuntime | null, restAngle: number) {
  const angle = rt ? rt.angle : restAngle;
  const pivot = toWorld(p, FLIPPER.pivot.x, FLIPPER.pivot.y);
  const blade = cachedPath(p.mirror ? 'flipBladeM' : 'flipBlade', (b) => {
    const poly = flipperBladePoly().map((v) => ({ x: p.mirror ? -v.x : v.x, y: v.y }));
    b.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) b.lineTo(poly[i].x, poly[i].y);
    b.close();
  });
  canvas.save();
  canvas.translate(pivot.x, pivot.y);
  canvas.save();
  canvas.rotate(angle / DEG, 0, 0);
  canvas.save();
  canvas.translate(0.05, 0.08);
  canvas.drawPath(blade, blur(SH, 0.5, 0.06));
  canvas.restore();
  canvas.drawPath(blade, stroke('#5a0c0c', 0.1));
  canvas.drawPath(blade, stroke(C.red, 0.06));
  canvas.drawPath(blade, linear('flipFill', 0, -0.17, 0, 0.17, [C.cream, '#fffaf0', C.creamDark], [0, 0.35, 1]));
  const dir = p.mirror ? -1 : 1;
  canvas.drawLine(0.15 * dir, -0.02, (FLIPPER.length - 0.15) * dir, -0.01, stroke(C.burgundy, 0.04));
  canvas.restore();
  brassDisc(canvas, 'flipPivot', 0, 0, 0.14);
  canvas.drawCircle(0, 0, 0.05, fill(p.auto ? '#5dffb5' : C.brassDark));
  if (p.auto) canvas.drawCircle(0, 0, 0.09, glowPaint('#5dffb5', 0.5, 0.05));
  canvas.restore();
}

export function flipperRestAngle(p: Placement): number {
  const off = FLIPPER.restAngle * DEG;
  return p.rot * DEG + (p.mirror ? -off : off);
}

export function drawComponent(canvas: SkCanvas, p: Placement, rt: CompRuntime | null) {
  switch (p.type) {
    case 'ramp':
      return drawRamp(canvas, p, rt);
    case 'peg':
      return drawPegComp(canvas, p, rt);
    case 'bumper':
      return drawBumper(canvas, p, rt);
    case 'spring':
      return drawSpring(canvas, p, rt);
    case 'pinwheel':
      return drawPinwheel(canvas, p, rt);
    case 'bell':
      return drawBell(canvas, p, rt);
    case 'splitter':
      return drawSplitter(canvas, p, rt);
    case 'lift':
      return drawLift(canvas, p, rt);
    case 'flipper':
      return drawFlipper(canvas, p, rt, flipperRestAngle(p));
  }
}

// ---------------------------------------------------------------------------
// Marbles

export function drawMarble(canvas: SkCanvas, x: number, y: number, alpha = 1) {
  const r = MARBLE_R;
  canvas.save();
  canvas.translate(x, y);
  canvas.drawCircle(0.05, 0.08, r * 0.95, blur(SH, 0.45 * alpha, 0.05));
  canvas.drawCircle(0, 0, r, radial('marble', -r * 0.35, -r * 0.4, r * 1.55, ['#ffffff', '#e4e9ee', '#9aa3ab', '#4a5158', '#1f2428'], [0, 0.15, 0.5, 0.82, 1]));
  // environment reflection band (warm brass from below)
  canvas.drawArc(rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6), 30, 120, false, stroke('#e2b25a', r * 0.18, 0.45));
  canvas.drawCircle(-r * 0.38, -r * 0.42, r * 0.22, fill('#ffffff', 0.95));
  canvas.drawCircle(0, 0, r, stroke('#15191c', 0.012, 0.8));
  canvas.restore();
}

export function drawTrail(canvas: SkCanvas, trail: number[]) {
  const n = trail.length / 2;
  for (let i = 0; i < n - 1; i++) {
    const t = (i + 1) / n;
    canvas.drawCircle(trail[i * 2], trail[i * 2 + 1], MARBLE_R * (0.35 + 0.5 * t), fill('#dfe6ea', 0.05 + 0.13 * t));
  }
}
