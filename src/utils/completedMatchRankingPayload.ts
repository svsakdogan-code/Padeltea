import type { SportMode } from '../constants/sportMode';
import type { MatchType } from '../constants/matchConstants';
import type { MatchGameState } from './matchLogic';

/** Fields written to `completedMatches/{id}` for `calculateMatchRanking` (Phase 4 contract). */
export type CompletedMatchRankingFirestoreDoc = {
  matchId: string;
  winner: 'blue' | 'red';
  sportMode: SportMode;
  matchType: MatchType;
  blue1: string | null;
  blue2: string | null;
  red1: string | null;
  red2: string | null;
  leftSets: number;
  rightSets: number;
  leftGames: number;
  rightGames: number;
  startTime: number;
  endTime: number;
  timestamp: number;
  processed: boolean;
};

export function buildCompletedMatchRankingFirestoreDoc(
  state: MatchGameState,
  opts: { historyDocId: string; winner: 'blue' | 'red'; endTime: number },
): CompletedMatchRankingFirestoreDoc {
  const sportMode: SportMode = state.sportMode === 'tennis' ? 'tennis' : 'padel';
  const matchType: MatchType = state.matchType === 'singles' ? 'singles' : 'doubles';
  return {
    matchId: opts.historyDocId,
    winner: opts.winner,
    sportMode,
    matchType,
    blue1: state.players.blue1?.trim() || null,
    blue2: state.players.blue2?.trim() || null,
    red1: state.players.red1?.trim() || null,
    red2: state.players.red2?.trim() || null,
    leftSets: Number(state.leftSets) || 0,
    rightSets: Number(state.rightSets) || 0,
    leftGames: Number(state.leftGames) || 0,
    rightGames: Number(state.rightGames) || 0,
    startTime: Number(state.startTime) || 0,
    endTime: opts.endTime,
    timestamp: Date.now(),
    processed: false,
  };
}
