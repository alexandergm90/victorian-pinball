# The Bellworks — project notes for Claude

Original physics roguelite: build a Victorian mechanical pinball cabinet and improve it each round.
The concept art (Bellworks/Clocktower mockups) shared in chat is the visual reference: walnut,
dark teal felt, brass, copper, burgundy enamel, cream serif type.

See README.md for running, checks and the code map. Also follow AGENTS.md (Expo SDK 58 rules).

## Decisions
- Stack: Expo SDK 58, React Native 0.88, TypeScript, @shopify/react-native-skia 2.x, Planck.js,
  Zustand + AsyncStorage, Reanimated 4, Gesture Handler (Manual gesture for multitouch), expo-audio, expo-haptics.
- iOS-first, portrait, offline. Web is used only for quick previews.
- World units are metres (9 x 14 playfield, y down). Geometry lives in `src/game/defs.ts` and is shared
  by physics, placement and art, so keep them in sync through that file.
- The simulation in `src/game/` must stay free of React/RN imports so `npm test` and the probes run in Node.
- Fixed 1/120 s physics step, bullet marbles, max speed 19 m/s, max 12 marbles, 90 s round limit.
- Anti-exploit: per marble/part cooldowns, minimum impact speeds, diminishing returns per part,
  limited charges, stuck-marble nudge then removal, combo multiplier capped at x4 (+ bell bonus).
- Auto flippers are deliberately weaker than manual ones (outer-blade trigger, 60% swing, 0.9 s cooldown).
- Closing the app mid-round restarts that round from construction (no time passes while closed).
- Art is procedural Skia (no image generation was available). Sounds are synthesised by `scripts/gen-sounds.ts`.

## Gotchas
- The in-app browser pane throttles requestAnimationFrame to about 3 fps when it isn't fully on screen,
  so web play looks slow motion there. Real devices run at display rate.
- Editing files while the web preview is open can leave a stale engine after Fast Refresh. Reload the page.
- In dev builds `globalThis.__engine` exposes the engine for debugging.
