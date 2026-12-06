import { ClipOp, type SkCanvas } from '@shopify/react-native-skia';
import { MARBLE_R } from '../game/constants';
import { DEFS } from '../game/defs';
import type { ComponentType, Placement } from '../game/types';
import type { Fonts } from './fonts';
import type { Rect } from './layout';
import { drawComponent, drawMarble } from './mechanisms';
import {
  BRASS_POS,
  BRASS_STOPS,
  C,
  blur,
  fill,
  glowPaint,
  glowStroke,
  linearOnce,
  path,
  radialOnce,
  rect,
  rrect,
  stroke,
  textCentered,
} from './paint';
import type { HudLayout } from './uiLayout';

export function formatNum(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// ---------------------------------------------------------------------------
// Buttons

export interface ButtonLook {
  pressed?: boolean;
  enabled?: boolean;
  lit?: boolean;
}

export function brassRoundButton(canvas: SkCanvas, r: Rect, look: ButtonLook, icon: (cx: number, cy: number, s: number, col: string) => void) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const rad = Math.min(r.w, r.h) / 2;
  const down = look.pressed ? 1.5 : 0;
  canvas.drawCircle(cx + 1, cy + 2.5, rad, blur('#000000', 0.55, 2.5));
  canvas.drawCircle(cx, cy + down, rad, radialOnce(cx - rad * 0.3, cy - rad * 0.4 + down, rad * 1.6, [C.brassShine, C.brassLight, C.brass, C.brassDark], [0, 0.2, 0.55, 1]));
  canvas.drawCircle(cx, cy + down, rad, stroke(C.brassDark, 1.2));
  const inner = rad * 0.74;
  canvas.drawCircle(cx, cy + down, inner, radialOnce(cx, cy - inner * 0.3 + down, inner * 1.3, look.lit ? ['#3f8f6a', '#1d4f3c'] : [C.burgundyLight, C.burgundy, C.burgundyDark]));
  canvas.drawCircle(cx, cy + down, inner, stroke('#2a0606', 1));
  const enabled = look.enabled !== false;
  icon(cx, cy + down, inner, enabled ? C.cream : '#7a5a4a');
  if (!enabled) canvas.drawCircle(cx, cy + down, rad, fill('#000000', 0.35));
}

export function brassPlateButton(canvas: SkCanvas, r: Rect, look: ButtonLook, label: string, fonts: Fonts, sub?: string, variant: 'brass' | 'red' = 'brass') {
  const down = look.pressed ? 2 : 0;
  canvas.drawRRect(rrect(r.x + 1, r.y + 3, r.w, r.h, r.h * 0.3), blur('#000000', 0.55, 3));
  canvas.drawRRect(rrect(r.x, r.y + down, r.w, r.h, r.h * 0.3), linearOnce(0, r.y + down, 0, r.y + r.h + down, BRASS_STOPS, BRASS_POS));
  canvas.drawRRect(rrect(r.x, r.y + down, r.w, r.h, r.h * 0.3), stroke(C.brassDark, 1.2));
  const ins = Math.max(3, r.h * 0.1);
  const ir = { x: r.x + ins, y: r.y + ins + down, w: r.w - ins * 2, h: r.h - ins * 2 };
  if (variant === 'red') {
    canvas.drawRRect(rrect(ir.x, ir.y, ir.w, ir.h, ir.h * 0.28), linearOnce(0, ir.y, 0, ir.y + ir.h, [C.burgundyLight, C.burgundy, C.burgundyDark]));
    canvas.drawRRect(rrect(ir.x, ir.y, ir.w, ir.h, ir.h * 0.28), stroke('#2a0606', 1));
  } else {
    canvas.drawRRect(rrect(ir.x, ir.y, ir.w, ir.h, ir.h * 0.28), stroke(C.brassDark, 0.8, 0.6));
  }
  if (look.lit) canvas.drawRRect(rrect(r.x - 2, r.y - 2 + down, r.w + 4, r.h + 4, r.h * 0.32), glowStroke(C.mint, 0.6, 4, 4));
  const enabled = look.enabled !== false;
  const size = Math.min(ir.h * (sub ? 0.46 : 0.56), (ir.w / Math.max(4, label.length)) * 1.55);
  const font = fonts.display(size);
  const ink = variant === 'red' ? C.cream : C.ink;
  const base = sub ? ir.y + ir.h * 0.52 : ir.y + ir.h / 2 + size * 0.36;
  textCentered(canvas, label, ir.x + ir.w / 2, base, font, fill(enabled ? ink : '#6a5a40'));
  if (sub) textCentered(canvas, sub, ir.x + ir.w / 2, ir.y + ir.h * 0.84, fonts.body(Math.min(12, ir.h * 0.24)), fill(variant === 'red' ? C.creamDark : C.ink, 0.85));
  if (!enabled) canvas.drawRRect(rrect(r.x, r.y + down, r.w, r.h, r.h * 0.3), fill('#000000', 0.35));
}

