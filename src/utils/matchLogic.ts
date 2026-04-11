import {
  DEFAULT_GAMES_TO_WIN_SET,
  DEFAULT_SWAP_SIDE_GAMES,
  type MatchType,
} from '../constants/matchConstants';
import type { SportMode } from '../constants/sportMode';

/** Serializable slice stored in undo history */
export interface MatchSnapshot {
  leftPointsIndex: number;
  rightPointsIndex: number;
  leftGames: number;
  rightGames: number;
  leftSets: number;
  rightSets: number;
  isTieBreak: boolean;
  deuceCount: number;
  servingTeam: 'blue' | 'red';
  serveCourtPosition: string;
  isCourtSwapped: boolean;
  totalGamesPlayed: number;
}

export interface MatchGameState extends MatchSnapshot {
  scoreMode: string;
  matchWinner: 'blue' | 'red' | null;
  endTime?: number;
  /** Doubles = four filled names; singles = only `blue1` / `red1` (others may be empty). */
  matchType?: MatchType;
  /** Sport used for stats / ranking routing when the match is saved. */
  sportMode?: SportMode;
  players: { blue1: string; blue2: string; red1: string; red2: string };
  startingServingTeam: 'blue' | 'red';
  matchSetupComplete: boolean;
  isMatchActive: boolean;
  history: MatchSnapshot[];
  startTime: number;
  setStartTimes: number[];
  pointLog: Array<MatchSnapshot & { timestamp?: number; side?: 'blue' | 'red' }>;
  swapSideGames: number[];
  gamesToWinSet: number;
  isMiniGameActive: boolean;
  miniGameCount: number;
  miniGamePointsToWin: number;
  lastAnnouncement: unknown;
  participantUids: string[];
  matchId: string;
  lastUpdatedAt: number;
  status: string;
}

export function deriveMatchStatus(s: MatchGameState | null | undefined): string {
  if (!s) return 'standby';
  if (s.matchWinner) return 'completed';
  if (s.isMatchActive) return 'active';
  return 'standby';
}

export function generateNewMatchId(): string {
  return Date.now().toString() + Math.random().toString(36).substring(7);
}

export function isSameStoredMatch(m: { matchId?: string; startTime?: number }, ref: { matchId?: string; startTime?: number }): boolean {
  if (ref.matchId && m.matchId) return m.matchId === ref.matchId;
  return m.startTime === ref.startTime;
}

export function getMatchFirestoreDocId(s: { matchId?: string | null; startTime?: number } | null | undefined): string {
  if (s && s.matchId != null && String(s.matchId).trim() !== '') return String(s.matchId).trim();
  return String(s?.startTime ?? '');
}

export type PointStatusType = 'match' | 'set' | 'game' | null;
export type PointStatusTeam = 'blue' | 'red' | null;

