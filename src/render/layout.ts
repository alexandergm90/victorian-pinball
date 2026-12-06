import { WORLD_H, WORLD_W } from '../game/constants';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  W: number;
  H: number;
  /** Cabinet outer rect (may be narrower than the screen on tablets / web). */
  cab: Rect;
  hud: Rect;
  /** Playfield in pixels. World (0,0) maps to (board.x, board.y). */
  board: Rect;
  ppm: number;
  frame: number;
  panel: Rect;
}

export function computeLayout(W: number, H: number, insets: { top: number; bottom: number }): Layout {
  const cabW = Math.min(W, Math.round(H * 0.54));
  const cabX = Math.round((W - cabW) / 2);
  const top = insets.top + 4;
  const bottom = H - Math.max(insets.bottom, 6);
  const hudH = Math.max(84, Math.min(104, H * 0.11));
  const panelH = Math.max(150, Math.min(186, H * 0.2));
  const frame = Math.max(9, Math.round(cabW * 0.028));
  const side = Math.max(10, Math.round(cabW * 0.035));

  const availW = cabW - side * 2 - frame * 2;
  const availTop = top + hudH + frame;
  const availBottom = bottom - panelH - frame;
  const availH = availBottom - availTop;
  const ppm = Math.min(availW / WORLD_W, availH / WORLD_H);
  const bw = ppm * WORLD_W;
  const bh = ppm * WORLD_H;
  const bx = cabX + (cabW - bw) / 2;
  const by = availTop + (availH - bh) / 2;

  return {
    W,
    H,
    cab: { x: cabX, y: 0, w: cabW, h: H },
    hud: { x: cabX + side, y: top, w: cabW - side * 2, h: by - frame - top },
    board: { x: bx, y: by, w: bw, h: bh },
    ppm,
    frame,
    panel: { x: cabX + side, y: by + bh + frame + 4, w: cabW - side * 2, h: bottom - (by + bh + frame + 4) },
  };
}

export function inRect(r: Rect, x: number, y: number, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

export function toWorldPx(l: Layout, sx: number, sy: number) {
  return { x: (sx - l.board.x) / l.ppm, y: (sy - l.board.y) / l.ppm };
}

export function toScreen(l: Layout, wx: number, wy: number) {
  return { x: l.board.x + wx * l.ppm, y: l.board.y + wy * l.ppm };
}
