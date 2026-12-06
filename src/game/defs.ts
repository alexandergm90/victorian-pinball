import type { ComponentType } from './types';
import { SCORE } from './constants';

/**
 * Shared component definition table. Physics (physics.ts), placement rules
 * (placement.ts) and artwork (render/mechanisms.ts) all read their geometry
 * from here so sprites and collision bodies stay aligned.
 *
 * All sizes are in metres in the component's local frame: origin at the
 * placement centre, unrotated, y pointing down.
 */
export interface ComponentDef {
  type: ComponentType;
  name: string;
  blurb: string;
  /** Local footprint rectangle (centred) used for placement and overlap checks. */
  footprint: { w: number; h: number };
  baseScore: number;
  /** Activations per round for limited mechanisms. */
  charges?: number;
  /** Seconds between activations for triggered mechanisms. */
  cooldown?: number;
  mirrorable?: boolean;
  autoToggle?: boolean;
  lowerOnly?: boolean;
}

export const DEFS: Record<ComponentType, ComponentDef> = {
  ramp: {
    type: 'ramp',
    name: 'Wooden Ramp',
    blurb: `Angled walnut rail. Redirects marbles. ${SCORE.ramp} pts on firm contact.`,
    footprint: { w: 2.4, h: 0.32 },
    baseScore: SCORE.ramp,
  },
  peg: {
    type: 'peg',
    name: 'Brass Peg',
    blurb: `Small brass post. Lights up and scores ${SCORE.peg} pts per hit.`,
    footprint: { w: 0.44, h: 0.44 },
    baseScore: SCORE.peg,
  },
  bumper: {
    type: 'bumper',
    name: 'Rubber Bumper',
    blurb: `Kicks marbles outward. ${SCORE.bumper} pts per hit.`,
    footprint: { w: 1.0, h: 1.0 },
    baseScore: SCORE.bumper,
  },
  spring: {
    type: 'spring',
    name: 'Spring Launcher',
    blurb: `Fires marbles the way it faces. Limited charges. ${SCORE.spring} pts.`,
    footprint: { w: 0.8, h: 1.1 },
    baseScore: SCORE.spring,
    charges: 6,
    cooldown: 0.55,
  },
  pinwheel: {
    type: 'pinwheel',
    name: 'Pinwheel',
    blurb: `Spinning brass paddles fling marbles. ${SCORE.pinwheel} pts per strike.`,
    footprint: { w: 1.7, h: 1.7 },
    baseScore: SCORE.pinwheel,
    mirrorable: true,
  },
  bell: {
    type: 'bell',
    name: 'Golden Bell',
    blurb: `Rings when struck: ${SCORE.bell} pts and +0.5x multiplier for a while.`,
    footprint: { w: 1.0, h: 1.3 },
    baseScore: SCORE.bell,
    cooldown: 0.6,
  },
  splitter: {
    type: 'splitter',
    name: 'Splitter',
    blurb: `Marbles entering the top split in two. Limited charges.`,
    footprint: { w: 1.4, h: 1.3 },
    baseScore: SCORE.splitter,
    charges: 3,
    cooldown: 0.3,
  },
  lift: {
    type: 'lift',
    name: 'Steam Lift',
    blurb: `Catches marbles in its funnel and blasts them out the top.`,
    footprint: { w: 1.0, h: 4.2 },
    baseScore: SCORE.lift,
    charges: 4,
    cooldown: 0.4,
    mirrorable: true,
  },
  flipper: {
    type: 'flipper',
    name: 'Manual Flipper',
    blurb: `Lower section only. Tap the flip buttons to bat marbles back up.`,
    footprint: { w: 1.75, h: 1.6 },
    baseScore: 0,
    cooldown: 0.32,
    mirrorable: true,
    autoToggle: true,
    lowerOnly: true,
  },
};

// ---------------------------------------------------------------------------
// Geometry shared between physics and art.

export const RAMP = { halfLen: 1.18, halfThick: 0.1 };
export const PEG = { r: 0.15 };
export const BUMPER = { r: 0.42, kick: 7 };
export const SPRING = {
  housing: { cx: 0, cy: 0.38, hw: 0.36, hh: 0.17 },
  /** Trigger area just in front of the plunger plate. */
  sensor: { cx: 0, cy: -0.12, hw: 0.3, hh: 0.3 },
  plateY: 0.12,
  power: 14,
};
export const PINWHEEL = { hubR: 0.16, bladeLen: 0.8, bladeHalfThick: 0.07, blades: 3, spin: 2.6 };
/** Convex bell profile, local coordinates. */
export const BELL = {
  poly: [
    { x: -0.18, y: -0.32 },
    { x: 0.18, y: -0.32 },
    { x: 0.3, y: -0.05 },
    { x: 0.44, y: 0.42 },
    { x: -0.44, y: 0.42 },
    { x: -0.3, y: -0.05 },
  ],
  pivotY: -0.6,
};
export const SPLITTER = {
  /** Solid housing (convex), local coords. */
  housing: [
    { x: -0.3, y: -0.3 },
    { x: 0.3, y: -0.3 },
    { x: 0.42, y: 0.1 },
    { x: 0.22, y: 0.4 },
    { x: -0.22, y: 0.4 },
    { x: -0.42, y: 0.1 },
  ],
  inlet: { cx: 0, cy: -0.42, hw: 0.28, hh: 0.16 },
  outlets: [
    { x: -0.6, y: 0.5, dx: -0.55, dy: 0.84 },
    { x: 0.6, y: 0.5, dx: 0.55, dy: 0.84 },
  ],
  exitSpeed: 4.5,
};
export const LIFT = {
  pipe: { cx: 0.2, cy: -0.25, hw: 0.13, hh: 1.6 },
  funnel: { cx: -0.18, cy: 1.72, hw: 0.32, hh: 0.2 },
  outlet: { x: -0.32, y: -1.95, dx: -0.85, dy: -0.25 },
  exitSpeed: 6,
  travelTime: 1.05,
};
export const FLIPPER = {
  pivot: { x: -0.64, y: 0 },
  length: 1.4,
  rootR: 0.17,
  tipR: 0.08,
  restAngle: 28, // degrees, tip down
  upAngle: -30,
  speed: 26, // rad/s
  holdTime: 0.12,
  // Relative to the pivot, in the placement frame. Auto mode only reacts to
  // marbles over the outer part of the blade, swings softer and recovers slower
  // than a well-timed manual flip.
  autoSensor: { x0: 0.6, x1: 1.4, y0: -0.6, y1: 0.55 },
  autoSpeedFactor: 0.6,
  autoCooldown: 0.9,
};

/** Flipper blade outline in the blade frame (pivot at origin, pointing +x). */
export function flipperBladePoly(): { x: number; y: number }[] {
  const { length: L, rootR: r0, tipR: r1 } = FLIPPER;
  return [
    { x: -r0 * 0.8, y: 0 },
    { x: 0, y: -r0 },
    { x: L, y: -r1 },
    { x: L + r1, y: 0 },
    { x: L, y: r1 },
    { x: 0, y: r0 },
  ];
}
