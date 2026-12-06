/**
 * Leaderboard seam. The prototype keeps everything local; a Game Center
 * provider can implement this interface later without touching game code.
 */
export type LeaderboardId = 'highestRound' | 'bestRunScore' | 'bestRoundScore' | 'longestCombo';

export interface LeaderboardProvider {
  submit(board: LeaderboardId, value: number): void;
}

const localProvider: LeaderboardProvider = {
  submit() {
    // No-op: records are already persisted by the store.
  },
};

let provider: LeaderboardProvider = localProvider;

export function setLeaderboardProvider(p: LeaderboardProvider) {
  provider = p;
}

export function submitRunToLeaderboards(run: { round: number; runScore: number; bestRoundScore: number; longestCombo: number }) {
  provider.submit('highestRound', run.round);
  provider.submit('bestRunScore', run.runScore);
  provider.submit('bestRoundScore', run.bestRoundScore);
  provider.submit('longestCombo', run.longestCombo);
}
