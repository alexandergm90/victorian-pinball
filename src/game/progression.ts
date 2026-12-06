import { DEFS } from './defs';
import { makeRng } from './geom';
import type { ComponentType, Inventory, Placement, Upgrades } from './types';
import { DEFAULT_UPGRADES } from './types';

export const STARTING_MARBLES = 5;

export function emptyInventory(): Inventory {
  return { ramp: 0, peg: 0, bumper: 0, spring: 0, pinwheel: 0, bell: 0, splitter: 0, lift: 0, flipper: 0 };
}

export function startingInventory(): Inventory {
  return { ...emptyInventory(), ramp: 2, bumper: 2, spring: 1, flipper: 1, peg: 2 };
}

let idCounter = 0;
export function newId(type: ComponentType): string {
  idCounter++;
  return `${type}-${Date.now().toString(36)}-${idCounter}`;
}

/** A partially assembled machine that already plays well. */
export function startingLayout(): Placement[] {
  return [
    { id: 'start-bumper-1', type: 'bumper', x: 5.0, y: 3.5, rot: 0 },
    { id: 'start-bumper-2', type: 'bumper', x: 2.75, y: 5.25, rot: 0 },
    { id: 'start-ramp-1', type: 'ramp', x: 2.25, y: 8.0, rot: 20 },
    { id: 'start-ramp-2', type: 'ramp', x: 6.75, y: 6.75, rot: -25 },
    { id: 'start-spring', type: 'spring', x: 7.5, y: 10.25, rot: -35 },
    { id: 'start-flipper', type: 'flipper', x: 3.34, y: 12.9, rot: 0, auto: true },
  ];
}

/** Score needed to clear a round. Gentle at first, then compounding. */
export function targetForRound(round: number): number {
  const base = 250;
  const t = base * Math.pow(1.45, round - 1) + 120 * (round - 1);
  return Math.round(t / 50) * 50;
}

export function marblesForRound(upgrades: Upgrades): number {
  return STARTING_MARBLES + upgrades.extraMarbles;
}

// ---------------------------------------------------------------------------
// Rewards

export type RewardId =
  | 'add-bumper'
  | 'add-spring'
  | 'add-splitter'
  | 'add-lift'
  | 'add-bell'
  | 'add-pinwheel'
  | 'add-pegs'
  | 'add-ramp'
  | 'add-flipper'
  | 'up-marble'
  | 'up-spring'
  | 'up-bumper'
  | 'up-pegs'
  | 'up-charges'
  | 'up-combo'
  | 'up-bell';

export interface RewardDef {
  id: RewardId;
  title: string;
  text: string;
  /** Component whose illustration is shown, if any. */
  icon: ComponentType | 'marble' | 'gauge';
  minRound: number;
  weight: number;
  /** Introduces a new mechanism type (prioritised in rounds 3-7). */
  novel?: boolean;
  maxTaken?: number;
}

export const REWARDS: Record<RewardId, RewardDef> = {
  'add-bumper': { id: 'add-bumper', title: 'Rubber Bumper', text: 'Add a kicking bumper to the drawer.', icon: 'bumper', minRound: 1, weight: 3 },
  'add-spring': { id: 'add-spring', title: 'Spring Launcher', text: 'Add a launcher with 6 charges.', icon: 'spring', minRound: 1, weight: 2.5 },
  'add-pegs': { id: 'add-pegs', title: 'Pair of Pegs', text: 'Add two brass scoring pegs.', icon: 'peg', minRound: 1, weight: 2.5 },
  'add-ramp': { id: 'add-ramp', title: 'Walnut Ramp', text: 'Add another angled ramp.', icon: 'ramp', minRound: 1, weight: 2 },
  'add-bell': { id: 'add-bell', title: 'Golden Bell', text: 'Rings for 75 pts and a +0.5x boost.', icon: 'bell', minRound: 2, weight: 2.5, novel: true },
  'add-pinwheel': { id: 'add-pinwheel', title: 'Pinwheel', text: 'Spinning paddles that fling marbles.', icon: 'pinwheel', minRound: 2, weight: 2.5, novel: true },
  'add-splitter': { id: 'add-splitter', title: 'Splitter', text: 'Turns one marble into two. 3 charges.', icon: 'splitter', minRound: 3, weight: 2.5, novel: true },
  'add-lift': { id: 'add-lift', title: 'Steam Lift', text: 'Carries marbles back to the top. 4 charges.', icon: 'lift', minRound: 3, weight: 2.2, novel: true },
  'add-flipper': { id: 'add-flipper', title: 'Second Flipper', text: 'Another flipper for the lower deck.', icon: 'flipper', minRound: 2, weight: 1.2, maxTaken: 2 },
  'up-marble': { id: 'up-marble', title: 'Extra Marble', text: '+1 marble every round.', icon: 'marble', minRound: 2, weight: 1.8, maxTaken: 6 },
  'up-spring': { id: 'up-spring', title: 'Stiffer Springs', text: 'Launchers fire 20% harder.', icon: 'spring', minRound: 2, weight: 1.2, maxTaken: 3 },
  'up-bumper': { id: 'up-bumper', title: 'Vulcanised Rubber', text: 'Bumpers score 50% more.', icon: 'bumper', minRound: 2, weight: 1.4, maxTaken: 4 },
  'up-pegs': { id: 'up-pegs', title: 'Polished Brass', text: 'Pegs and ramps score 50% more.', icon: 'peg', minRound: 2, weight: 1.4, maxTaken: 4 },
  'up-charges': { id: 'up-charges', title: 'Extra Charges', text: '+1 charge on springs, splitters and lifts.', icon: 'gauge', minRound: 3, weight: 1.4, maxTaken: 4 },
  'up-combo': { id: 'up-combo', title: 'Longer Combo', text: 'Combos last 0.75s longer.', icon: 'gauge', minRound: 2, weight: 1.2, maxTaken: 4 },
  'up-bell': { id: 'up-bell', title: 'Resonant Bells', text: 'Bell boosts last 3s longer.', icon: 'bell', minRound: 4, weight: 0.8, maxTaken: 3 },
};

