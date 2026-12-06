import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import React from 'react';

/** Web: load CanvasKit before importing anything that touches Skia. */
export default function AppRoot() {
  return <WithSkiaWeb getComponent={() => import('./GameScreen')} opts={{ locateFile: (file: string) => `/${file}` }} fallback={null} />;
}