export function getPointStatus(state: MatchGameState): { type: PointStatusType; team: PointStatusTeam } {
  if (state.matchWinner) return { type: null, team: null };

  if (state.isMiniGameActive) {
    const pointsToWin = state.miniGamePointsToWin ?? 7;
    const gamesToWin = state.miniGameCount ?? 2;
    const l = state.leftPointsIndex;
    const r = state.rightPointsIndex;
    const blueGamePoint = l >= pointsToWin - 1 && l - r >= 1;
    const redGamePoint = r >= pointsToWin - 1 && r - l >= 1;
    const blueMatchPoint = state.leftGames === gamesToWin - 1 && blueGamePoint;
    const redMatchPoint = state.rightGames === gamesToWin - 1 && redGamePoint;
    if (blueMatchPoint) return { type: 'match', team: 'blue' };
    if (redMatchPoint) return { type: 'match', team: 'red' };
    if (blueGamePoint) return { type: 'game', team: 'blue' };
    if (redGamePoint) return { type: 'game', team: 'red' };
    return { type: null, team: null };
  }

  const gamesToWinSet = state.gamesToWinSet ?? DEFAULT_GAMES_TO_WIN_SET;

  let blue1Away = false;
  let red1Away = false;
  const l = state.leftPointsIndex;
  const r = state.rightPointsIndex;

  if (state.isTieBreak) {
    if (l >= 6 && l > r) blue1Away = true;
    if (r >= 6 && r > l) red1Away = true;
  } else {
    if (l === r) return { type: null, team: null };
    if (l === 3 && r < 3) blue1Away = true;
    if (l === 4) blue1Away = true;
    if (r === 3 && l < 3) red1Away = true;
    if (r === 4) red1Away = true;
  }

  if (!blue1Away && !red1Away) return { type: null, team: null };

  const team = blue1Away ? 'blue' : 'red';
  const testGamesL = state.leftGames + (blue1Away ? 1 : 0);
  const testGamesR = state.rightGames + (red1Away ? 1 : 0);

  let winsSet = false;
  if (testGamesL >= gamesToWinSet && testGamesL - testGamesR >= 2) winsSet = true;
  if (testGamesR >= gamesToWinSet && testGamesR - testGamesL >= 2) winsSet = true;
  if (
    state.isTieBreak &&
    state.leftGames === gamesToWinSet &&
    state.rightGames === gamesToWinSet &&
    (blue1Away || red1Away)
  ) {
    winsSet = true;
  }

  if (winsSet) {
    const testSetsL = state.leftSets + (blue1Away ? 1 : 0);
    const testSetsR = state.rightSets + (red1Away ? 1 : 0);
    if (testSetsL >= 2 || testSetsR >= 2) return { type: 'match', team };
    return { type: 'set', team };
  }
  return { type: 'game', team };
}

export function createSnapshot(state: MatchGameState): MatchSnapshot {
  return {
    leftPointsIndex: state.leftPointsIndex,
    rightPointsIndex: state.rightPointsIndex,
    leftGames: state.leftGames,
    rightGames: state.rightGames,
    leftSets: state.leftSets,
    rightSets: state.rightSets,
    isTieBreak: state.isTieBreak,
    deuceCount: state.deuceCount,
    servingTeam: state.servingTeam,
    serveCourtPosition: state.serveCourtPosition,
    isCourtSwapped: state.isCourtSwapped,
    totalGamesPlayed: state.totalGamesPlayed || 0,
  };
}

export function getInitialState(): MatchGameState {
  const now = Date.now();
  return {
    scoreMode: 'classic',
    leftPointsIndex: 0,
    rightPointsIndex: 0,
    leftGames: 0,
    rightGames: 0,
    leftSets: 0,
    rightSets: 0,
    totalGamesPlayed: 0,
    isTieBreak: false,
    deuceCount: 0,
    matchWinner: null,
    matchType: 'doubles',
    sportMode: 'padel',
    players: { blue1: 'Blue P1', blue2: 'Blue P2', red1: 'Red P1', red2: 'Red P2' },
    servingTeam: 'blue',
    startingServingTeam: 'blue',
    serveCourtPosition: 'right',
    isCourtSwapped: false,
    matchSetupComplete: true,
    isMatchActive: false,
    history: [],
    startTime: now,
    setStartTimes: [now],
    pointLog: [],
    swapSideGames: [...DEFAULT_SWAP_SIDE_GAMES],
    gamesToWinSet: DEFAULT_GAMES_TO_WIN_SET,
    isMiniGameActive: false,
    miniGameCount: 2,
    miniGamePointsToWin: 7,
    lastAnnouncement: null,
    participantUids: [],
    matchId: '',
    lastUpdatedAt: now,
    status: 'standby',
  };
}

/** Announcement payload from scoring engine (optional fields depend on eventType). */
export type ScoreAnnouncement = {
  eventType: string;
  teamName: string;
  swap?: boolean;
  leftGames?: number;
  rightGames?: number;
  isTieBreak?: boolean;
  leftSets?: number;
  rightSets?: number;
};

export type HandleScoreResult = { state: MatchGameState; announcement: ScoreAnnouncement | null };

