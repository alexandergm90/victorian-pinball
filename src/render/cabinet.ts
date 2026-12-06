import { ClipOp, PointMode, Skia, type SkCanvas, type SkPicture } from '@shopify/react-native-skia';
import { APRONS, DISPENSER, DRAIN_GAP, GRID, WORLD_H, WORLD_W } from '../game/constants';
import { makeRng } from '../game/geom';
import type { Fonts } from './fonts';
import type { Layout, Rect } from './layout';
import {
  BRASS_POS,
  BRASS_STOPS,
  C,
  blur,
  fill,
  linearOnce,
  path,
  radialOnce,
  rect,
  rrect,
  stroke,
  textCentered,
} from './paint';
import { hudLayout, panelLayout } from './uiLayout';

/** Draws an engraved brass frame around a rect (pixel space). */
export function brassFrame(canvas: SkCanvas, r: Rect, radius: number, thickness: number) {
  canvas.drawRRect(rrect(r.x - thickness, r.y - thickness, r.w + thickness * 2, r.h + thickness * 2, radius + thickness), linearOnce(0, r.y - thickness, 0, r.y + r.h + thickness, BRASS_STOPS, BRASS_POS));
  canvas.drawRRect(rrect(r.x - thickness, r.y - thickness, r.w + thickness * 2, r.h + thickness * 2, radius + thickness), stroke(C.brassDark, 1));
  canvas.drawRRect(rrect(r.x - 1, r.y - 1, r.w + 2, r.h + 2, radius + 1), stroke(C.brassDark, 1.2));
}

/** Burgundy enamel plate with a brass frame and scroll ends. */
export function enamelPlate(canvas: SkCanvas, r: Rect, scrolls = true) {
  if (scrolls) {
    const cy = r.y + r.h / 2;
    for (const side of [-1, 1]) {
      const x = side < 0 ? r.x + 2 : r.x + r.w - 2;
      const s = path((b) => {
        b.moveTo(x, cy - r.h * 0.32);
        b.cubicTo(x + side * r.h * 0.5, cy - r.h * 0.5, x + side * r.h * 0.55, cy + r.h * 0.1, x + side * r.h * 0.18, cy + r.h * 0.12);
        b.cubicTo(x + side * r.h * 0.02, cy + r.h * 0.12, x + side * r.h * 0.05, cy - r.h * 0.12, x + side * r.h * 0.2, cy - r.h * 0.06);
      });
      canvas.drawPath(s, stroke(C.brassDark, 3.2));
      canvas.drawPath(s, stroke(C.brassLight, 1.6));
    }
  }
  const inset = { x: r.x + r.h * 0.25, y: r.y, w: r.w - r.h * 0.5, h: r.h };
  canvas.drawRRect(rrect(inset.x + 2, inset.y + 3, inset.w, inset.h, 8), blur('#000000', 0.5, 3));
  brassFrame(canvas, inset, 7, 3);
  canvas.drawRRect(rrect(inset.x, inset.y, inset.w, inset.h, 7), linearOnce(0, inset.y, 0, inset.y + inset.h, [C.burgundyLight, C.burgundy, C.burgundyDark]));
  canvas.drawRRect(rrect(inset.x + 3, inset.y + 3, inset.w - 6, inset.h - 6, 5), stroke(C.brass, 0.8, 0.7));
}

function woodGrain(canvas: SkCanvas, r: Rect, seed: number, vertical = true) {
  const rng = makeRng(seed);
  const n = Math.round((vertical ? r.w : r.h) / 5);
  for (let i = 0; i < n; i++) {
    const t = rng();
    const p = path((b) => {
      if (vertical) {
        const x = r.x + t * r.w;
        b.moveTo(x, r.y);
        let cx = x;
        for (let y = r.y; y < r.y + r.h; y += 40) {
          const nx = cx + (rng() - 0.5) * 4;
          b.quadTo(cx + (rng() - 0.5) * 6, y + 20, nx, y + 40);
          cx = nx;
        }
      } else {
        const y = r.y + t * r.h;
        b.moveTo(r.x, y);
        let cy = y;
        for (let x = r.x; x < r.x + r.w; x += 40) {
          const ny = cy + (rng() - 0.5) * 3;
          b.quadTo(x + 20, cy + (rng() - 0.5) * 5, x + 40, ny);
          cy = ny;
        }
      }
    });
    canvas.drawPath(p, stroke(rng() > 0.5 ? '#1a0b04' : '#8a5229', 0.6 + rng() * 1.2, 0.18 + rng() * 0.2));
  }
}

function gearPath(cx: number, cy: number, r: number, teeth: number) {
  return path((b) => {
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const rr = i % 2 === 0 ? r : r * 0.82;
      const a2 = a + Math.PI / teeth;
      if (i === 0) b.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else b.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      b.lineTo(cx + Math.cos(a2) * rr, cy + Math.sin(a2) * rr);
    }
    b.close();
    b.addCircle(cx, cy, r * 0.35);
  });
}