// ---------------------------------------------------------------------------
// Icons (pixel space)

export const icons = {
  undo(canvas: SkCanvas, cx: number, cy: number, s: number, col: string) {
    const r = s * 0.45;
    const p = path((b) => {
      b.addArc(rect(cx - r, cy - r, r * 2, r * 2), 200, 250);
    });
    canvas.drawPath(p, stroke(col, s * 0.16));
    const ax = cx + Math.cos((200 * Math.PI) / 180) * r;
    const ay = cy + Math.sin((200 * Math.PI) / 180) * r;
    canvas.drawPath(
      path((b) => b.moveTo(ax - s * 0.22, ay - s * 0.05).lineTo(ax, ay + s * 0.2).lineTo(ax + s * 0.2, ay - s * 0.08)),
      stroke(col, s * 0.15),
    );
  },
  rot(canvas: SkCanvas, cx: number, cy: number, s: number, col: string, dir: 1 | -1) {
    const r = s * 0.45;
    const start = dir > 0 ? -60 : 240;
    const sweep = dir > 0 ? 270 : -270;
    canvas.drawPath(path((b) => b.addArc(rect(cx - r, cy - r, r * 2, r * 2), start, sweep)), stroke(col, s * 0.15));
    const end = ((start + sweep) * Math.PI) / 180;
    const ex = cx + Math.cos(end) * r;
    const ey = cy + Math.sin(end) * r;
    const tx = -Math.sin(end) * dir;
    const ty = Math.cos(end) * dir;
    canvas.drawPath(
      path((b) => {
        b.moveTo(ex + tx * s * 0.25, ey + ty * s * 0.25);
        b.lineTo(ex - ty * s * 0.2, ey + tx * s * 0.2);
        b.lineTo(ex + ty * s * 0.2, ey - tx * s * 0.2);
        b.close();
      }),
      fill(col),
    );
  },
  mirror(canvas: SkCanvas, cx: number, cy: number, s: number, col: string) {
    canvas.drawLine(cx, cy - s * 0.55, cx, cy + s * 0.55, stroke(col, s * 0.08));
    canvas.drawPath(path((b) => b.moveTo(cx - s * 0.12, cy - s * 0.35).lineTo(cx - s * 0.55, cy + s * 0.3).lineTo(cx - s * 0.12, cy + s * 0.3).close()), fill(col));
    canvas.drawPath(path((b) => b.moveTo(cx + s * 0.12, cy - s * 0.35).lineTo(cx + s * 0.55, cy + s * 0.3).lineTo(cx + s * 0.12, cy + s * 0.3).close()), stroke(col, s * 0.08));
  },
  stow(canvas: SkCanvas, cx: number, cy: number, s: number, col: string) {
    canvas.drawLine(cx, cy - s * 0.5, cx, cy + s * 0.15, stroke(col, s * 0.15));
    canvas.drawPath(path((b) => b.moveTo(cx - s * 0.3, cy - s * 0.05).lineTo(cx, cy + s * 0.28).lineTo(cx + s * 0.3, cy - s * 0.05)), stroke(col, s * 0.15));
    canvas.drawPath(path((b) => b.moveTo(cx - s * 0.5, cy + s * 0.2).lineTo(cx - s * 0.5, cy + s * 0.5).lineTo(cx + s * 0.5, cy + s * 0.5).lineTo(cx + s * 0.5, cy + s * 0.2)), stroke(col, s * 0.12));
  },
  pause(canvas: SkCanvas, cx: number, cy: number, s: number, col: string) {
    canvas.drawRRect(rrect(cx - s * 0.36, cy - s * 0.42, s * 0.24, s * 0.84, s * 0.06), fill(col));
    canvas.drawRRect(rrect(cx + s * 0.12, cy - s * 0.42, s * 0.24, s * 0.84, s * 0.06), fill(col));
  },
  play(canvas: SkCanvas, cx: number, cy: number, s: number, col: string) {
    canvas.drawPath(path((b) => b.moveTo(cx - s * 0.3, cy - s * 0.45).lineTo(cx + s * 0.45, cy).lineTo(cx - s * 0.3, cy + s * 0.45).close()), fill(col));
  },
  text(fonts: Fonts, label: string) {
    return (canvas: SkCanvas, cx: number, cy: number, s: number, col: string) => {
      const f = fonts.display(s * (label.length > 2 ? 0.48 : 0.8));
      textCentered(canvas, label, cx, cy + s * (label.length > 2 ? 0.17 : 0.28), f, fill(col));
    };
  },
};

