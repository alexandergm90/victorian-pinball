import type { Layout, Rect } from './layout';

export interface HudLayout {
  name: Rect;
  round: Rect;
  pause: Rect;
  counter: Rect;
  goal: Rect;
  digits: number;
  digitW: number;
}

export function hudLayout(l: Layout): HudLayout {
  const h = l.hud;
  const row1H = Math.round(h.h * 0.44);
  const gap = 5;
  const row2Y = h.y + row1H + gap;
  const row2H = h.h - row1H - gap - 2;
  const roundW = Math.round(h.w * 0.3);
  const digits = 6;
  const pause: Rect = { x: h.x, y: row2Y, w: row2H, h: row2H };
  const goalW = Math.round(h.w * 0.3);
  const goal: Rect = { x: h.x + h.w - goalW, y: row2Y + row2H * 0.12, w: goalW, h: row2H * 0.76 };
  const counterAvail = goal.x - (pause.x + pause.w) - 12;
  const digitW = Math.min(row2H * 0.62, (counterAvail - 16) / digits);
  const cw = digitW * digits + 16;
  const counter: Rect = { x: pause.x + pause.w + 6 + (counterAvail - cw) / 2, y: row2Y, w: cw, h: row2H };
  return {
    name: { x: h.x, y: h.y, w: h.w - roundW - 6, h: row1H },
    round: { x: h.x + h.w - roundW, y: h.y, w: roundW, h: row1H },
    pause,
    counter,
    goal,
    digits,
    digitW,
  };
}

export interface PanelLayout {
  info: Rect;
  editButtons: Rect[];
  test: Rect;
  drawer: Rect;
  release: Rect;
  flipL: Rect;
  flipR: Rect;
  reserve: Rect;
  speed: Rect;
  centerButton: Rect;
}

export const EDIT_BUTTONS = ['undo', 'rotL', 'rotR', 'mirror', 'auto', 'stow'] as const;
export type EditButton = (typeof EDIT_BUTTONS)[number];

export function panelLayout(l: Layout): PanelLayout {
  const p = l.panel;
  const pad = 8;
  const info: Rect = { x: p.x + pad, y: p.y + 6, w: p.w - pad * 2, h: 26 };
  const row2Y = info.y + info.h + 6;
  const row2H = 40;
  const rw = Math.min(112, Math.round(p.w * 0.29));
  const test: Rect = { x: p.x + p.w - pad - rw, y: row2Y, w: rw, h: row2H };
  const editW = test.x - 8 - (p.x + pad);
  const n = EDIT_BUTTONS.length;
  const bs = Math.min(row2H, editW / n - 4);
  const step = editW / n;
  const editButtons = EDIT_BUTTONS.map((_, i) => ({ x: p.x + pad + i * step + (step - bs) / 2, y: row2Y + (row2H - bs) / 2, w: bs, h: bs }));
  const row3Y = row2Y + row2H + 6;
  const row3H = p.y + p.h - row3Y - 8;
  const drawer: Rect = { x: p.x + pad, y: row3Y, w: test.x - 8 - (p.x + pad), h: row3H };
  const release: Rect = { x: test.x, y: row3Y, w: rw, h: row3H };

  const simTop = info.y + info.h + 6;
  const simH = p.y + p.h - simTop - 8;
  const fw = Math.round(p.w * 0.3);
  const flipL: Rect = { x: p.x + pad, y: simTop, w: fw, h: simH };
  const flipR: Rect = { x: p.x + p.w - pad - fw, y: simTop, w: fw, h: simH };
  const cx = flipL.x + fw + 8;
  const cw = flipR.x - 8 - cx;
  const reserve: Rect = { x: cx, y: simTop, w: cw, h: simH * 0.42 };
  const lowerY = simTop + simH * 0.48;
  const lowerH = simH - simH * 0.48;
  const speed: Rect = { x: cx, y: lowerY, w: cw * 0.42, h: lowerH };
  const centerButton: Rect = { x: cx + cw * 0.46, y: lowerY, w: cw * 0.54, h: lowerH };
  return { info, editButtons, test, drawer, release, flipL, flipR, reserve, speed, centerButton };
}

/** Drawer tile rects for the visible component types. */
export function drawerTiles(drawer: Rect, count: number): Rect[] {
  if (count === 0) return [];
  const gap = 4;
  const tw = Math.min(58, (drawer.w - 8 - gap * (count - 1)) / count);
  const th = drawer.h - 10;
  const total = tw * count + gap * (count - 1);
  const x0 = drawer.x + (drawer.w - total) / 2;
  return Array.from({ length: count }, (_, i) => ({ x: x0 + i * (tw + gap), y: drawer.y + 5, w: tw, h: th }));
}
