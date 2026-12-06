import {
  BlendMode,
  BlurStyle,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  TileMode,
  type SkCanvas,
  type SkFont,
  type SkPaint,
  type SkPath,
  type SkPathBuilder,
} from '@shopify/react-native-skia';

/** Victorian cabinet palette, matched to the concept art. */
export const C = {
  walnutDark: '#2a160b',
  walnut: '#5a3119',
  walnutMid: '#7b4523',
  walnutLight: '#a2622f',
  felt: '#123f3e',
  feltDeep: '#0b2b2b',
  feltLight: '#1d5753',
  brassDark: '#6b4a14',
  brass: '#c7962f',
  brassLight: '#f2d27a',
  brassShine: '#fff4c9',
  copper: '#b0603a',
  copperDark: '#6a3018',
  copperLight: '#e8a17a',
  burgundy: '#7a1a1f',
  burgundyDark: '#4a0c10',
  burgundyLight: '#b0333a',
  red: '#c3302a',
  cream: '#f3e6c4',
  creamDark: '#c9b68a',
  ink: '#22140a',
  mint: '#5dffb5',
  danger: '#ff5a4a',
  steel: '#c9d0d6',
  glass: '#cfe9ea',
};

const colorCache = new Map<string, ReturnType<typeof Skia.Color>>();
export function col(hex: string) {
  let c = colorCache.get(hex);
  if (!c) {
    c = Skia.Color(hex);
    colorCache.set(hex, c);
  }
  return c;
}

export function paint(): SkPaint {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  return p;
}

const fillCache = new Map<string, SkPaint>();
/** Cached solid fill paint. Do not mutate the result. */
export function fill(hex: string, alpha = 1): SkPaint {
  alpha = Math.max(0, Math.min(1, Math.round(alpha * 40) / 40));
  const key = `${hex}|${alpha}`;
  let p = fillCache.get(key);
  if (!p) {
    p = paint();
    p.setColor(col(hex));
    if (alpha < 1) p.setAlphaf(alpha);
    fillCache.set(key, p);
  }
  return p;
}

const strokeCache = new Map<string, SkPaint>();
/** Cached stroke paint. Do not mutate the result. */
export function stroke(hex: string, width: number, alpha = 1): SkPaint {
  alpha = Math.max(0, Math.min(1, Math.round(alpha * 40) / 40));
  width = Math.round(width * 1000) / 1000;
  const key = `${hex}|${width}|${alpha}`;
  let p = strokeCache.get(key);
  if (!p) {
    p = paint();
    p.setColor(col(hex));
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(width);
    p.setStrokeCap(StrokeCap.Round);
    p.setStrokeJoin(StrokeJoin.Round);
    if (alpha < 1) p.setAlphaf(alpha);
    strokeCache.set(key, p);
  }
  return p;
}

const shaderCache = new Map<string, SkPaint>();

/** Cached linear-gradient fill keyed by `key` (geometry must be constant for a key). */
export function linear(
  key: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colors: string[],
  pos: number[] | null = null,
  style: 'fill' | 'stroke' = 'fill',
  strokeWidth = 1,
): SkPaint {
  const k = `L|${key}`;
  let p = shaderCache.get(k);
  if (!p) {
    p = paint();
    p.setShader(
      Skia.Shader.MakeLinearGradient(Skia.Point(x0, y0), Skia.Point(x1, y1), colors.map(col), pos, TileMode.Clamp),
    );
    if (style === 'stroke') {
      p.setStyle(PaintStyle.Stroke);
      p.setStrokeWidth(strokeWidth);
      p.setStrokeCap(StrokeCap.Round);
      p.setStrokeJoin(StrokeJoin.Round);
    }
    shaderCache.set(k, p);
  }
  return p;
}

/** Cached radial-gradient fill keyed by `key`. */
export function radial(key: string, cx: number, cy: number, r: number, colors: string[], pos: number[] | null = null): SkPaint {
  const k = `R|${key}`;
  let p = shaderCache.get(k);
  if (!p) {
    p = paint();
    p.setShader(Skia.Shader.MakeRadialGradient(Skia.Point(cx, cy), r, colors.map(col), pos, TileMode.Clamp));
    shaderCache.set(k, p);
  }
  return p;
}

/** Uncached linear gradient for one-off (static layer) drawing. */
export function linearOnce(x0: number, y0: number, x1: number, y1: number, colors: string[], pos: number[] | null = null): SkPaint {
  const p = paint();
  p.setShader(Skia.Shader.MakeLinearGradient(Skia.Point(x0, y0), Skia.Point(x1, y1), colors.map(col), pos, TileMode.Clamp));
  return p;
}

export function radialOnce(cx: number, cy: number, r: number, colors: string[], pos: number[] | null = null): SkPaint {
  const p = paint();
  p.setShader(Skia.Shader.MakeRadialGradient(Skia.Point(cx, cy), r, colors.map(col), pos, TileMode.Clamp));
  return p;
}

const blurCache = new Map<string, SkPaint>();
/** Soft shadow / glow paint. Sigma is in local units (respects the canvas matrix). */
export function blur(hex: string, alpha: number, sigma: number, additive = false): SkPaint {
  const key = `${hex}|${alpha}|${sigma}|${additive}`;
  let p = blurCache.get(key);
  if (!p) {
    p = paint();
    p.setColor(col(hex));
    p.setAlphaf(alpha);
    p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, sigma, true));
    if (additive) p.setBlendMode(BlendMode.Plus);
    blurCache.set(key, p);
  }
  return p;
}

/** Glow paint with a per-frame alpha (not cached). */
export function glowPaint(hex: string, alpha: number, sigma: number): SkPaint {
  const p = paint();
  p.setColor(col(hex));
  p.setAlphaf(Math.max(0, Math.min(1, alpha)));
  p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, sigma, true));
  p.setBlendMode(BlendMode.Screen);
  return p;
}

/** Blurred outline glow (stroke only, so it never washes out what it surrounds). */
export function glowStroke(hex: string, alpha: number, sigma: number, width: number): SkPaint {
  const p = glowPaint(hex, alpha, sigma);
  p.setStyle(PaintStyle.Stroke);
  p.setStrokeWidth(width);
  return p;
}

export function alphaPaint(alpha: number): SkPaint {
  const p = paint();
  p.setAlphaf(alpha);
  return p;
}

export function path(build: (b: SkPathBuilder) => void): SkPath {
  const b = Skia.PathBuilder.Make();
  build(b);
  return b.build();
}

const pathCache = new Map<string, SkPath>();
export function cachedPath(key: string, build: (b: SkPathBuilder) => void): SkPath {
  let p = pathCache.get(key);
  if (!p) {
    p = path(build);
    pathCache.set(key, p);
  }
  return p;
}

export function rrect(x: number, y: number, w: number, h: number, r: number) {
  return Skia.RRectXY(Skia.XYWHRect(x, y, w, h), r, r);
}

export function rect(x: number, y: number, w: number, h: number) {
  return Skia.XYWHRect(x, y, w, h);
}

export function textCentered(canvas: SkCanvas, text: string, cx: number, baseline: number, font: SkFont, p: SkPaint) {
  const w = font.getTextWidth(text, p);
  canvas.drawText(text, cx - w / 2, baseline, p, font);
}

export function textWidth(font: SkFont, text: string): number {
  return font.getTextWidth(text);
}

/** Polished brass gradient across a vertical span. */
export const BRASS_STOPS = [C.brassShine, C.brassLight, C.brass, C.brassDark, C.brass];
export const BRASS_POS = [0, 0.18, 0.5, 0.82, 1];
