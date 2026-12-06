import type { SkCanvas } from '@shopify/react-native-skia';
import type { Fonts } from './fonts';
import type { Layout } from './layout';
import { C, fill, stroke, textCentered } from './paint';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
}
interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  max: number;
}
interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  big: boolean;
}
interface Ring {
  x: number;
  y: number;
  life: number;
  max: number;
  r: number;
}

const MAX_SPARKS = 140;
const MAX_PUFFS = 50;
const MAX_FLOATERS = 24;

/** Cosmetic effects in world metres; capped so busy machines stay readable. */
export class Particles {
  sparks: Spark[] = [];
  puffs: Puff[] = [];
  floaters: Floater[] = [];
  rings: Ring[] = [];

  clear() {
    this.sparks.length = 0;
    this.puffs.length = 0;
    this.floaters.length = 0;
    this.rings.length = 0;
  }

  spark(x: number, y: number, nx: number, ny: number, n: number) {
    // Fewer sparks when the board is busy.
    const budget = Math.max(1, Math.round(n * (this.sparks.length > 80 ? 0.4 : 1)));
    for (let i = 0; i < budget; i++) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
      const a = Math.atan2(ny, nx) + (Math.random() - 0.5) * 1.8;
      const sp = 2 + Math.random() * 4;
      const life = 0.18 + Math.random() * 0.22;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life });
    }
  }

  steam(x: number, y: number, n = 6) {
    for (let i = 0; i < n; i++) {
      if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
      const life = 0.6 + Math.random() * 0.5;
      this.puffs.push({
        x: x + (Math.random() - 0.5) * 0.2,
        y,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -0.6 - Math.random() * 0.8,
        r: 0.08 + Math.random() * 0.08,
        life,
        max: life,
      });
    }
  }

  score(x: number, y: number, points: number, big: boolean) {
    // Merge with a recent nearby floater to avoid text spam.
    for (const f of this.floaters) {
      if (f.max - f.life < 0.25 && Math.abs(f.x - x) < 0.8 && Math.abs(f.y - y) < 0.8) {
        const v = parseInt(f.text.slice(1), 10) + points;
        f.text = `+${v}`;
        f.big = f.big || big || v >= 100;
        return;
      }
    }
    if (this.floaters.length >= MAX_FLOATERS) this.floaters.shift();
    const life = big ? 1.2 : 0.85;
    this.floaters.push({ x, y, text: `+${points}`, life, max: life, big });
  }

  ring(x: number, y: number, r: number) {
    this.rings.push({ x, y, r, life: 0.6, max: 0.6 });
  }

  update(dt: number) {
    for (const s of this.sparks) {
      s.life -= dt;
      s.vy += 9 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const p of this.puffs) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.r += dt * 0.35;
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= dt * 0.9;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
  }

  /** World-space effects (call inside the board transform). */
  drawWorld(canvas: SkCanvas) {
    for (const p of this.puffs) {
      const t = p.life / p.max;
      canvas.drawCircle(p.x, p.y, p.r, fill('#e8efe9', 0.32 * t));
    }
    for (const s of this.sparks) {
      const t = s.life / s.max;
      const col = t > 0.6 ? '#fff6d0' : t > 0.3 ? '#ffd36b' : '#e07a2a';
      canvas.drawLine(s.x, s.y, s.x - s.vx * 0.025, s.y - s.vy * 0.025, stroke(col, 0.035, Math.min(1, t * 1.5)));
    }
    for (const r of this.rings) {
      const t = r.life / r.max;
      canvas.drawCircle(r.x, r.y, r.r * (1.6 - t * 0.6), stroke(C.brassLight, 0.05, t * 0.8));
    }
  }

  /** Floating score text, drawn in pixel space so it stays crisp. */
  drawText(canvas: SkCanvas, l: Layout, fonts: Fonts) {
    for (const f of this.floaters) {
      const t = f.life / f.max;
      const sx = l.board.x + f.x * l.ppm;
      const sy = l.board.y + f.y * l.ppm;
      const size = (f.big ? 20 : 14) * (1 + (1 - t) * 0.1);
      const font = fonts.display(size);
      const a = Math.min(1, t * 2.2);
      textCentered(canvas, f.text, sx + 1, sy + 1.5, font, fill('#1a0805', 0.7 * a));
      textCentered(canvas, f.text, sx, sy, font, fill(f.big ? '#fff1b8' : C.cream, a));
    }
  }
}
