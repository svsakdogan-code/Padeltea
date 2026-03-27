import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_GAMES_TO_WIN_SET, DEFAULT_SWAP_SIDE_GAMES, DEFAULT_PLAYER_NAMES } from '../constants/matchConstants';

export type MatchGameState = ReturnType<typeof getInitialState>;
export type SetupPlayerNames = typeof DEFAULT_PLAYER_NAMES;

export const PAST_MATCHES_KEY = '@padel_pastMatches';

export function deriveMatchStatus(s: any): 'active' | 'standby' | 'completed' {
  if (!s) return 'standby';
  if (s.matchWinner) return 'completed';
  if (s.isMatchActive) return 'active';
  return 'standby';
}

export function generateNewMatchId(): string {
  return Date.now().toString() + Math.random().toString(36).substring(7);
}

export function isSameStoredMatch(m: any, ref: any): boolean {
  if (ref.matchId && m.matchId) return m.matchId === ref.matchId;
  return m.startTime === ref.startTime;
}

export function getMatchFirestoreDocId(s: any): string {
  if (s && s.matchId != null && String(s.matchId).trim() !== '') return String(s.matchId).trim();
  return String(s.startTime);
}

export async function mergePastMatchesIntoStorage(updater: (prev: any[]) => any[]) {
  try {
    const stored = await AsyncStorage.getItem(PAST_MATCHES_KEY);
    const prev = stored ? JSON.parse(stored) : [];
    const arr = Array.isArray(prev) ? prev : [];
    const next = updater(arr).slice(0, 20);
    await AsyncStorage.setItem(PAST_MATCHES_KEY, JSON.stringify(next));
  } catch (e) {
    console.log('mergePastMatchesIntoStorage', e);
  }
}

export function createSnapshot(state: any) {
  return {
    leftPointsIndex: state.leftPointsIndex, rightPointsIndex: state.rightPointsIndex,
    leftGames: state.leftGames, rightGames: state.rightGames,
    leftSets: state.leftSets, rightSets: state.rightSets,
    isTieBreak: state.isTieBreak, deuceCount: state.deuceCount,
    servingTeam: state.servingTeam, serveCourtPosition: state.serveCourtPosition,
    isCourtSwapped: state.isCourtSwapped,
    totalGamesPlayed: state.totalGamesPlayed || 0,
  };
}

export function getInitialState() {
  const now = Date.now();
  return {
    scoreMode: 'classic' as string,
    leftPointsIndex: 0, rightPointsIndex: 0, leftGames: 0, rightGames: 0, leftSets: 0, rightSets: 0,
    totalGamesPlayed: 0,
    isTieBreak: false, deuceCount: 0, matchWinner: null as string | null,
    players: { blue1: '', blue2: '', red1: '', red2: '' } as Record<string, string>,
    servingTeam: 'blue' as 'blue' | 'red', startingServingTeam: 'blue' as 'blue' | 'red',
    serveCourtPosition: 'right' as 'right' | 'left', isCourtSwapped: false, matchSetupComplete: true, isMatchActive: false,
    history: [] as any[], startTime: now, setStartTimes: [now], pointLog: [] as any[],
    swapSideGames: DEFAULT_SWAP_SIDE_GAMES, gamesToWinSet: DEFAULT_GAMES_TO_WIN_SET,
    isMiniGameActive: false, miniGameCount: 2, miniGamePointsToWin: 7,
    lastAnnouncement: null as any, participantUids: [] as string[],
    matchId: '', lastUpdatedAt: now, status: 'standby' as 'active' | 'standby' | 'completed',
    endTime: null as number | null,
  };
}

export function isMatchStatePristineForUserDefaults(s: any) {
  if (!s) return false;
  if (s.matchWinner) return false;
  if (s.pointLog && s.pointLog.length > 0) return false;
  if (s.leftGames > 0 || s.rightGames > 0 || s.leftSets > 0 || s.rightSets > 0) return false;
  return true;
}

