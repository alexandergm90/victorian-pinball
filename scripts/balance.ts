// Headless balance probe: runs the real simulation without rendering.
// Usage: npx tsx scripts/balance.ts
import { Simulation } from '../src/game/Simulation';
import { validateLayout } from '../src/game/placement';
import { marblesForRound, startingLayout, targetForRound, defaultUpgrades } from '../src/game/progression';

const layout = startingLayout();
console.log('starting layout valid:', validateLayout(layout));

const scores: number[] = [];
for (let seed = 1; seed <= 20; seed++) {
  const sim = new Simulation({ placements: layout, upgrades: defaultUpgrades(), mode: 'round', marbles: marblesForRound(defaultUpgrades()), seed });
  let steps = 0;
  const counts: Record<string, number> = {};
  while (!sim.finished && steps < 120 * 200) {
    sim.step();
    // simulate an attentive player: flip whenever the auto flipper is not set (it is), so just step
    for (const e of sim.takeEvents()) counts[e.t] = (counts[e.t] ?? 0) + 1;
    steps++;
  }
  const st = sim.stats();
  scores.push(st.score);
  if (seed <= 5) console.log(`seed ${seed}: score ${st.score} combo ${st.bestCombo} dur ${st.duration.toFixed(1)}s life ${st.longestMarbleLife.toFixed(1)}s`, counts);
}
scores.sort((a, b) => a - b);
console.log('scores', scores.join(' '));
console.log('median', scores[10], 'target r1', targetForRound(1), 'r2', targetForRound(2), 'r5', targetForRound(5), 'r10', targetForRound(10));
