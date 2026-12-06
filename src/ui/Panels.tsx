import { Canvas, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import type { ComponentType } from '../game/types';
import { brassFrame } from '../render/cabinet';
import { BRASS_POS, BRASS_STOPS, C, fill, linearOnce, rect, rrect, stroke } from '../render/paint';
import { drawComponentIcon } from '../render/ui';
import { drawMarble } from '../render/mechanisms';
import { MARBLE_R } from '../game/constants';

export const FONT = {
  display: 'PlayfairDisplay_900Black',
  bold: 'PlayfairDisplay_700Bold',
  body: 'IMFellEnglish_400Regular',
};

function usePicture(w: number, h: number, draw: (c: ReturnType<ReturnType<typeof Skia.PictureRecorder>['beginRecording']>) => void, deps: unknown[]) {
  return useMemo<SkPicture | null>(() => {
    if (w <= 0 || h <= 0) return null;
    const rec = Skia.PictureRecorder();
    const c = rec.beginRecording(rect(0, 0, w, h));
    draw(c);
    return rec.finishRecordingAsPicture();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, ...deps]);
}

/** Walnut board with a brass frame and felt inset, drawn with Skia. */
export function WoodPanel({ style, children, felt = true }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode; felt?: boolean }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const pic = usePicture(
    size.w,
    size.h,
    (c) => {
      const { w, h } = size;
      c.drawRRect(rrect(0, 0, w, h, 16), linearOnce(0, 0, w, 0, [C.walnutDark, C.walnutMid, C.walnut, C.walnutDark], [0, 0.3, 0.7, 1]));
      for (let i = 0; i < 28; i++) {
        const x = (i * 37) % w;
        c.drawLine(x, 0, x + ((i * 13) % 9) - 4, h, stroke(i % 2 ? '#1a0b04' : '#8a5229', 1, 0.15));
      }
      brassFrame(c, { x: 8, y: 8, w: w - 16, h: h - 16 }, 10, 3);
      if (felt) c.drawRRect(rrect(8, 8, w - 16, h - 16, 10), linearOnce(0, 0, 0, h, ['#1d5753', C.felt, C.feltDeep]));
      else c.drawRRect(rrect(8, 8, w - 16, h - 16, 10), linearOnce(0, 0, 0, h, ['#5a3119', '#3a1d0c']));
      c.drawRRect(rrect(14, 14, w - 28, h - 28, 7), stroke(C.brass, 1, 0.45));
    },
    [felt],
  );
  return (
    <View style={style} onLayout={onLayout}>
      {pic && (
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Picture picture={pic} />
        </Canvas>
      )}
      {children}
    </View>
  );
}

/** Engraved brass button rendered with Skia. */
export function BrassButton({ label, onPress, variant = 'brass', style, small }: { label: string; onPress: () => void; variant?: 'brass' | 'red' | 'dark'; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [down, setDown] = useState(false);
  const pic = usePicture(
    size.w,
    size.h,
    (c) => {
      const { w, h } = size;
      const d = down ? 2 : 0;
      c.drawRRect(rrect(1, 3, w - 2, h - 4, h * 0.3), fill('#000000', 0.45));
      c.drawRRect(rrect(0, d, w, h - 3, h * 0.3), linearOnce(0, d, 0, h - 3 + d, BRASS_STOPS, BRASS_POS));
      c.drawRRect(rrect(0, d, w, h - 3, h * 0.3), stroke(C.brassDark, 1.2));
      if (variant !== 'brass') {
        const cols = variant === 'red' ? [C.burgundyLight, C.burgundy, C.burgundyDark] : ['#2a4a46', '#163634', '#0b2020'];
        c.drawRRect(rrect(4, 4 + d, w - 8, h - 11, h * 0.25), linearOnce(0, 4 + d, 0, h - 7 + d, cols));
      }
    },
    [down, variant],
  );
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={[{ height: small ? 40 : 52, minWidth: 120, justifyContent: 'center', alignItems: 'center' }, style]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {pic && (
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Picture picture={pic} />
        </Canvas>
      )}
      <Text
        style={{
          fontFamily: FONT.display,
          fontSize: small ? 15 : 19,
          color: variant === 'brass' ? C.ink : C.cream,
          marginTop: down ? 1 : -2,
          letterSpacing: 0.5,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Small Skia illustration of a component (or marble / gauge) for reward cards. */
export function ComponentIcon({ icon, size }: { icon: ComponentType | 'marble' | 'gauge'; size: number }) {
  const pic = usePicture(
    size,
    size,
    (c) => {
      c.drawCircle(size / 2, size / 2, size * 0.48, fill('#0b2b2b'));
      c.drawCircle(size / 2, size / 2, size * 0.48, stroke(C.brass, 2));
      if (icon === 'marble') {
        const s = (size * 0.28) / MARBLE_R;
        c.save();
        c.translate(size / 2, size / 2);
        c.scale(s, s);
        drawMarble(c, 0, 0);
        c.restore();
      } else if (icon === 'gauge') {
        const cx = size / 2;
        const cy = size / 2;
        const r = size * 0.3;
        c.drawCircle(cx, cy, r + 4, linearOnce(0, cy - r, 0, cy + r, BRASS_STOPS, BRASS_POS));
        c.drawCircle(cx, cy, r, fill(C.cream));
        for (let i = 0; i <= 6; i++) {
          const a = ((-210 + i * 40) * Math.PI) / 180;
          c.drawLine(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75, cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95, stroke(C.ink, 1.5));
        }
        const na = (-20 * Math.PI) / 180;
        c.drawLine(cx, cy, cx + Math.cos(na) * r * 0.8, cy + Math.sin(na) * r * 0.8, stroke(C.burgundy, 2.5));
        c.drawCircle(cx, cy, 3, fill(C.brassDark));
      } else {
        drawComponentIcon(c, icon, size / 2, size / 2, size * 0.78, size * 0.78);
      }
    },
    [icon],
  );
  return (
    <View style={{ width: size, height: size }}>
      {pic && (
        <Canvas style={StyleSheet.absoluteFill}>
          <Picture picture={pic} />
        </Canvas>
      )}
    </View>
  );
}

export const text = StyleSheet.create({
  title: { fontFamily: FONT.display, fontSize: 30, color: C.cream, textAlign: 'center', textShadowColor: '#000', textShadowRadius: 4, textShadowOffset: { width: 0, height: 2 } },
  heading: { fontFamily: FONT.display, fontSize: 20, color: C.brassLight, textAlign: 'center' },
  body: { fontFamily: FONT.body, fontSize: 16, color: C.cream, textAlign: 'center' },
  small: { fontFamily: FONT.body, fontSize: 13, color: C.creamDark, textAlign: 'center' },
  number: { fontFamily: FONT.display, fontSize: 26, color: C.cream, textAlign: 'center' },
});
