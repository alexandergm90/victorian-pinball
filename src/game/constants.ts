// Logical machine coordinates are in metres, y pointing down.
// The playfield is a WORLD_W x WORLD_H rectangle; walls sit on x=0, x=WORLD_W and y=0.
// The bottom edge is open: marbles that fall below DRAIN_Y are lost.

export const WORLD_W = 9;
export const WORLD_H = 14;

export const MARBLE_R = 0.2;
export const GRID = 0.25;
export const ROTATION_STEP = 15;

export const GRAVITY = 11;
export const FIXED_DT = 1 / 120;
export const MAX_STEPS_PER_FRAME = 8;
export const MAX_SPEED = 19;

export const MAX_MARBLES = 12;
export const ROUND_TIME_LIMIT = 90;
export const TEST_TIME_LIMIT = 25;

export const DISPENSER = { x: WORLD_W / 2, y: 0.55 };
/** Area around the dispenser outlet that may not be built on. */
export const DISPENSER_ZONE = { x0: 3.5, x1: 5.5, y0: 0, y1: 1.8 };
export const DRAIN_Y = WORLD_H + MARBLE_R * 2;
/** Flippers may only be installed below this line. */
export const FLIPPER_MIN_Y = WORLD_H * 0.6;
/** Band above the drain that must keep a gap marbles can fall through. */
export const DRAIN_BAND_Y = WORLD_H - 2.4;
export const BUILD_MARGIN = 0.12;

/** Sloped aprons above the drain that funnel marbles toward the flippers. */
export const APRONS = [
  { a: { x: 0, y: 11.2 }, b: { x: 2.7, y: 12.9 } },
  { a: { x: WORLD_W, y: 11.2 }, b: { x: 6.3, y: 12.9 } },
];
/** Opening between the apron tips where marbles drain. */
export const DRAIN_GAP = { x0: 2.7, x1: 6.3 };

export const RELEASE_FIRST_DELAY = 0.6;
export const RELEASE_INTERVAL = 1.15;

/** Base points. All values are tunable. */
export const SCORE = {
  peg: 10,
  fixedPeg: 10,
  ramp: 5,
  bumper: 25,
  spring: 35,
  pinwheel: 20,
  bell: 75,
  lift: 30,
  splitter: 30,
  survivalPerSec: 5,
};

/** Minimum approach speed (m/s) for a contact to score. */
export const MIN_IMPACT = {
  peg: 1.1,
  fixedPeg: 1.1,
  ramp: 2.2,
  bumper: 0.6,
  pinwheel: 1.4,
  bell: 1.5,
};

export const COMBO = {
  window: 3,
  hitsPerStep: 10,
  stepBonus: 0.5,
  /** Combo alone can never push the multiplier past this. */
  maxComboMultiplier: 4,
};

export const ANTI_EXPLOIT = {
  /** Same marble re-hitting the same part within this time does not score. */
  pairCooldown: 0.18,
  /** Recent-hit window used for diminishing returns on one component. */
  recentWindow: 4,
  /** Each recent hit reduces reward by this fraction (1 / (1 + k*n)). */
  diminishK: 0.3,
  minFactor: 0.15,
  /** Speed below which a marble counts as resting. */
  stillSpeed: 0.3,
  stillTime: 2.4,
  maxNudges: 2,
  /** Survival points only while moving at least this fast. */
  activeSpeed: 0.6,
};

/** Fixed brass scoring pegs that are part of every cabinet. */
export const FIXED_PEGS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 1.0, y: 2.3 },
  { x: 8.0, y: 2.3 },
  { x: 2.0, y: 2.9 },
  { x: 7.0, y: 2.9 },
  { x: 0.9, y: 9.6 },
  { x: 8.1, y: 9.6 },
  { x: 4.5, y: 9.0 },
];
export const FIXED_PEG_R = 0.11;
