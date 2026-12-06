/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../Simulation';
import { checkPlacement, sealsDrain, validateLayout } from '../placement';
import {
  applyReward,
  defaultUpgrades,
  rollRewards,
  startingInventory,
  startingLayout,
  targetForRound,
} from '../progression';
import { DISPENSER, MAX_MARBLES } from '../constants';
import type { Placement } from '../types';

const up = defaultUpgrades();

function run(sim: Simulation, seconds: number) {
  const steps = Math.round(seconds * 120);
  for (let i = 0; i < steps && !sim.finished; i++) {
    sim.step();
    sim.takeEvents();
  }
}

test('starting layout is valid', () => {
  assert.deepEqual(validateLayout(startingLayout()), { ok: true });
});

test('placement rejects overlap, dispenser, out-of-bounds and high flippers', () => {
  const a: Placement = { id: 'a', type: 'bumper', x: 4.5, y: 6, rot: 0 };
  assert.equal(checkPlacement({ id: 'b', type: 'bumper', x: 4.8, y: 6, rot: 0 }, [a]).ok, false);
  assert.equal(checkPlacement({ id: 'b', type: 'bumper', x: 6.5, y: 6, rot: 0 }, [a]).ok, true);
  assert.equal(checkPlacement({ id: 'c', type: 'peg', x: DISPENSER.x, y: 1, rot: 0 }, []).ok, false);
  assert.equal(checkPlacement({ id: 'd', type: 'ramp', x: 0.5, y: 6, rot: 0 }, []).ok, false);
  assert.equal(checkPlacement({ id: 'e', type: 'flipper', x: 4.5, y: 5, rot: 0 }, []).ok, false);
});

test('drain cannot be sealed', () => {
  const left: Placement = { id: 'l', type: 'ramp', x: 3.9, y: 12.6, rot: 0 };
  const right: Placement = { id: 'r', type: 'ramp', x: 5.2, y: 12.6, rot: 0 };
  assert.equal(sealsDrain([left]), false);
  assert.equal(sealsDrain([left, right]), true);
});

test('simulation is deterministic for a seed and ends', () => {
  const mk = () => new Simulation({ placements: startingLayout(), upgrades: up, mode: 'round', marbles: 5, seed: 7 });
  const a = mk();
  const b = mk();
  run(a, 120);
  run(b, 120);
  assert.equal(a.finished, true);
  assert.equal(a.score, b.score);
  assert.ok(a.score > 0);
});

test('a marble resting in a valley stops scoring and is removed', () => {
  const valley: Placement[] = [
    { id: 'v1', type: 'ramp', x: 3.5, y: 6, rot: 25 },
    { id: 'v2', type: 'ramp', x: 5.5, y: 6, rot: -25 },
  ];
  const sim = new Simulation({ placements: valley, upgrades: up, mode: 'test', marbles: 1, seed: 3, timeLimit: 60 });
  run(sim, 4);
  const mid = sim.score;
  run(sim, 30);
  assert.equal(sim.finished, true, 'stuck marble should be cleared');
  assert.ok(sim.score - mid < 60, `score kept rising while resting: ${mid} -> ${sim.score}`);
});

test('round respects the time limit', () => {
  const sim = new Simulation({ placements: startingLayout(), upgrades: up, mode: 'round', marbles: 40, seed: 1, timeLimit: 5 });
  run(sim, 6);
  assert.equal(sim.finished, true);
  assert.ok(sim.time <= 5.01);
});

test('splitter duplicates marbles and consumes charges', () => {
  const layout: Placement[] = [{ id: 's', type: 'splitter', x: 4.5, y: 4, rot: 0 }];
  const sim = new Simulation({ placements: layout, upgrades: up, mode: 'test', marbles: 1, seed: 2 });
  let max = 0;
  for (let i = 0; i < 120 * 3; i++) {
    sim.step();
    sim.takeEvents();
    max = Math.max(max, sim.marbles.size);
  }
  assert.equal(max, 2);
  assert.equal(sim.comps[0].charges, sim.comps[0].maxCharges - 1);
});

test('steam lift carries a marble upward', () => {
  // Mirrored lift: funnel sits right of the pipe, under the marble's drift.
  const layout: Placement[] = [{ id: 'l', type: 'lift', x: 4.7, y: 8, rot: 0, mirror: true }];
  const sim = new Simulation({ placements: layout, upgrades: up, mode: 'test', marbles: 1, seed: 5 });
  let sawTransit = false;
  let minYAfter = Infinity;
  for (let i = 0; i < 120 * 5; i++) {
    sim.step();
    sim.takeEvents();
    for (const m of sim.marbles.values()) {
      if (m.transit) sawTransit = true;
      else if (sawTransit) minYAfter = Math.min(minYAfter, m.y);
    }
  }
  assert.ok(sawTransit, 'marble never entered the lift');
  assert.ok(minYAfter < 6.5, `marble was not lifted (min y ${minYAfter})`);
});

test('marble count never exceeds the cap', () => {
  const sim = new Simulation({ placements: startingLayout(), upgrades: up, mode: 'round', marbles: 30, seed: 9 });
  for (let i = 0; i < 120 * 40 && !sim.finished; i++) {
    sim.step();
    sim.takeEvents();
    assert.ok(sim.marbles.size <= MAX_MARBLES);
  }
});

test('targets increase and rewards are distinct and applicable', () => {
  for (let r = 1; r < 20; r++) assert.ok(targetForRound(r + 1) > targetForRound(r));
  const inv = startingInventory();
  for (let seed = 1; seed < 50; seed++) {
    const picks = rollRewards(1 + (seed % 10), inv, {}, seed);
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks).size, 3);
    for (const id of picks) applyReward(id, inv, up);
  }
  const res = applyReward('up-marble', inv, up);
  assert.equal(res.upgrades.extraMarbles, 1);
});

test('combo multiplier is capped', () => {
  const sim = new Simulation({ placements: [], upgrades: up, mode: 'test', marbles: 0 });
  sim.combo = 500;
  assert.equal(sim.multiplier, 4);
  sim.bellBoost = 1.5;
  assert.equal(sim.multiplier, 5.5);
});

test('auto flipper fires on its own and manual flipper does not', () => {
  const base: Placement = { id: 'f', type: 'flipper', x: 3.34, y: 12.9, rot: 0 };
  const count = (auto: boolean) => {
    const sim = new Simulation({ placements: [{ ...base, auto }], upgrades: up, mode: 'test', marbles: 0 });
    // Drop a marble onto the blade tip.
    sim.spawnTestMarble();
    const m = [...sim.marbles.values()][0];
    m.body!.setPosition({ x: 3.6, y: 12.0 } as never);
    let flips = 0;
    for (let i = 0; i < 240; i++) {
      sim.step();
      for (const e of sim.takeEvents()) if (e.t === 'sound' && e.id === 'flipper') flips++;
    }
    return flips;
  };
  assert.ok(count(true) >= 1);
  assert.equal(count(false), 0);
});