export function isMatchStatePristineForUserDefaults(s: MatchGameState | null | undefined): boolean {
  if (!s) return false;
  if (s.matchWinner) return false;
  if (s.pointLog && s.pointLog.length > 0) return false;
  if (s.leftGames > 0 || s.rightGames > 0 || s.leftSets > 0 || s.rightSets > 0) return false;
  return true;
}

export function handleScore(state: MatchGameState, side: 'blue' | 'red'): HandleScoreResult {
  if (state.matchWinner) return { state, announcement: null };

  const isBlue = side === 'blue';
  const now = Date.now();
  const snapshot = createSnapshot(state);

  let nextServingTeam = state.servingTeam;
  let nextServePos = state.serveCourtPosition === 'right' ? 'left' : 'right';
  let nextIsSwapped = state.isCourtSwapped;
  let swapAnnouncement: boolean | null = null;

  const newStateFunc = (overrides: Partial<MatchGameState>): MatchGameState => {
    const base: MatchGameState = {
      ...state,
      history: [...state.history, snapshot],
      pointLog: [...state.pointLog, { ...snapshot, timestamp: now, side }],
      servingTeam: nextServingTeam,
      serveCourtPosition: nextServePos,
      isCourtSwapped: nextIsSwapped,
      ...overrides,
    };
    return {
      ...base,
      lastUpdatedAt: Date.now(),
      status: deriveMatchStatus(base),
    };
  };

  if (state.isMiniGameActive) {
    const pointsToWin = state.miniGamePointsToWin ?? 7;
    const gamesToWin = state.miniGameCount ?? 2;
    const newLeft = isBlue ? state.leftPointsIndex + 1 : state.leftPointsIndex;
    const newRight = !isBlue ? state.rightPointsIndex + 1 : state.rightPointsIndex;
    const leftWinsGame = newLeft >= pointsToWin && newLeft - newRight >= 2;
    const rightWinsGame = newRight >= pointsToWin && newRight - newLeft >= 2;
    if (leftWinsGame) {
      const nextLeftGames = state.leftGames + 1;
      const nextRightGames = state.rightGames;
      const totalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
      nextServingTeam =
        state.startingServingTeam === 'red'
          ? totalGamesPlayed % 2 === 0
            ? 'red'
            : 'blue'
          : totalGamesPlayed % 2 === 0
            ? 'blue'
            : 'red';
      if (nextLeftGames >= gamesToWin) {
        return {
          state: newStateFunc({
            leftPointsIndex: 0,
            rightPointsIndex: 0,
            leftGames: nextLeftGames,
            rightGames: nextRightGames,
            leftSets: 0,
            rightSets: 0,
            totalGamesPlayed,
            servingTeam: nextServingTeam,
            serveCourtPosition: 'right',
            matchWinner: 'blue',
            isTieBreak: false,
            deuceCount: 0,
          }),
          announcement: { eventType: 'match', teamName: 'Blue' },
        };
      }
      return {
        state: newStateFunc({
          leftPointsIndex: 0,
          rightPointsIndex: 0,
          leftGames: nextLeftGames,
          rightGames: nextRightGames,
          totalGamesPlayed,
          servingTeam: nextServingTeam,
          serveCourtPosition: 'right',
          deuceCount: 0,
        }),
        announcement: { eventType: 'game', teamName: 'Blue', leftGames: nextLeftGames, rightGames: nextRightGames },
      };
    }
    if (rightWinsGame) {
      const nextLeftGames = state.leftGames;
      const nextRightGames = state.rightGames + 1;
      const totalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
      nextServingTeam =
        state.startingServingTeam === 'red'
          ? totalGamesPlayed % 2 === 0
            ? 'red'
            : 'blue'
          : totalGamesPlayed % 2 === 0
            ? 'blue'
            : 'red';
      if (nextRightGames >= gamesToWin) {
        return {
          state: newStateFunc({
            leftPointsIndex: 0,
            rightPointsIndex: 0,
            leftGames: nextLeftGames,
            rightGames: nextRightGames,
            leftSets: 0,
            rightSets: 0,
            totalGamesPlayed,
            servingTeam: nextServingTeam,
            serveCourtPosition: 'right',
            matchWinner: 'red',
            isTieBreak: false,
            deuceCount: 0,
          }),
          announcement: { eventType: 'match', teamName: 'Red' },
        };
      }
      return {
        state: newStateFunc({
          leftPointsIndex: 0,
          rightPointsIndex: 0,
          leftGames: nextLeftGames,
          rightGames: nextRightGames,
          totalGamesPlayed,
          servingTeam: nextServingTeam,
          serveCourtPosition: 'right',
          deuceCount: 0,
        }),
        announcement: { eventType: 'game', teamName: 'Red', leftGames: nextLeftGames, rightGames: nextRightGames },
      };
    }
    return {
      state: newStateFunc({ leftPointsIndex: newLeft, rightPointsIndex: newRight }),
      announcement: { eventType: 'point', teamName: isBlue ? 'Blue' : 'Red' },
    };
  }

  if (state.isTieBreak) {
    const newLeftPoints = isBlue ? state.leftPointsIndex + 1 : state.leftPointsIndex;
    const newRightPoints = !isBlue ? state.rightPointsIndex + 1 : state.rightPointsIndex;
    const totalPoints = newLeftPoints + newRightPoints;

    if (totalPoints % 2 === 1) nextServingTeam = state.servingTeam === 'blue' ? 'red' : 'blue';
    if (totalPoints % 6 === 0) {
      nextIsSwapped = !state.isCourtSwapped;
      swapAnnouncement = true;
    }

    const diff = Math.abs(newLeftPoints - newRightPoints);
    if ((newLeftPoints >= 7 || newRightPoints >= 7) && diff >= 2) {
      const nextTotalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
      const nextServingTeamSet =
        state.startingServingTeam === 'red'
          ? nextTotalGamesPlayed % 2 === 0
            ? 'red'
            : 'blue'
          : nextTotalGamesPlayed % 2 === 0
            ? 'blue'
            : 'red';

      const newStateFuncOverride = (overrides: Partial<MatchGameState>): MatchGameState =>
        newStateFunc({
          ...overrides,
          totalGamesPlayed: nextTotalGamesPlayed,
          servingTeam: nextServingTeamSet,
          serveCourtPosition: 'right',
          isCourtSwapped: !state.isCourtSwapped,
        });
      return handleSetWin(state, side, true, newStateFuncOverride);
    }

    return {
      state: newStateFunc({ leftPointsIndex: newLeftPoints, rightPointsIndex: newRightPoints }),
      announcement: { eventType: 'point', teamName: isBlue ? 'Blue' : 'Red', swap: swapAnnouncement || undefined },
    };
  }

  let nextLeft = state.leftPointsIndex;
  let nextRight = state.rightPointsIndex;
  const nextDeuceCount = state.deuceCount;

  const wasDeuce =
    (state.leftPointsIndex === 3 && state.rightPointsIndex === 3) ||
    (state.leftPointsIndex === 5 && state.rightPointsIndex === 5);

  if (state.scoreMode === 'golden' && wasDeuce) return handleGameWin(state, side, newStateFunc);
  if (state.scoreMode === 'star' && wasDeuce && state.deuceCount >= 2) return handleGameWin(state, side, newStateFunc);

  if (isBlue) {
    if (state.leftPointsIndex === 3 && state.rightPointsIndex < 3) return handleGameWin(state, side, newStateFunc);
    if (state.leftPointsIndex === 4) return handleGameWin(state, side, newStateFunc);

    if (state.rightPointsIndex === 4) {
      return {
        state: newStateFunc({
          leftPointsIndex: 5,
          rightPointsIndex: 5,
          deuceCount: state.scoreMode === 'star' ? nextDeuceCount + 1 : nextDeuceCount,
        }),
        announcement: { eventType: 'point', teamName: 'Blue' },
      };
    }
    if (state.leftPointsIndex === 3 && state.rightPointsIndex === 3) {
      return {
        state: newStateFunc({ leftPointsIndex: 4, rightPointsIndex: 3 }),
        announcement: { eventType: 'point', teamName: 'Blue' },
      };
    }
    if (state.leftPointsIndex === 5 && state.rightPointsIndex === 5) {
      return {
        state: newStateFunc({ leftPointsIndex: 4, rightPointsIndex: 5 }),
        announcement: { eventType: 'point', teamName: 'Blue' },
      };
    }
    nextLeft++;
  } else {
    if (state.rightPointsIndex === 3 && state.leftPointsIndex < 3) return handleGameWin(state, side, newStateFunc);
    if (state.rightPointsIndex === 4) return handleGameWin(state, side, newStateFunc);

    if (state.leftPointsIndex === 4) {
      return {
        state: newStateFunc({
          leftPointsIndex: 5,
          rightPointsIndex: 5,
          deuceCount: state.scoreMode === 'star' ? nextDeuceCount + 1 : nextDeuceCount,
        }),
        announcement: { eventType: 'point', teamName: 'Red' },
      };
    }
    if (state.leftPointsIndex === 3 && state.rightPointsIndex === 3) {
      return {
        state: newStateFunc({ leftPointsIndex: 3, rightPointsIndex: 4 }),
        announcement: { eventType: 'point', teamName: 'Red' },
      };
    }
    if (state.leftPointsIndex === 5 && state.rightPointsIndex === 5) {
      return {
        state: newStateFunc({ leftPointsIndex: 5, rightPointsIndex: 4 }),
        announcement: { eventType: 'point', teamName: 'Red' },
      };
    }
    nextRight++;
  }

  return {
    state: newStateFunc({ leftPointsIndex: nextLeft, rightPointsIndex: nextRight }),
    announcement: { eventType: 'point', teamName: isBlue ? 'Blue' : 'Red' },
  };
}

