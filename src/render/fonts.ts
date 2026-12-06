import { Skia, type SkFont, type SkTypeface } from '@shopify/react-native-skia';

export interface Typefaces {
  display: SkTypeface; // Playfair Display Black
  bold: SkTypeface; // Playfair Display Bold
  body: SkTypeface; // IM Fell English
}

export class Fonts {
  private cache = new Map<string, SkFont>();
  constructor(private faces: Typefaces) {}

  private get(face: keyof Typefaces, size: number): SkFont {
    const s = Math.round(size * 2) / 2;
    const key = `${face}|${s}`;
    let f = this.cache.get(key);
    if (!f) {
      f = Skia.Font(this.faces[face], s);
      this.cache.set(key, f);
    }
    return f;
  }

  display(size: number) {
    return this.get('display', size);
  }
  bold(size: number) {
    return this.get('bold', size);
  }
  body(size: number) {
    return this.get('body', size);
  }
}
