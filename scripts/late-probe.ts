// Probe: an elaborate late-game machine, used to sanity-check later round targets.
import { Simulation } from '../src/game/Simulation';
import { validateLayout, checkPlacement } from '../src/game/placement';
import { startingLayout, targetForRound, defaultUpgrades } from '../src/game/progression';
import type { Placement } from '../src/game/types';

export const advanced: Placement[] = [
  ...startingLayout(),
  { id: 'pw', type: 'pinwheel', x: 5.5, y: 9.25, rot: 0 },
  { id: 'bell', type: 'bell', x: 7.25, y: 4.0, rot: 0 },
  { id: 'split', type: 'splitter', x: 2.75, y: 3.75, rot: 0 },
  { id: 'lift', type: 'lift', x: 0.75, y: 4.75, rot: 0, mirror: true },
  { id: 'b3', type: 'bumper', x: 4.0, y: 6.0, rot: 0 },
  { id: 'peg1', type: 'peg', x: 3.25, y: 10.0, rot: 0 },
  { id: 'flip2', type: 'flipper', x: 5.66, y: 12.9, rot: 0, mirror: true, auto: true },
];
for (const p of advanced) {
  const r = checkPlacement(p, advanced.filter((o) => o !== p));
  if (!r.ok) console.log('INVALID', p.id, r.reason);
}
console.log('valid:', validateLayout(advanced));
if (process.argv.includes('--json')) console.log(JSON.stringify(advanced));
const up = { ...defaultUpgrades(), extraMarbles: 3, bumperScore: 1.5, pegScore: 1.5, extraCharges: 1 };
const scores: number[] = [];
for (let seed = 1; seed <= 12; seed++) {
  const sim = new Simulation({ placements: advanced, upgrades: up, mode: 'round', marbles: 8, seed });
  while (!sim.finished) { sim.step(); sim.takeEvents(); }
  scores.push(sim.stats().score);
}
scores.sort((a, b) => a - b);
console.log('scores', scores.join(' '), '| targets r6', targetForRound(6), 'r8', targetForRound(8), 'r10', targetForRound(10));
