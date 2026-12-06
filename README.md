# The Bellworks

A physics roguelite where you build your own Victorian mechanical pinball cabinet. Arrange
brass, walnut and copper mechanisms, release steel marbles, hit the round's target score,
choose a new part, and keep improving the same machine round after round.

Portrait, iOS-first, fully offline. Built with Expo (SDK 58), React Native, TypeScript,
React Native Skia, Planck.js (Box2D), Zustand and Reanimated.

## Running it

```powershell
npm install
```

```powershell
npm run setup-web
```

```powershell
npx expo start
```

- **iPhone (recommended):** the project uses native modules (Skia, Reanimated, Gesture Handler,
  expo-audio), so it needs a development build, not Expo Go:
  `npx eas-cli@latest build --profile development --platform ios`, install the build,
  then `npx expo start` and open it from the dev client.
  On a Mac: `npx expo run:ios --device`.
- **Web (quick look):** `npm run web`. `npm run setup-web` copies `canvaskit.wasm` into `public/`
  first; that file is gitignored, so run it after every fresh clone.

## Checks

```powershell
npm run typecheck
```

```powershell
npm test
```

```powershell
npm run balance
```

`balance` and `probe` run the real simulation headlessly and print score distributions for the
starting machine and an advanced late-game machine.

## How to play

1. **Construction:** drag parts from the drawer onto the board. Tap a part to select it, drag
   to move it, use the brass knob or the rotate buttons to turn it, and use the other buttons to
   mirror, toggle auto mode, return it to the drawer or undo. Invalid spots show red with a reason.
   **TEST** drops one marble through the real simulation and resets everything afterwards.
2. **RELEASE** starts the round. Marbles drop from the glass dispenser one after another.
   **FLIP** fires your flippers: left button for left-side flippers, right for right-side.
   The lever switches between 1× and 2× speed.
3. Reach the goal before every marble drains, or before the 90-second limit, to open the
   **Parts Drawer** and choose one of three rewards. Miss it and the run ends.

## Code map

| Path | What it holds |
| --- | --- |
| `src/game/` | Pure TypeScript, no React: constants, component definitions, placement rules, `Simulation` (physics, scoring, anti-exploit), progression and rewards. Fully testable in Node. |
| `src/render/` | Skia artwork: static cabinet picture, mechanism sprites, marbles, particles, HUD and panel. |
| `src/engine/GameEngine.ts` | Fixed-timestep loop, input handling, and dynamic picture recording into a Reanimated shared value. No React state updates per frame. |
| `src/state/store.ts` | Zustand store persisted to AsyncStorage: run, records, settings. |
| `src/ui/` | React Native overlays: pause, results, parts drawer, records. |
| `src/audio/` | Pooled sound effects and haptics. |
| `scripts/gen-sounds.ts` | Synthesises every sound effect (`npm run sounds`). |

The debug tools are available in dev builds only, from the pause menu: collision-shape overlay,
spawn marble, grant parts, reset board and win round.