export function getPointStatus(state: any) {
  if (state.matchWinner) return { type: null as string | null, team: null as string | null };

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
  if (state.isTieBreak && state.leftGames === gamesToWinSet && state.rightGames === gamesToWinSet && (blue1Away || red1Away)) {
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

export function handleScore(state: any, side: 'blue' | 'red') {
  if (state.matchWinner) return { state, announcement: null as any };

  const isBlue = side === 'blue';
  const now = Date.now();
  const snapshot = createSnapshot(state);

  let nextServingTeam = state.servingTeam;
  let nextServePos = state.serveCourtPosition === 'right' ? 'left' : 'right';
  let nextIsSwapped = state.isCourtSwapped;

  const newStateFunc = (overrides: any) => {
    const base = {
      ...state,
      history: [...state.history, snapshot],
      pointLog: [...state.pointLog, { ...snapshot, timestamp: now, side }],
      servingTeam: nextServingTeam, serveCourtPosition: nextServePos, isCourtSwapped: nextIsSwapped,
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
      nextServingTeam = state.startingServingTeam === 'red' ? (totalGamesPlayed % 2 === 0 ? 'red' : 'blue') : (totalGamesPlayed % 2 === 0 ? 'blue' : 'red');
      if (nextLeftGames >= gamesToWin) {
        return {
          state: newStateFunc({
            leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
            leftSets: 0, rightSets: 0, totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right',
            matchWinner: 'blue', isTieBreak: false, deuceCount: 0,
          }),
          announcement: { eventType: 'match', teamName: 'Blue' },
        };
      }
      return {
        state: newStateFunc({
          leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
          totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right', deuceCount: 0,
        }),
        announcement: { eventType: 'game', teamName: 'Blue', leftGames: nextLeftGames, rightGames: nextRightGames },
      };
    }
    if (rightWinsGame) {
      const nextLeftGames = state.leftGames;
      const nextRightGames = state.rightGames + 1;
      const totalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
      nextServingTeam = state.startingServingTeam === 'red' ? (totalGamesPlayed % 2 === 0 ? 'red' : 'blue') : (totalGamesPlayed % 2 === 0 ? 'blue' : 'red');
      if (nextRightGames >= gamesToWin) {
        return {
          state: newStateFunc({
            leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
            leftSets: 0, rightSets: 0, totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right',
            matchWinner: 'red', isTieBreak: false, deuceCount: 0,
          }),
          announcement: { eventType: 'match', teamName: 'Red' },
        };
      }
      return {
        state: newStateFunc({
          leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
          totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right', deuceCount: 0,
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
    let swapAnnouncement = false;
    if (totalPoints % 6 === 0) { nextIsSwapped = !state.isCourtSwapped; swapAnnouncement = true; }

    const diff = Math.abs(newLeftPoints - newRightPoints);
    if ((newLeftPoints >= 7 || newRightPoints >= 7) && diff >= 2) {
        const nextTotalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
        const nextServingTeamSet = state.startingServingTeam === 'red'
            ? (nextTotalGamesPlayed % 2 === 0 ? 'red' : 'blue')
            : (nextTotalGamesPlayed % 2 === 0 ? 'blue' : 'red');

        const newStateFuncOverride = (overrides: any) => newStateFunc({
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
      announcement: { eventType: 'point', teamName: isBlue ? 'Blue' : 'Red', swap: swapAnnouncement },
    };
  }

  let nextLeft = state.leftPointsIndex;
  let nextRight = state.rightPointsIndex;
  let nextDeuceCount = state.deuceCount;

  const wasDeuce = (state.leftPointsIndex === 3 && state.rightPointsIndex === 3) ||
                   (state.leftPointsIndex === 5 && state.rightPointsIndex === 5);

  if (state.scoreMode === 'golden' && wasDeuce) return handleGameWin(state, side, newStateFunc);
  if (state.scoreMode === 'star' && wasDeuce && state.deuceCount >= 2) return handleGameWin(state, side, newStateFunc);

  if (isBlue) {
    if (state.leftPointsIndex === 3 && state.rightPointsIndex < 3) return handleGameWin(state, side, newStateFunc);
    if (state.leftPointsIndex === 4) return handleGameWin(state, side, newStateFunc);

    if (state.rightPointsIndex === 4) {
      return {
        state: newStateFunc({ leftPointsIndex: 5, rightPointsIndex: 5, deuceCount: state.scoreMode === 'star' ? nextDeuceCount + 1 : nextDeuceCount }),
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
        state: newStateFunc({ leftPointsIndex: 5, rightPointsIndex: 5, deuceCount: state.scoreMode === 'star' ? nextDeuceCount + 1 : nextDeuceCount }),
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

export function handleGameWin(state: any, side: 'blue' | 'red', newStateFunc: (overrides: any) => any) {
  const isBlue = side === 'blue';
  const nextLeftGames = isBlue ? state.leftGames + 1 : state.leftGames;
  const nextRightGames = !isBlue ? state.rightGames + 1 : state.rightGames;
  const gamesToWinSet = state.gamesToWinSet ?? DEFAULT_GAMES_TO_WIN_SET;
  const swapSideGames = state.swapSideGames ?? DEFAULT_SWAP_SIDE_GAMES;

  const nextTotalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
  const nextServingTeam = state.startingServingTeam === 'red'
      ? (nextTotalGamesPlayed % 2 === 0 ? 'red' : 'blue')
      : (nextTotalGamesPlayed % 2 === 0 ? 'blue' : 'red');
  const nextServePos = 'right';

  const totalGamesCurrentSet = nextLeftGames + nextRightGames;

  let setWon = false;
  let triggerTieBreak = false;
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

  const newState = (overrides: any) => newStateFunc({
    servingTeam: nextServingTeam, serveCourtPosition: nextServePos, isCourtSwapped: nextIsSwapped, totalGamesPlayed: nextTotalGamesPlayed, ...overrides
  });

  if (setWon) return handleSetWin(state, side, false, newState);

  if (triggerTieBreak) {
    return {
      state: newState({
        leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
        isTieBreak: true, deuceCount: 0,
      }),
      announcement: { eventType: 'game', teamName: isBlue ? 'Blue' : 'Red', leftGames: nextLeftGames, rightGames: nextRightGames, isTieBreak: true, swap: swapAnnouncement },
    };
  }

  return {
    state: newState({ leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames, deuceCount: 0 }),
    announcement: { eventType: 'game', teamName: isBlue ? 'Blue' : 'Red', leftGames: nextLeftGames, rightGames: nextRightGames, swap: swapAnnouncement },
  };
}

export function handleSetWin(state: any, side: 'blue' | 'red', fromTieBreak: boolean, newState: (overrides: any) => any) {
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
        leftPointsIndex: 0, rightPointsIndex: 0, leftGames: finalLeftGames, rightGames: finalRightGames,
        leftSets: nextLeftSets, rightSets: nextRightSets, matchWinner: isBlue ? 'blue' : 'red', isTieBreak: false, deuceCount: 0,
      }),
      announcement: { eventType: 'match', teamName: isBlue ? 'Blue' : 'Red' },
    };
  }

  return {
    state: newState({
      leftPointsIndex: 0, rightPointsIndex: 0, leftGames: 0, rightGames: 0,
      leftSets: nextLeftSets, rightSets: nextRightSets, setStartTimes: [...state.setStartTimes, Date.now()],
      isTieBreak: false, deuceCount: 0,
    }),
    announcement: { eventType: 'set', teamName: isBlue ? 'Blue' : 'Red', leftSets: nextLeftSets, rightSets: nextRightSets },
  };
}

export function undo(state: any) {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  const newPointLog = state.pointLog.slice(0, -1);

  const undoingSet = state.leftSets !== prev.leftSets || state.rightSets !== prev.rightSets;
  const newSetStartTimes = undoingSet ? state.setStartTimes.slice(0, -1) : state.setStartTimes;

  const next = {
    ...state, ...prev, matchWinner: null, history: state.history.slice(0, -1), pointLog: newPointLog,
    setStartTimes: newSetStartTimes, isTieBreak: prev.isTieBreak || false, deuceCount: prev.deuceCount || 0,
    servingTeam: prev.servingTeam || 'blue', serveCourtPosition: prev.serveCourtPosition || 'right', isCourtSwapped: prev.isCourtSwapped || false,
    totalGamesPlayed: prev.totalGamesPlayed || 0,
  };
  return {
    ...next,
    lastUpdatedAt: Date.now(),
    status: deriveMatchStatus(next),
  };
}

export function groupMatchLog(pointLog: any[], finalState: any) {
  const sets: any[] = [];
  let currentSetGames: any[] = [];
  let currentGamePoints: any[] = [];
  let lastMarkerTime = finalState.startTime;

  const getPointStr = (idx: number, isTie: boolean) => {
    if (isTie) return idx.toString();
    if (idx === 0) return '0'; if (idx === 1) return '15'; if (idx === 2) return '30';
    if (idx === 3) return '40'; if (idx === 4) return 'AD'; if (idx === 5) return 'DC';
    return '';
  };

  pointLog.forEach((entry, idx) => {
    const nextEntry = pointLog[idx + 1] || finalState;
    const isGameEnded = (nextEntry.leftGames !== entry.leftGames) || (nextEntry.rightGames !== entry.rightGames) ||
                        (nextEntry.leftSets !== entry.leftSets) || (nextEntry.rightSets !== entry.rightSets);
    const isSetEnded = (nextEntry.leftSets !== entry.leftSets) || (nextEntry.rightSets !== entry.rightSets);

    if (!isGameEnded) {
      currentGamePoints.push({ blue: getPointStr(nextEntry.leftPointsIndex, entry.isTieBreak), red: getPointStr(nextEntry.rightPointsIndex, entry.isTieBreak), side: entry.side });
    } else {
      const gameEndTime = entry.timestamp || Date.now();
      const gameDuration = gameEndTime - lastMarkerTime;
      const winnerSide = entry.side;

      const matchPlayers = finalState.players || {};
      const totalGamesBeforeThis = entry.totalGamesPlayed || (entry.leftGames + entry.rightGames);
      const sequence = finalState.startingServingTeam === 'red'
        ? [matchPlayers.red1, matchPlayers.blue1, matchPlayers.red2, matchPlayers.blue2]
        : [matchPlayers.blue1, matchPlayers.red1, matchPlayers.blue2, matchPlayers.red2];
      const serverName = sequence[totalGamesBeforeThis % 4];

      currentSetGames.push({
        points: currentGamePoints, winner: winnerSide, duration: gameDuration,
        server: serverName, serverTeam: entry.servingTeam,
        scoreSoFar: `${entry.leftGames + (winnerSide === 'blue' ? 1 : 0)}-${entry.rightGames + (winnerSide === 'red' ? 1 : 0)}`
      });

      lastMarkerTime = gameEndTime;
      currentGamePoints = [];

      if (isSetEnded) {
        sets.push({ games: currentSetGames, leftGames: entry.leftGames + (winnerSide === 'blue' ? 1 : 0), rightGames: entry.rightGames + (winnerSide === 'red' ? 1 : 0) });
        currentSetGames = [];
      }
    }
  });

  const totalSetsStarted = finalState.leftSets + finalState.rightSets;
  if (!finalState.matchWinner && sets.length <= totalSetsStarted) {
    sets.push({ games: currentSetGames, leftGames: finalState.leftGames, rightGames: finalState.rightGames, isOngoing: true, currentPoints: currentGamePoints });
  }

  return sets;
}

export function formatTime(timestamp: number) {
  const d = new Date(timestamp);
  return `${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export function formatDate(timestamp: number) {
  const d = new Date(timestamp);
  return d.toLocaleDateString();
}

export function formatDuration(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function getSafeDuration(m: any, isCurrentMatch: boolean) {
  if (m.endTime) return m.endTime - m.startTime;
  const lastAction = m.pointLog?.length > 0 ? m.pointLog[m.pointLog.length - 1].timestamp : m.startTime;

  if (!isCurrentMatch) return lastAction - m.startTime;

  const idleTime = Date.now() - lastAction;
  if (idleTime > 10 * 60 * 1000) return lastAction - m.startTime;

  return Date.now() - m.startTime;
}

export function getScoreDisplay(index: number, isTieBreak: boolean, scoreMode: string, isMiniGameActive: boolean) {
  if (isMiniGameActive || isTieBreak) return index.toString();
  if (index === 0) return '0'; if (index === 1) return '15'; if (index === 2) return '30';
  if (index === 3) return '40'; if (index === 4) return 'AD'; if (index === 5) return 'DC';
  return '';
}