function handleGameWin(
  state: MatchGameState,
  side: 'blue' | 'red',
  newStateFunc: (overrides: Partial<MatchGameState>) => MatchGameState
): HandleScoreResult {
  const isBlue = side === 'blue';
  const nextLeftGames = isBlue ? state.leftGames + 1 : state.leftGames;
  const nextRightGames = !isBlue ? state.rightGames + 1 : state.rightGames;
  const gamesToWinSet = state.gamesToWinSet ?? DEFAULT_GAMES_TO_WIN_SET;
  const swapSideGames = state.swapSideGames ?? DEFAULT_SWAP_SIDE_GAMES;

  const nextTotalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
  const nextServingTeam =
    state.startingServingTeam === 'red'
      ? nextTotalGamesPlayed % 2 === 0
        ? 'red'
        : 'blue'
      : nextTotalGamesPlayed % 2 === 0
        ? 'blue'
        : 'red';
  const nextServePos = 'right';

  const totalGamesCurrentSet = nextLeftGames + nextRightGames;

  let setWon = false;
  let triggerTieBreak = false;
  const diff = Math.abs(nextLeftGames - nextRightGames);
  if (nextLeftGames >= gamesToWinSet && nextLeftGames - nextRightGames >= 2) setWon = true;
  if (nextRightGames >= gamesToWinSet && nextRightGames - nextLeftGames >= 2) setWon = true;
  if (nextLeftGames === gamesToWinSet && nextRightGames === gamesToWinSet) triggerTieBreak = true;

  let nextIsSwapped = state.isCourtSwapped;
  let swapAnnouncement = false;

  if (setWon) {
    if (totalGamesCurrentSet % 2 !== 0) {
      nextIsSwapped = !state.isCourtSwapped;
      swapAnnouncement = true;
    }
  } else {
    if (swapSideGames.includes(totalGamesCurrentSet)) {
      nextIsSwapped = !state.isCourtSwapped;
      swapAnnouncement = true;
    }
  }

  const newState = (overrides: Partial<MatchGameState>): MatchGameState =>
    newStateFunc({
      servingTeam: nextServingTeam,
      serveCourtPosition: nextServePos,
      isCourtSwapped: nextIsSwapped,
      totalGamesPlayed: nextTotalGamesPlayed,
      ...overrides,
    });

  if (setWon) return handleSetWin(state, side, false, newState);

  if (triggerTieBreak) {
    return {
      state: newState({
        leftPointsIndex: 0,
        rightPointsIndex: 0,
        leftGames: nextLeftGames,
        rightGames: nextRightGames,
        isTieBreak: true,
        deuceCount: 0,
      }),
      announcement: {
        eventType: 'game',
        teamName: isBlue ? 'Blue' : 'Red',
        leftGames: nextLeftGames,
        rightGames: nextRightGames,
        isTieBreak: true,
        swap: swapAnnouncement,
      },
    };
  }

  return {
    state: newState({
      leftPointsIndex: 0,
      rightPointsIndex: 0,
      leftGames: nextLeftGames,
      rightGames: nextRightGames,
      deuceCount: 0,
    }),
    announcement: {
      eventType: 'game',
      teamName: isBlue ? 'Blue' : 'Red',
      leftGames: nextLeftGames,
      rightGames: nextRightGames,
      swap: swapAnnouncement,
    },
  };
}