// ---------------------------------------------------------------------------
// HUD

export interface HudState {
  round: number;
  displayScore: number;
  target: number;
  score: number;
  pausePressed: boolean;
}

export function drawHud(canvas: SkCanvas, hl: HudLayout, s: HudState, fonts: Fonts) {
  // Round plate
  const rp = hl.round;
  const rfont = fonts.display(Math.min(rp.h * 0.46, rp.w * 0.17));
  textCentered(canvas, `Round ${s.round}`, rp.x + rp.w / 2, rp.y + rp.h * 0.64, rfont, fill(C.cream));

  // Rolling score counter
  const c = hl.counter;
  const n = hl.digits;
  const dw = hl.digitW;
  const pad = 8;
  const dh = c.h - 10;
  const dy = c.y + 5;
  const font = fonts.display(dh * 0.72);
  const val = Math.max(0, s.displayScore);
  for (let k = 0; k < n; k++) {
    const place = n - 1 - k;
    const x = c.x + pad + k * dw;
    const cell = { x: x + 1.5, y: dy, w: dw - 3, h: dh };
    canvas.drawRRect(rrect(cell.x, cell.y, cell.w, cell.h, 3), linearOnce(0, cell.y, 0, cell.y + cell.h, ['#b8a47a', '#fdf5dd', '#fffaf0', '#e9dcb8', '#8f7d55'], [0, 0.2, 0.5, 0.8, 1]));
    const v = val / Math.pow(10, place);
    const digit = Math.floor(v) % 10;
    let frac = 0;
    if (place === 0) frac = v - Math.floor(v);
    else {
      const lower = (val / Math.pow(10, place - 1)) % 10;
      frac = lower > 9 ? lower - 9 : 0;
    }
    const showLeading = val >= Math.pow(10, place) || place === 0;
    canvas.save();
    canvas.clipRRect(rrect(cell.x, cell.y, cell.w, cell.h, 3), ClipOp.Intersect, true);
    const ink = fill(showLeading ? C.ink : '#b9a982');
    const base = cell.y + cell.h / 2 + dh * 0.26;
    textCentered(canvas, `${digit}`, cell.x + cell.w / 2, base - frac * dh, font, ink);
    textCentered(canvas, `${(digit + 1) % 10}`, cell.x + cell.w / 2, base + dh - frac * dh, font, ink);
    // drum shading
    canvas.drawRect(rect(cell.x, cell.y, cell.w, cell.h * 0.22), fill('#000000', 0.18));
    canvas.drawRect(rect(cell.x, cell.y + cell.h * 0.78, cell.w, cell.h * 0.22), fill('#000000', 0.22));
    canvas.restore();
    canvas.drawRRect(rrect(cell.x, cell.y, cell.w, cell.h, 3), stroke('#3a2a14', 1));
  }
  // glass sheen
  canvas.drawRRect(rrect(c.x + 4, c.y + 4, c.w - 8, (c.h - 8) * 0.4, 4), fill('#ffffff', 0.12));

  // Goal plate
  const g = hl.goal;
  const reached = s.score >= s.target;
  if (reached) canvas.drawRRect(rrect(g.x + g.h * 0.2, g.y - 2, g.w - g.h * 0.4, g.h + 4, 8), glowStroke('#ffd36b', 0.8, 4, 4));
  const gl = `Goal ${formatNum(s.target)}`;
  const gfont = fonts.display(Math.min(g.h * 0.5, (g.w * 0.75) / Math.max(6, gl.length) * 1.7));
  textCentered(canvas, gl, g.x + g.w / 2, g.y + g.h * 0.66, gfont, fill(reached ? '#ffe9a0' : C.cream));

  brassRoundButton(canvas, hl.pause, { pressed: s.pausePressed }, (cx, cy, sz, col) => icons.pause(canvas, cx, cy, sz, col));
}