export function drawGear(canvas: SkCanvas, cx: number, cy: number, r: number, teeth: number, angleDeg: number) {
  canvas.save();
  canvas.rotate(angleDeg, cx, cy);
  const g = gearPath(cx, cy, r, teeth);
  canvas.drawPath(g, radialOnce(cx - r * 0.3, cy - r * 0.3, r * 1.6, [C.brassLight, C.brass, C.brassDark]));
  canvas.drawPath(g, stroke(C.brassDark, r * 0.05));
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    canvas.drawLine(cx + Math.cos(a) * r * 0.35, cy + Math.sin(a) * r * 0.35, cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, stroke(C.brassDark, r * 0.12));
  }
  canvas.restore();
}

/** Static cabinet artwork, rendered once per layout. */
export function buildCabinetPicture(l: Layout, fonts: Fonts): SkPicture {
  const rec = Skia.PictureRecorder();
  const canvas = rec.beginRecording(rect(0, 0, l.W, l.H));
  const { cab, board, frame } = l;

  // Room behind the cabinet
  canvas.drawRect(rect(0, 0, l.W, l.H), fill('#0b0604'));

  // Walnut cabinet body
  canvas.drawRect(rect(cab.x, cab.y, cab.w, cab.h), linearOnce(cab.x, 0, cab.x + cab.w, 0, [C.walnutDark, C.walnut, C.walnutMid, C.walnut, C.walnutDark], [0, 0.12, 0.5, 0.88, 1]));
  woodGrain(canvas, cab, 11);
  // polished highlight
  canvas.drawRect(rect(cab.x, cab.y, cab.w, cab.h), linearOnce(0, 0, 0, l.H, ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.35)'], [0, 0.25, 0.7, 1]));
  canvas.drawRect(rect(cab.x, cab.y, cab.w, cab.h), fill('#000000', 0.12));
  // side brass trims
  for (const x of [cab.x + 3, cab.x + cab.w - 6]) {
    canvas.drawRect(rect(x, 0, 3, l.H), linearOnce(x, 0, x + 3, 0, [C.brassDark, C.brassLight, C.brassDark]));
  }

  // --- HUD plates (static parts)
  const hl = hudLayout(l);
  // recessed HUD panel
  const hudBack: Rect = { x: l.hud.x - 4, y: l.hud.y - 3, w: l.hud.w + 8, h: l.hud.h + 4 };
  canvas.drawRRect(rrect(hudBack.x, hudBack.y, hudBack.w, hudBack.h, 10), fill('#000000', 0.25));
  enamelPlate(canvas, hl.name);
  const titleFont = fonts.display(Math.min(hl.name.h * 0.56, hl.name.w * 0.095));
  const cx = hl.name.x + hl.name.w / 2;
  const baseline = hl.name.y + hl.name.h * 0.68;
  textCentered(canvas, 'The Bellworks', cx + 1, baseline + 1.5, titleFont, fill('#1a0505', 0.8));
  textCentered(canvas, 'The Bellworks', cx, baseline, titleFont, linearOnce(0, hl.name.y, 0, hl.name.y + hl.name.h, ['#fff7dc', C.cream, C.brassLight]));
  enamelPlate(canvas, hl.round, false);
  // counter housing
  const ch = hl.counter;
  brassFrame(canvas, ch, 6, 4);
  canvas.drawRRect(rrect(ch.x, ch.y, ch.w, ch.h, 6), fill('#1a0f08'));
  // goal plate
  enamelPlate(canvas, hl.goal, false);

  // --- Board frame
  const fr: Rect = { x: board.x, y: board.y, w: board.w, h: board.h };
  canvas.drawRRect(rrect(fr.x - frame - 3, fr.y - frame - 3, fr.w + (frame + 3) * 2, fr.h + (frame + 3) * 2, 12), blur('#000000', 0.6, 6));
  canvas.drawRRect(rrect(fr.x - frame, fr.y - frame, fr.w + frame * 2, fr.h + frame * 2, 10), linearOnce(fr.x - frame, 0, fr.x + fr.w + frame, 0, [C.walnutDark, '#8a4f27', C.walnutMid, '#8a4f27', C.walnutDark], [0, 0.1, 0.5, 0.9, 1]));
  woodGrain(canvas, { x: fr.x - frame, y: fr.y - frame, w: fr.w + frame * 2, h: fr.h + frame * 2 }, 23);
  brassFrame(canvas, fr, 4, Math.max(3, frame * 0.38));

  // --- Felt playfield
  canvas.save();
  canvas.clipRRect(rrect(fr.x, fr.y, fr.w, fr.h, 4), ClipOp.Intersect, true);
  canvas.drawRect(rect(fr.x, fr.y, fr.w, fr.h), linearOnce(0, fr.y, 0, fr.y + fr.h, [C.feltLight, C.felt, C.feltDeep]));
  canvas.drawRect(rect(fr.x, fr.y, fr.w, fr.h), radialOnce(fr.x + fr.w / 2, fr.y + fr.h * 0.42, fr.h * 0.75, ['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)'], [0, 0.55, 1]));
  // felt texture speckle
  const rng = makeRng(77);
  const dotsL: { x: number; y: number }[] = [];
  const dotsD: { x: number; y: number }[] = [];
  for (let i = 0; i < 1400; i++) {
    const pt = { x: fr.x + rng() * fr.w, y: fr.y + rng() * fr.h };
    (rng() > 0.5 ? dotsL : dotsD).push(pt);
  }
  const speckL = stroke('#5fa39b', 1, 0.08);
  const speckD = stroke('#000000', 1, 0.12);
  canvas.drawPoints(PointMode.Points, dotsL.map((p) => Skia.Point(p.x, p.y)), speckL);
  canvas.drawPoints(PointMode.Points, dotsD.map((p) => Skia.Point(p.x, p.y)), speckD);

  canvas.translate(board.x, board.y);
  canvas.scale(l.ppm, l.ppm);
  const px = 1 / l.ppm;
  // gold pinstripe and filigree
  canvas.drawRRect(rrect(0.18, 0.18, WORLD_W - 0.36, WORLD_H - 0.36, 0.3), stroke(C.brass, px * 1.2, 0.35));
  canvas.drawRRect(rrect(0.3, 0.3, WORLD_W - 0.6, WORLD_H - 0.6, 0.25), stroke(C.brass, px * 0.6, 0.2));
  for (const [x, y, sx, sy] of [
    [0.3, 0.3, 1, 1],
    [WORLD_W - 0.3, 0.3, -1, 1],
  ] as const) {
    const sc = path((b) => {
      b.moveTo(x, y + 1.6 * sy);
      b.cubicTo(x + 0.2 * sx, y + 0.6 * sy, x + 0.6 * sx, y + 0.2 * sy, x + 1.6 * sx, y);
      b.moveTo(x + 0.25 * sx, y + 1.1 * sy);
      b.cubicTo(x + 0.6 * sx, y + 0.9 * sy, x + 0.6 * sx, y + 0.6 * sy, x + 0.4 * sx, y + 0.55 * sy);
    });
    canvas.drawPath(sc, stroke(C.brassLight, px * 1, 0.3));
  }
  // engraved centre medallion
  canvas.drawCircle(WORLD_W / 2, WORLD_H * 0.52, 1.25, stroke(C.brass, px * 1, 0.12));
  canvas.drawCircle(WORLD_W / 2, WORLD_H * 0.52, 1.05, stroke(C.brass, px * 0.6, 0.1));

  // Dispenser hood
  const hx = DISPENSER.x;
  const hood = path((b) => {
    b.moveTo(hx - 0.85, 0).lineTo(hx + 0.85, 0).lineTo(hx + 0.32, 0.46).lineTo(hx - 0.32, 0.46).close();
  });
  canvas.drawPath(hood, blur('#000000', 0.5, 0.06));
  canvas.drawPath(hood, linearOnce(hx - 0.85, 0, hx + 0.85, 0, [C.brassDark, C.brass, C.brassShine, C.brass, C.brassDark], [0, 0.25, 0.5, 0.75, 1]));
  canvas.drawPath(hood, stroke(C.brassDark, px * 1.2));
  canvas.drawRRect(rrect(hx - 0.36, 0.4, 0.72, 0.1, 0.04), fill('#120a05'));
  // Upper corner deflectors
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? 0 : WORLD_W;
    const corner = path((b) => {
      b.moveTo(x0, 0).lineTo(x0, 1.0).lineTo(x0 - s * 1.0, 0).close();
    });
    canvas.drawPath(corner, fill(C.walnut));
    canvas.drawLine(x0, 1.0, x0 - s * 1.0, 0, stroke(C.brassLight, 0.06));
  }

  // Aprons and drain
  for (const ap of APRONS) {
    const left = ap.a.x < ap.b.x;
    const poly = path((b) => {
      b.moveTo(ap.a.x, ap.a.y).lineTo(ap.b.x, ap.b.y).lineTo(ap.b.x, WORLD_H + 0.2).lineTo(ap.a.x, WORLD_H + 0.2).close();
    });
    canvas.drawPath(poly, linearOnce(0, ap.a.y, 0, WORLD_H, [C.burgundyLight, C.burgundy, C.burgundyDark]));
    // inner filigree panel
    const ix = left ? 0.35 : WORLD_W - 0.35;
    const inner = path((b) => {
      b.moveTo(ix, ap.a.y + 0.7)
        .lineTo(ap.b.x + (left ? -0.35 : 0.35), ap.b.y + 0.3)
        .lineTo(ap.b.x + (left ? -0.35 : 0.35), WORLD_H - 0.2)
        .lineTo(ix, WORLD_H - 0.2)
        .close();
    });
    canvas.drawPath(inner, stroke(C.brass, px * 1, 0.6));
    // brass rail on top of the apron
    canvas.drawLine(ap.a.x, ap.a.y + 0.04, ap.b.x, ap.b.y + 0.04, stroke('#000000', 0.16, 0.45));
    canvas.drawLine(ap.a.x, ap.a.y, ap.b.x, ap.b.y, stroke(C.brassDark, 0.13));
    canvas.drawLine(ap.a.x, ap.a.y - 0.02, ap.b.x, ap.b.y - 0.02, stroke(C.brassLight, 0.05));
    canvas.drawCircle(ap.b.x, ap.b.y, 0.1, radialOnce(ap.b.x - 0.03, ap.b.y - 0.03, 0.15, [C.brassShine, C.brass, C.brassDark]));
    canvas.drawLine(ap.b.x, ap.b.y, ap.b.x, WORLD_H + 0.2, stroke(C.brassDark, 0.06));
    // rivets
    for (let t = 0.15; t < 0.95; t += 0.2) {
      const rx = ap.a.x + (ap.b.x - ap.a.x) * t;
      const ry = ap.a.y + (ap.b.y - ap.a.y) * t;
      canvas.drawCircle(rx, ry + 0.22, 0.035, fill(C.brassLight, 0.8));
    }
  }
  // drain trough
  const dg = DRAIN_GAP;
  canvas.drawRect(rect(dg.x0, WORLD_H - 0.35, dg.x1 - dg.x0, 0.5), linearOnce(0, WORLD_H - 0.35, 0, WORLD_H, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']));
  for (let x = dg.x0 + 0.2; x < dg.x1 - 0.1; x += 0.3) {
    canvas.drawLine(x, WORLD_H - 0.18, x, WORLD_H, stroke(C.brassDark, 0.04, 0.8));
  }
  canvas.restore();

  // Ornamental brass corners on the frame
  for (const [x, y] of [
    [fr.x - frame, fr.y - frame],
    [fr.x + fr.w + frame, fr.y - frame],
    [fr.x - frame, fr.y + fr.h + frame],
    [fr.x + fr.w + frame, fr.y + fr.h + frame],
  ]) {
    canvas.drawCircle(x, y, frame * 0.75, radialOnce(x - 2, y - 2, frame, [C.brassShine, C.brass, C.brassDark]));
    canvas.drawCircle(x, y, frame * 0.75, stroke(C.brassDark, 1));
    canvas.drawCircle(x, y, frame * 0.25, fill(C.burgundy));
  }

  // --- Bottom control panel
  const pr = l.panel;
  canvas.drawRRect(rrect(pr.x + 2, pr.y + 4, pr.w, pr.h, 12), blur('#000000', 0.55, 5));
  canvas.drawRRect(rrect(pr.x, pr.y, pr.w, pr.h, 12), linearOnce(0, pr.y, 0, pr.y + pr.h, ['#8a4f27', C.walnut, C.walnutDark]));
  woodGrain(canvas, pr, 31, false);
  brassFrame(canvas, { x: pr.x + 3, y: pr.y + 3, w: pr.w - 6, h: pr.h - 6 }, 9, 2.5);
  canvas.drawRRect(rrect(pr.x + 3, pr.y + 3, pr.w - 6, pr.h - 6, 9), linearOnce(0, pr.y, 0, pr.y + pr.h, ['#1a4a47', C.felt, C.feltDeep]));
  const pl = panelLayout(l);
  // info plaque recess
  canvas.drawRRect(rrect(pl.info.x, pl.info.y, pl.info.w, pl.info.h, 6), fill('#000000', 0.28));
  canvas.drawRRect(rrect(pl.info.x, pl.info.y, pl.info.w, pl.info.h, 6), stroke(C.brass, 1, 0.55));

  return rec.finishRecordingAsPicture();
}

/** Placement grid shown during construction. */
export function buildGridPicture(l: Layout): SkPicture {
  const rec = Skia.PictureRecorder();
  const canvas = rec.beginRecording(rect(0, 0, l.W, l.H));
  const pts = [];
  for (let x = GRID * 2; x < WORLD_W; x += GRID * 2) {
    for (let y = GRID * 2; y < WORLD_H; y += GRID * 2) {
      pts.push(Skia.Point(l.board.x + x * l.ppm, l.board.y + y * l.ppm));
    }
  }
  canvas.drawPoints(PointMode.Points, pts, stroke('#9fe8d0', 1.6, 0.18));
  return rec.finishRecordingAsPicture();
}