function handleSetWin(
  state: MatchGameState,
  side: 'blue' | 'red',
  fromTieBreak: boolean,
  newState: (overrides: Partial<MatchGameState>) => MatchGameState
): HandleScoreResult {
  const isBlue = side === 'blue';
  const nextLeftSets = isBlue ? state.leftSets + 1 : state.leftSets;
  const nextRightSets = !isBlue ? state.rightSets + 1 : state.rightSets;
  const gamesToWinSet = state.gamesToWinSet ?? DEFAULT_GAMES_TO_WIN_SET;

  let finalLeftGames = state.leftGames;
  let finalRightGames = state.rightGames;

  if (fromTieBreak) {
    finalLeftGames = isBlue ? gamesToWinSet + 1 : gamesToWinSet;
    finalRightGames = !isBlue ? gamesToWinSet + 1 : gamesToWinSet;
  } else {
    finalLeftGames = isBlue ? state.leftGames + 1 : state.leftGames;
    finalRightGames = !isBlue ? state.rightGames + 1 : state.rightGames;
  }

  const matchWon = nextLeftSets >= 2 || nextRightSets >= 2;

  if (matchWon) {
    return {
      state: newState({
        leftPointsIndex: 0,
        rightPointsIndex: 0,
        leftGames: finalLeftGames,
        rightGames: finalRightGames,
        leftSets: nextLeftSets,
        rightSets: nextRightSets,
        matchWinner: isBlue ? 'blue' : 'red',
        isTieBreak: false,
        deuceCount: 0,
      }),
      announcement: { eventType: 'match', teamName: isBlue ? 'Blue' : 'Red' },
    };
  }

  return {
    state: newState({
      leftPointsIndex: 0,
      rightPointsIndex: 0,
      leftGames: 0,
      rightGames: 0,
      leftSets: nextLeftSets,
      rightSets: nextRightSets,
      setStartTimes: [...state.setStartTimes, Date.now()],
      isTieBreak: false,
      deuceCount: 0,
    }),
    announcement: {
      eventType: 'set',
      teamName: isBlue ? 'Blue' : 'Red',
      leftSets: nextLeftSets,
      rightSets: nextRightSets,
    },
  };
}