// ---------------------------------------------------------------------------
// Dispenser globe (board space, metres)

export function drawDispenserGlobe(canvas: SkCanvas, x: number, reserve: number, fonts: Fonts, ppm: number, boardX: number, boardY: number, release: number) {
  const gy = -0.08;
  const r = 0.4;
  canvas.save();
  canvas.translate(boardX, boardY);
  canvas.scale(ppm, ppm);
  // brass collar under the globe
  canvas.drawRRect(rrect(x - 0.42, gy + 0.32, 0.84, 0.2, 0.06), linearOnce(0, gy + 0.32, 0, gy + 0.52, BRASS_STOPS, BRASS_POS));
  // glass globe
  canvas.drawCircle(x, gy, r, fill('#0c2423', 0.75));
  // marbles inside
  const shown = Math.min(reserve, 9);
  const spots = [
    [0, 0.3],
    [-0.21, 0.3],
    [0.21, 0.3],
    [-0.1, 0.1],
    [0.11, 0.1],
    [-0.3, 0.12],
    [0.31, 0.12],
    [0, -0.1],
    [-0.2, -0.1],
  ];
  canvas.save();
  canvas.translate(x, gy);
  canvas.scale(0.55, 0.55);
  for (let i = 0; i < shown; i++) {
    const [mx, my] = spots[i];
    drawMarble(canvas, mx / 0.55, (my - 0.05) / 0.55 - release * 0.1);
  }
  canvas.restore();
  canvas.drawCircle(x, gy, r, radialOnce(x - r * 0.35, gy - r * 0.45, r * 1.3, ['rgba(255,255,255,0.55)', 'rgba(220,240,240,0.12)', 'rgba(120,170,170,0.18)'], [0, 0.45, 1]));
  canvas.drawCircle(x, gy, r, stroke(C.brass, 0.05));
  canvas.drawCircle(x - r * 0.4, gy - r * 0.45, r * 0.16, fill('#ffffff', 0.6));
  // finial
  canvas.drawCircle(x, gy - r - 0.04, 0.09, radialOnce(x - 0.03, gy - r - 0.07, 0.12, [C.brassShine, C.brass, C.brassDark]));
  canvas.restore();

  // count plate (pixel space)
  const px = boardX + (x + 0.95) * ppm;
  const py = boardY + 0.3 * ppm;
  const w = 34;
  const h = 18;
  canvas.drawRRect(rrect(px, py - h / 2, w, h, 5), linearOnce(0, py - h / 2, 0, py + h / 2, BRASS_STOPS, BRASS_POS));
  canvas.drawRRect(rrect(px, py - h / 2, w, h, 5), stroke(C.brassDark, 1));
  textCentered(canvas, `×${reserve}`, px + w / 2, py + 5, fonts.display(13), fill(C.ink));
}

// ---------------------------------------------------------------------------
// Drawer tile illustration

const ICON_ROT: Partial<Record<ComponentType, number>> = { ramp: -25 };

export function drawComponentIcon(canvas: SkCanvas, type: ComponentType, cx: number, cy: number, w: number, h: number) {
  const f = DEFS[type].footprint;
  const rot = ICON_ROT[type] ?? 0;
  const rad = (Math.abs(rot) * Math.PI) / 180;
  const fw = f.w * Math.cos(rad) + f.h * Math.sin(rad);
  const fh = f.w * Math.sin(rad) + f.h * Math.cos(rad);
  const s = Math.min(w / fw, h / fh, Math.min(w, h) * 1.6);
  const p: Placement = { id: 'icon', type, x: 0, y: 0, rot };
  canvas.save();
  canvas.translate(cx, cy);
  canvas.scale(s, s);
  drawComponent(canvas, p, null);
  canvas.restore();
}

