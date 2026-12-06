import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { RoundStats } from '../game/Simulation';
import {
  applyReward,
  defaultUpgrades,
  rollRewards,
  startingInventory,
  startingLayout,
  targetForRound,
  type RewardId,
} from '../game/progression';
import { COMPONENT_TYPES, type ComponentType, type Inventory, type Placement, type Upgrades } from '../game/types';
import { submitRunToLeaderboards } from '../game/leaderboard';

export type Phase = 'build' | 'running' | 'roundOver' | 'reward' | 'gameOver';

export interface RunState {
  round: number;
  runScore: number;
  inventory: Inventory;
  placements: Placement[];
  upgrades: Upgrades;
  taken: Partial<Record<RewardId, number>>;
  pendingRewards: RewardId[];
  seed: number;
  bestComboThisRun: number;
}

export interface Records {
  highestRound: number;
  bestRunScore: number;
  bestRoundScore: number;
  longestCombo: number;
  longestMarbleLife: number;
  totalMarbles: number;
  runsPlayed: number;
  discovered: ComponentType[];
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  speed: 1 | 2;
  showColliders: boolean;
}

export interface LastRound {
  round: number;
  score: number;
  target: number;
  success: boolean;
  stats: RoundStats;
  newRecords: string[];
}

interface GameState {
  phase: Phase;
  paused: boolean;
  showRecords: boolean;
  run: RunState;
  records: Records;
  settings: Settings;
  lastRound: LastRound | null;

  setPlacements(p: Placement[]): void;
  startRound(): void;
  finishRound(stats: RoundStats): void;
  continueAfterRound(): void;
  chooseReward(id: RewardId): void;
  newRun(): void;
  setPaused(p: boolean): void;
  setShowRecords(v: boolean): void;
  toggleSetting(k: 'sound' | 'haptics' | 'showColliders'): void;
  setSpeed(s: 1 | 2): void;
  grantAll(): void;
  resetBoard(): void;
}

function freshRun(): RunState {
  return {
    round: 1,
    runScore: 0,
    inventory: startingInventory(),
    placements: startingLayout(),
    upgrades: defaultUpgrades(),
    taken: {},
    pendingRewards: [],
    seed: Math.floor(Math.random() * 1e9),
    bestComboThisRun: 0,
  };
}

const defaultRecords: Records = {
  highestRound: 0,
  bestRunScore: 0,
  bestRoundScore: 0,
  longestCombo: 0,
  longestMarbleLife: 0,
  totalMarbles: 0,
  runsPlayed: 0,
  discovered: ['ramp', 'peg', 'bumper', 'spring', 'flipper'],
};

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      phase: 'build',
      paused: false,
      showRecords: false,
      run: freshRun(),
      records: defaultRecords,
      settings: { sound: true, haptics: true, speed: 1, showColliders: false },
      lastRound: null,

      setPlacements(placements) {
        set((s) => ({ run: { ...s.run, placements } }));
      },

      startRound() {
        set({ phase: 'running', paused: false });
      },

      finishRound(stats) {
        const s = get();
        const { run, records } = s;
        const target = targetForRound(run.round);
        const success = stats.score >= target;
        const runScore = run.runScore + stats.score;
        const newRecords: string[] = [];
        const r = { ...records };
        r.totalMarbles += stats.marblesReleased;
        if (stats.score > r.bestRoundScore) {
          r.bestRoundScore = stats.score;
          newRecords.push('Best round score');
        }
        if (stats.bestCombo > r.longestCombo) {
          r.longestCombo = stats.bestCombo;
          newRecords.push('Longest combo');
        }
        if (stats.longestMarbleLife > r.longestMarbleLife) {
          r.longestMarbleLife = +stats.longestMarbleLife.toFixed(1);
          newRecords.push('Longest marble life');
        }
        const reached = success ? run.round : run.round - 1;
        if (reached > r.highestRound) {
          r.highestRound = reached;
          newRecords.push('Highest round');
        }
        if (runScore > r.bestRunScore) {
          r.bestRunScore = runScore;
          if (!success) newRecords.push('Best run score');
        }
        if (!success) {
          r.runsPlayed += 1;
          submitRunToLeaderboards({ round: reached, runScore, bestRoundScore: r.bestRoundScore, longestCombo: r.longestCombo });
        }
        const pendingRewards = success ? rollRewards(run.round, run.inventory, run.taken, run.seed + run.round * 7919) : [];
        set({
          phase: success ? 'roundOver' : 'gameOver',
          records: r,
          run: {
            ...run,
            runScore,
            pendingRewards,
            bestComboThisRun: Math.max(run.bestComboThisRun, stats.bestCombo),
          },
          lastRound: { round: run.round, score: stats.score, target, success, stats, newRecords },
        });
      },

      continueAfterRound() {
        set({ phase: 'reward' });
      },

      chooseReward(id) {
        const { run, records } = get();
        const { inventory, upgrades } = applyReward(id, run.inventory, run.upgrades);
        const discovered = [...records.discovered];
        for (const t of COMPONENT_TYPES) if (inventory[t] > 0 && !discovered.includes(t)) discovered.push(t);
        set({
          phase: 'build',
          records: { ...records, discovered },
          run: {
            ...run,
            round: run.round + 1,
            inventory,
            upgrades,
            taken: { ...run.taken, [id]: (run.taken[id] ?? 0) + 1 },
            pendingRewards: [],
          },
        });
      },

      newRun() {
        set({ phase: 'build', paused: false, run: freshRun(), lastRound: null });
      },

      setPaused(paused) {
        set({ paused });
      },

      setShowRecords(showRecords) {
        set({ showRecords });
      },

      toggleSetting(k) {
        set((s) => ({ settings: { ...s.settings, [k]: !s.settings[k] } }));
      },

      setSpeed(speed) {
        set((s) => ({ settings: { ...s.settings, speed } }));
      },

      grantAll() {
        set((s) => {
          const inv = { ...s.run.inventory };
          for (const t of COMPONENT_TYPES) inv[t] += 1;
          return { run: { ...s.run, inventory: inv }, records: { ...s.records, discovered: [...COMPONENT_TYPES] } };
        });
      },

      resetBoard() {
        set((s) => ({ run: { ...s.run, placements: s.run.round === 1 ? startingLayout() : [] } }));
      },
    }),
    {
      name: 'bellworks-save-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ phase: s.phase, run: s.run, records: s.records, settings: s.settings, lastRound: s.lastRound }),
      // A round interrupted by closing the app restarts from construction:
      // gameplay never advances while the app is closed.
      merge: (persisted, current) => {
        const p = persisted as Partial<GameState> | undefined;
        if (!p) return current;
        const phase: Phase = p.phase === 'running' || !p.phase ? 'build' : p.phase;
        return {
          ...current,
          ...p,
          phase,
          paused: false,
          records: { ...defaultRecords, ...(p.records ?? {}) },
          settings: { ...current.settings, ...(p.settings ?? {}), showColliders: false },
          run: p.run ? { ...freshRun(), ...p.run, upgrades: { ...defaultUpgrades(), ...p.run.upgrades } } : current.run,
        };
      },
    },
  ),
);

/** Number of each component type not yet installed on the board. */
export function availableCounts(run: RunState): Inventory {
  const avail = { ...run.inventory };
  for (const p of run.placements) avail[p.type] = Math.max(0, avail[p.type] - 1);
  return avail;
}