export function undo(state: MatchGameState): MatchGameState {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  const newPointLog = state.pointLog.slice(0, -1);

  const undoingSet = state.leftSets !== prev.leftSets || state.rightSets !== prev.rightSets;
  const newSetStartTimes = undoingSet ? state.setStartTimes.slice(0, -1) : state.setStartTimes;

  const next: MatchGameState = {
    ...state,
    ...prev,
    matchWinner: null,
    history: state.history.slice(0, -1),
    pointLog: newPointLog,
    setStartTimes: newSetStartTimes,
    isTieBreak: prev.isTieBreak || false,
    deuceCount: prev.deuceCount || 0,
    servingTeam: (prev.servingTeam as 'blue' | 'red') || 'blue',
    serveCourtPosition: prev.serveCourtPosition || 'right',
    isCourtSwapped: prev.isCourtSwapped || false,
    totalGamesPlayed: prev.totalGamesPlayed || 0,
  };
  return {
    ...next,
    lastUpdatedAt: Date.now(),
    status: deriveMatchStatus(next),
  };
}

export type GroupedMatchSet = {
  games: unknown[];
  leftGames: number;
  rightGames: number;
  isOngoing?: boolean;
  currentPoints?: unknown[];
};

export function groupMatchLog(
  pointLog: Array<MatchSnapshot & { timestamp?: number; side?: 'blue' | 'red' }>,
  finalState: MatchGameState
): GroupedMatchSet[] {
  const sets: GroupedMatchSet[] = [];
  let currentSetGames: unknown[] = [];
  let currentGamePoints: unknown[] = [];
  let lastMarkerTime = finalState.startTime;

  const getPointStr = (idx: number, isTie: boolean): string => {
    if (isTie) return idx.toString();
    if (idx === 0) return '0';
    if (idx === 1) return '15';
    if (idx === 2) return '30';
    if (idx === 3) return '40';
    if (idx === 4) return 'AD';
    if (idx === 5) return 'DC';
    return '';
  };

  pointLog.forEach((entry, idx) => {
    const nextEntry = pointLog[idx + 1] || finalState;
    const isGameEnded =
      nextEntry.leftGames !== entry.leftGames ||
      nextEntry.rightGames !== entry.rightGames ||
      nextEntry.leftSets !== entry.leftSets ||
      nextEntry.rightSets !== entry.rightSets;
    const isSetEnded = nextEntry.leftSets !== entry.leftSets || nextEntry.rightSets !== entry.rightSets;

    if (!isGameEnded) {
      currentGamePoints.push({
        blue: getPointStr(nextEntry.leftPointsIndex, entry.isTieBreak),
        red: getPointStr(nextEntry.rightPointsIndex, entry.isTieBreak),
        side: entry.side,
      });
    } else {
      const gameEndTime = entry.timestamp || Date.now();
      const gameDuration = gameEndTime - lastMarkerTime;
      const winnerSide = entry.side;

      const matchPlayers = finalState.players;
      const totalGamesBeforeThis = entry.totalGamesPlayed || entry.leftGames + entry.rightGames;
      const sequence =
        finalState.startingServingTeam === 'red'
          ? [matchPlayers.red1, matchPlayers.blue1, matchPlayers.red2, matchPlayers.blue2]
          : [matchPlayers.blue1, matchPlayers.red1, matchPlayers.blue2, matchPlayers.red2];
      const serverName = sequence[totalGamesBeforeThis % 4];

      currentSetGames.push({
        points: currentGamePoints,
        winner: winnerSide,
        duration: gameDuration,
        server: serverName,
        serverTeam: entry.servingTeam,
        scoreSoFar: `${entry.leftGames + (winnerSide === 'blue' ? 1 : 0)}-${entry.rightGames + (winnerSide === 'red' ? 1 : 0)}`,
      });

      lastMarkerTime = gameEndTime;
      currentGamePoints = [];

      if (isSetEnded) {
        sets.push({
          games: currentSetGames,
          leftGames: entry.leftGames + (winnerSide === 'blue' ? 1 : 0),
          rightGames: entry.rightGames + (winnerSide === 'red' ? 1 : 0),
        });
        currentSetGames = [];
      }
    }
  });

  const totalSetsStarted = finalState.leftSets + finalState.rightSets;
  if (!finalState.matchWinner && sets.length <= totalSetsStarted) {
    sets.push({
      games: currentSetGames,
      leftGames: finalState.leftGames,
      rightGames: finalState.rightGames,
      isOngoing: true,
      currentPoints: currentGamePoints,
    });
  }

  return sets;
}