export function drawDrawerTile(canvas: SkCanvas, r: Rect, type: ComponentType, count: number, fonts: Fonts, active: boolean) {
  // wooden compartment
  canvas.drawRRect(rrect(r.x, r.y, r.w, r.h, 6), linearOnce(0, r.y, 0, r.y + r.h, ['#2a160b', '#4a2814', '#5e341a']));
  canvas.drawRRect(rrect(r.x, r.y, r.w, r.h, 6), stroke(C.brass, 1, 0.7));
  canvas.drawRRect(rrect(r.x + 2, r.y + 2, r.w - 4, 5, 3), fill('#000000', 0.3));
  if (active) canvas.drawRRect(rrect(r.x - 1, r.y - 1, r.w + 2, r.h + 2, 7), glowStroke(C.mint, 0.7, 3, 3));
  canvas.save();
  if (count === 0) canvas.saveLayer(fill('#000000', 0.35));
  drawComponentIcon(canvas, type, r.x + r.w / 2, r.y + r.h * 0.46, r.w * 0.78, r.h * 0.64);
  if (count === 0) canvas.restore();
  canvas.restore();
  // engraved label strip
  const label = DEFS[type].name.split(' ').pop() ?? '';
  const lf = fonts.body(Math.min(10, r.w * 0.2));
  textCentered(canvas, label, r.x + r.w / 2, r.y + r.h - 4, lf, fill(count > 0 ? C.creamDark : '#6a5a40'));
  // count badge
  const bx = r.x + r.w - 9;
  const by = r.y + 9;
  canvas.drawCircle(bx, by, 8, radialOnce(bx - 2, by - 3, 11, [C.brassShine, C.brass, C.brassDark]));
  canvas.drawCircle(bx, by, 8, stroke(C.brassDark, 1));
  textCentered(canvas, `${count}`, bx, by + 4, fonts.display(11), fill(count > 0 ? C.ink : '#6a4a2a'));
}

// ---------------------------------------------------------------------------
// Simulation controls

export function drawFlipButton(canvas: SkCanvas, r: Rect, pressed: boolean, enabled: boolean, side: 'left' | 'right', fonts: Fonts) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const rad = Math.min(r.w, r.h) / 2 - 2;
  const down = pressed ? 2.5 : 0;
  canvas.drawCircle(cx + 1, cy + 4, rad, blur('#000000', 0.6, 4));
  canvas.drawCircle(cx, cy, rad, radialOnce(cx - rad * 0.3, cy - rad * 0.4, rad * 1.6, [C.brassShine, C.brassLight, C.brass, C.brassDark], [0, 0.2, 0.55, 1]));
  canvas.drawCircle(cx, cy, rad, stroke(C.brassDark, 1.5));
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    canvas.drawCircle(cx + Math.cos(a) * rad * 0.9, cy + Math.sin(a) * rad * 0.9, 1.4, fill(C.brassDark, 0.8));
  }
  const ir = rad * 0.76;
  if (pressed && enabled) canvas.drawCircle(cx, cy + down, ir * 1.1, glowPaint('#ff6a4a', 0.6, 6));
  canvas.drawCircle(cx, cy + down, ir, radialOnce(cx - ir * 0.3, cy - ir * 0.4 + down, ir * 1.5, enabled ? ['#ff8a72', C.red, '#6a100c'] : ['#6a5a50', '#4a3a30', '#2a1a10'], [0, 0.5, 1]));
  canvas.drawCircle(cx, cy + down, ir, stroke('#3a0606', 1.5));
  canvas.drawCircle(cx - ir * 0.35, cy - ir * 0.4 + down, ir * 0.22, fill('#ffffff', 0.35));
  const font = fonts.display(Math.min(18, ir * 0.42));
  textCentered(canvas, 'FLIP', cx, cy + down + ir * 0.18, font, fill(C.cream, enabled ? 1 : 0.5));
  const dir = side === 'left' ? -1 : 1;
  canvas.drawPath(
    path((b) => {
      b.moveTo(cx + dir * ir * 0.18, cy + down - ir * 0.42);
      b.lineTo(cx + dir * ir * 0.42, cy + down - ir * 0.28);
      b.lineTo(cx + dir * ir * 0.18, cy + down - ir * 0.14);
    }),
    stroke(C.cream, 2, enabled ? 0.8 : 0.4),
  );
}