/** Pick three distinct rewards for the round just completed. */
export function rollRewards(round: number, inventory: Inventory, taken: Partial<Record<RewardId, number>>, seed: number): RewardId[] {
  const rng = makeRng(seed);
  const pool = Object.values(REWARDS).filter((r) => {
    if (r.minRound > round) return false;
    if (r.maxTaken !== undefined && (taken[r.id] ?? 0) >= r.maxTaken) return false;
    if (r.id === 'up-bell' && inventory.bell === 0) return false;
    if (r.id === 'up-spring' && inventory.spring === 0) return false;
    return true;
  });
  const picks: RewardId[] = [];
  // From round 3 to 7, guarantee one mechanism the player does not own yet.
  if (round >= 2 && round <= 7) {
    const novel = pool.filter((r) => r.novel && inventory[r.icon as ComponentType] === 0);
    if (novel.length) picks.push(novel[Math.floor(rng() * novel.length)].id);
  }
  while (picks.length < 3) {
    const remaining = pool.filter((r) => !picks.includes(r.id));
    if (!remaining.length) break;
    const total = remaining.reduce((s, r) => s + r.weight, 0);
    let x = rng() * total;
    let chosen = remaining[remaining.length - 1];
    for (const r of remaining) {
      x -= r.weight;
      if (x <= 0) {
        chosen = r;
        break;
      }
    }
    picks.push(chosen.id);
  }
  return picks;
}

export function applyReward(id: RewardId, inventory: Inventory, upgrades: Upgrades): { inventory: Inventory; upgrades: Upgrades } {
  const inv = { ...inventory };
  const up = { ...upgrades };
  switch (id) {
    case 'add-bumper':
      inv.bumper++;
      break;
    case 'add-spring':
      inv.spring++;
      break;
    case 'add-splitter':
      inv.splitter++;
      break;
    case 'add-lift':
      inv.lift++;
      break;
    case 'add-bell':
      inv.bell++;
      break;
    case 'add-pinwheel':
      inv.pinwheel++;
      break;
    case 'add-pegs':
      inv.peg += 2;
      break;
    case 'add-ramp':
      inv.ramp++;
      break;
    case 'add-flipper':
      inv.flipper++;
      break;
    case 'up-marble':
      up.extraMarbles++;
      break;
    case 'up-spring':
      up.springPower = +(up.springPower + 0.2).toFixed(2);
      break;
    case 'up-bumper':
      up.bumperScore = +(up.bumperScore + 0.5).toFixed(2);
      break;
    case 'up-pegs':
      up.pegScore = +(up.pegScore + 0.5).toFixed(2);
      break;
    case 'up-charges':
      up.extraCharges++;
      break;
    case 'up-combo':
      up.comboWindow = +(up.comboWindow + 0.75).toFixed(2);
      break;
    case 'up-bell':
      up.bellDuration += 3;
      break;
  }
  return { inventory: inv, upgrades: up };
}

export function defaultUpgrades(): Upgrades {
  return { ...DEFAULT_UPGRADES };
}

export function describeComponent(type: ComponentType): string {
  return DEFS[type].blurb;
}