export function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export function formatDate(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleDateString();
}

export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function getSafeDuration(m: { endTime?: number; startTime?: number; pointLog?: { timestamp?: number }[] }, isCurrentMatch: boolean): number {
  if (m.endTime) return m.endTime - m.startTime!;
  const lastAction = m.pointLog?.length ? m.pointLog[m.pointLog.length - 1].timestamp : m.startTime;

  if (!isCurrentMatch) return lastAction! - m.startTime!;

  const idleTime = Date.now() - lastAction!;
  if (idleTime > 10 * 60 * 1000) return lastAction! - m.startTime!;

  return Date.now() - m.startTime!;
}

const MAX_SET_DURATION_MS = 48 * 60 * 60 * 1000;

/** Fill gaps from AsyncStorage / Firestore so match-details UI and groupMatchLog never read undefined. */
export function normalizeMatchStateForDetails(raw: Partial<MatchGameState> | null | undefined): MatchGameState {
  const base = getInitialState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<MatchGameState>;
  const startTime = typeof r.startTime === 'number' ? r.startTime : base.startTime;
  const setStartTimes =
    Array.isArray(r.setStartTimes) && r.setStartTimes.length > 0
      ? r.setStartTimes.map((t) => (typeof t === 'number' && t > 0 ? t : startTime))
      : [startTime];

  const merged: MatchGameState = {
    ...base,
    ...r,
    players: {
      blue1: String(r.players?.blue1 ?? base.players.blue1),
      blue2: String(r.players?.blue2 ?? base.players.blue2),
      red1: String(r.players?.red1 ?? base.players.red1),
      red2: String(r.players?.red2 ?? base.players.red2),
    },
    startTime,
    setStartTimes,
    pointLog: Array.isArray(r.pointLog) ? r.pointLog : [],
    history: Array.isArray(r.history) ? r.history : [],
    swapSideGames:
      Array.isArray(r.swapSideGames) && r.swapSideGames.length > 0 ? r.swapSideGames : [...base.swapSideGames],
    participantUids: Array.isArray(r.participantUids) ? r.participantUids : [],
    matchId:
      r.matchId != null && String(r.matchId).trim() !== '' ? String(r.matchId).trim() : base.matchId,
    startingServingTeam: r.startingServingTeam === 'red' ? 'red' : 'blue',
    servingTeam: r.servingTeam === 'red' ? 'red' : 'blue',
    gamesToWinSet: r.gamesToWinSet ?? base.gamesToWinSet,
    scoreMode: r.scoreMode ?? base.scoreMode,
    lastUpdatedAt: typeof r.lastUpdatedAt === 'number' ? r.lastUpdatedAt : base.lastUpdatedAt,
    matchType: r.matchType === 'singles' ? 'singles' : 'doubles',
    sportMode: r.sportMode === 'tennis' ? 'tennis' : 'padel',
  };
  return merged;
}