export function drawReserveTube(canvas: SkCanvas, r: Rect, reserve: number, inPlay: number, fonts: Fonts) {
  const h = Math.min(r.h - 14, 22);
  const y = r.y + 2;
  canvas.drawRRect(rrect(r.x, y, r.w, h, h / 2), fill('#071817', 0.9));
  const mr = h * 0.36;
  const max = Math.floor((r.w - 8) / (mr * 2.1));
  const shown = Math.min(reserve, max);
  canvas.save();
  for (let i = 0; i < shown; i++) {
    const mx = r.x + 6 + mr + i * mr * 2.1;
    const s = mr / MARBLE_R;
    canvas.save();
    canvas.translate(mx, y + h / 2);
    canvas.scale(s, s);
    drawMarble(canvas, 0, 0);
    canvas.restore();
  }
  canvas.restore();
  canvas.drawRRect(rrect(r.x, y, r.w, h, h / 2), linearOnce(0, y, 0, y + h, ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.15)'], [0, 0.5, 1]));
  canvas.drawRRect(rrect(r.x, y, r.w, h, h / 2), stroke(C.brass, 2));
  const f = fonts.body(11);
  textCentered(canvas, `Reserve ${reserve}  ·  In play ${inPlay}`, r.x + r.w / 2, y + h + 12, f, fill(C.creamDark));
}

export function drawSpeedLever(canvas: SkCanvas, r: Rect, speed: 1 | 2, pressed: boolean, fonts: Fonts) {
  canvas.drawRRect(rrect(r.x, r.y + 4, r.w, r.h - 8, 8), linearOnce(0, r.y, 0, r.y + r.h, ['#3a1d0c', '#1a0b04']));
  canvas.drawRRect(rrect(r.x, r.y + 4, r.w, r.h - 8, 8), stroke(C.brass, 1.5));
  const cy = r.y + r.h / 2;
  const slot = { x: r.x + r.w * 0.5, y: cy - 1.5, w: r.w * 0.38, h: 3 };
  canvas.drawRRect(rrect(slot.x, slot.y, slot.w, slot.h, 1.5), fill('#000000'));
  const kx = speed === 2 ? slot.x + slot.w : slot.x;
  canvas.drawLine(slot.x + slot.w / 2, cy + 4, kx, cy - 9 - (pressed ? 1 : 0), stroke(C.brassDark, 3));
  canvas.drawCircle(kx, cy - 10, 6, radialOnce(kx - 2, cy - 12, 8, [C.brassShine, C.brass, C.brassDark]));
  textCentered(canvas, `${speed}×`, r.x + r.w * 0.27, cy + 6, fonts.display(16), fill(C.cream));
}

export function drawInfoText(canvas: SkCanvas, r: Rect, text: string, fonts: Fonts, color: string = C.cream, title?: string) {
  canvas.save();
  canvas.clipRect(rect(r.x, r.y, r.w, r.h), ClipOp.Intersect, true);
  let x = r.x + 10;
  const base = r.y + r.h / 2 + 4.5;
  if (title) {
    const tf = fonts.display(13);
    canvas.drawText(title, x, base, fill(C.brassLight), tf);
    x += tf.getTextWidth(title) + 8;
  }
  const bf = fonts.body(13);
  // simple truncation to fit
  let t = text;
  const maxW = r.x + r.w - 8 - x;
  while (t.length > 4 && bf.getTextWidth(t) > maxW) t = t.slice(0, -2);
  if (t !== text) t = t.replace(/\s*\S*$/, '') + '…';
  canvas.drawText(t, x, base, fill(color), bf);
  canvas.restore();
}
