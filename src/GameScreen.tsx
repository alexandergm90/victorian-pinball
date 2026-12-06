import { Canvas, Picture, Skia, useTypeface, type SkPicture } from '@shopify/react-native-skia';
import { useFonts } from 'expo-font';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GameEngine } from './engine/GameEngine';
import { Fonts } from './render/fonts';
import { computeLayout } from './render/layout';
import { useGame } from './state/store';
import { GameOverOverlay, PauseOverlay, RecordsOverlay, RewardOverlay, RoundOverOverlay } from './ui/Overlays';

const PLAYFAIR_BLACK = require('../assets/fonts/PlayfairDisplay_900Black.ttf');
const PLAYFAIR_BOLD = require('../assets/fonts/PlayfairDisplay_700Bold.ttf');
const FELL = require('../assets/fonts/IMFellEnglish_400Regular.ttf');

export default function GameScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const display = useTypeface(PLAYFAIR_BLACK);
  const bold = useTypeface(PLAYFAIR_BOLD);
  const body = useTypeface(FELL);
  const [rnFontsLoaded] = useFonts({
    PlayfairDisplay_900Black: PLAYFAIR_BLACK,
    PlayfairDisplay_700Bold: PLAYFAIR_BOLD,
    IMFellEnglish_400Regular: FELL,
  });
  const empty = useMemo(() => {
    const rec = Skia.PictureRecorder();
    rec.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
    return rec.finishRecordingAsPicture();
  }, []);
  const picture = useSharedValue<SkPicture>(empty);
  const engineRef = useRef<GameEngine | null>(null);
  const [cabinet, setCabinet] = useState<SkPicture | null>(null);
  const [hydrated, setHydrated] = useState(useGame.persist.hasHydrated());

  const phase = useGame((s) => s.phase);
  const paused = useGame((s) => s.paused);
  const showRecords = useGame((s) => s.showRecords);

  useEffect(() => {
    const unsub = useGame.persist.onFinishHydration(() => setHydrated(true));
    if (useGame.persist.hasHydrated()) setHydrated(true);
    return unsub;
  }, []);

  const layout = useMemo(() => computeLayout(width, height, { top: insets.top, bottom: insets.bottom }), [width, height, insets.top, insets.bottom]);
  const fonts = useMemo(() => (display && bold && body ? new Fonts({ display, bold, body }) : null), [display, bold, body]);

  // Create / resize the engine. It owns the frame loop and never re-renders React per frame.
  useEffect(() => {
    if (!fonts || !hydrated) return;
    let engine = engineRef.current;
    if (!engine) {
      engine = new GameEngine(layout, fonts, picture);
      engineRef.current = engine;
      engine.start();
      if (__DEV__) (globalThis as unknown as { __engine?: GameEngine }).__engine = engine;
    } else {
      engine.resize(layout);
    }
    setCabinet(engine.cabinetPicture);
  }, [fonts, hydrated, layout, picture]);

  useEffect(() => () => engineRef.current?.stop(), []);

  // Pause when the app leaves the foreground; nothing advances while closed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        const st = useGame.getState();
        if (st.phase === 'running' && !st.paused) st.setPaused(true);
      }
    });
    return () => sub.remove();
  }, []);

  const gesture = useMemo(
    () =>
      Gesture.Manual()
        .runOnJS(true)
        .onTouchesDown((e, manager) => {
          manager.activate();
          for (const t of e.changedTouches) engineRef.current?.onTouchDown(t.id, t.x, t.y);
        })
        .onTouchesMove((e) => {
          for (const t of e.changedTouches) engineRef.current?.onTouchMove(t.id, t.x, t.y);
        })
        .onTouchesUp((e, manager) => {
          for (const t of e.changedTouches) engineRef.current?.onTouchUp(t.id, t.x, t.y);
          if (e.numberOfTouches === 0) manager.end();
        })
        .onTouchesCancelled((e, manager) => {
          for (const t of e.changedTouches) engineRef.current?.onTouchUp(t.id, -9999, -9999);
          manager.end();
        }),
    [],
  );

  const ready = !!fonts && hydrated && rnFontsLoaded && !!cabinet;

  return (
    <View style={styles.root}>
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          <Canvas style={StyleSheet.absoluteFill}>
            {cabinet && <Picture picture={cabinet} />}
            <Picture picture={picture as unknown as SkPicture} />
          </Canvas>
        </View>
      </GestureDetector>
      {!ready && (
        <View style={[StyleSheet.absoluteFill, styles.loading]}>
          <ActivityIndicator color="#c7962f" />
        </View>
      )}
      {ready && phase === 'roundOver' && <RoundOverOverlay />}
      {ready && phase === 'reward' && <RewardOverlay />}
      {ready && phase === 'gameOver' && <GameOverOverlay />}
      {ready && paused && (phase === 'running' || phase === 'build') && <PauseOverlay onDebugSpawn={() => engineRef.current?.debugSpawnMarble()} />}
      {ready && showRecords && <RecordsOverlay />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0604' },
  loading: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b0604' },
});