/** Set length for the details list; avoids huge bogus values when set timestamps are missing. */
export function getSetDurationMsForDetails(
  m: MatchGameState,
  setIndex: number,
  opts: { treatAsLive: boolean }
): number {
  const starts = m.setStartTimes?.length ? m.setStartTimes : [m.startTime];
  const start = (typeof starts[setIndex] === 'number' ? starts[setIndex] : m.startTime) ?? 0;
  let end: number | undefined = typeof starts[setIndex + 1] === 'number' ? starts[setIndex + 1] : undefined;

  if (end == null || end < start) {
    if (m.matchWinner && m.endTime != null && m.endTime >= start) {
      end = m.endTime;
    } else {
      const lastPl = m.pointLog?.length ? m.pointLog[m.pointLog.length - 1]?.timestamp : undefined;
      if (m.matchWinner && lastPl != null && lastPl >= start) {
        end = lastPl;
      } else if (opts.treatAsLive) {
        end = Date.now();
      } else {
        end = m.endTime ?? m.lastUpdatedAt ?? lastPl ?? m.startTime ?? start;
      }
    }
  }
  if (end < start) end = start;
  const d = end - start;
  return Math.min(Math.max(0, d), MAX_SET_DURATION_MS);
}

export function getScoreDisplay(index: number, isTieBreak: boolean, scoreMode: string, isMiniGameActive: boolean): string {
  if (isMiniGameActive || isTieBreak) return index.toString();
  if (index === 0) return '0';
  if (index === 1) return '15';
  if (index === 2) return '30';
  if (index === 3) return '40';
  if (index === 4) return 'AD';
  if (index === 5) return 'DC';
  return '';
}
