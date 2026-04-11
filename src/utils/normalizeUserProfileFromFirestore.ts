import type { SportUserStats } from '../types';

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function emptySportStats(): SportUserStats {
  return {
    level: undefined,
    trueSkill: undefined,
    xp: 0,
    gamificationLevel: 1,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
  };
}

function winRateFrom(wins: number, losses: number): number {
  const played = wins + losses;
  if (played <= 0) return 0;
  return wins / played;
}

/**
 * Merges legacy flat Firestore fields into `padelStats` / `tennisStats` and derives assessment flags.
 * Old documents used `levelAssessmentCompleted` + root `xp`, `padelLevel`, etc. only for Padel.
 */
export function normalizeUserProfileFromFirestore(
  data: Record<string, unknown> | undefined,
): {
  hasCompletedPadelAssessment: boolean;
  hasCompletedTennisAssessment: boolean;
  padelStats: SportUserStats;
  tennisStats: SportUserStats;
} {
  if (!data) {
    return {
      hasCompletedPadelAssessment: false,
      hasCompletedTennisAssessment: false,
      padelStats: emptySportStats(),
      tennisStats: emptySportStats(),
    };
  }

  const padelNested = (data.padelStats && typeof data.padelStats === 'object' ? data.padelStats : {}) as Record<
    string,
    unknown
  >;
  const tennisNested = (data.tennisStats && typeof data.tennisStats === 'object' ? data.tennisStats : {}) as Record<
    string,
    unknown
  >;

  const legacyWins = num(data.wins);
  const legacyLosses = num(data.losses);
  const legacyPlayed = num(data.totalMatches, legacyWins + legacyLosses);

  const padelStats: SportUserStats = {
    level: padelNested.level != null ? num(padelNested.level) : data.padelLevel != null ? num(data.padelLevel) : undefined,
    trueSkill:
      padelNested.trueSkill && typeof padelNested.trueSkill === 'object'
        ? (padelNested.trueSkill as SportUserStats['trueSkill'])
        : (data.trueSkill as SportUserStats['trueSkill']) || undefined,
    xp: padelNested.xp != null ? num(padelNested.xp) : num(data.xp),
    gamificationLevel:
      padelNested.gamificationLevel != null
        ? num(padelNested.gamificationLevel)
        : data.level != null
          ? num(data.level)
          : 1,
    matchesPlayed:
      padelNested.matchesPlayed != null ? num(padelNested.matchesPlayed) : legacyPlayed,
    wins: padelNested.wins != null ? num(padelNested.wins) : legacyWins,
    losses: padelNested.losses != null ? num(padelNested.losses) : legacyLosses,
    winRate:
      padelNested.winRate != null
        ? num(padelNested.winRate)
        : winRateFrom(
            padelNested.wins != null ? num(padelNested.wins) : legacyWins,
            padelNested.losses != null ? num(padelNested.losses) : legacyLosses,
          ),
    stats: (padelNested.stats as SportUserStats['stats']) ?? (data.stats as SportUserStats['stats']),
  };

  const tennisStats: SportUserStats = {
    level: tennisNested.level != null ? num(tennisNested.level) : data.tennisLevel != null ? num(data.tennisLevel) : undefined,
    trueSkill: (tennisNested.trueSkill as SportUserStats['trueSkill']) || undefined,
    xp: tennisNested.xp != null ? num(tennisNested.xp) : 0,
    gamificationLevel: tennisNested.gamificationLevel != null ? num(tennisNested.gamificationLevel) : 1,
    matchesPlayed: tennisNested.matchesPlayed != null ? num(tennisNested.matchesPlayed) : 0,
    wins: tennisNested.wins != null ? num(tennisNested.wins) : 0,
    losses: tennisNested.losses != null ? num(tennisNested.losses) : 0,
    winRate:
      tennisNested.winRate != null
        ? num(tennisNested.winRate)
        : winRateFrom(
            tennisNested.wins != null ? num(tennisNested.wins) : 0,
            tennisNested.losses != null ? num(tennisNested.losses) : 0,
          ),
    stats: tennisNested.stats as SportUserStats['stats'],
  };

  const explicitPadel = data.hasCompletedPadelAssessment === true;
  const explicitPadelFalse = data.hasCompletedPadelAssessment === false;
  const legacyPadelDone = data.levelAssessmentCompleted === true;

  const hasCompletedPadelAssessment = explicitPadel || (!explicitPadelFalse && legacyPadelDone);

  const hasCompletedTennisAssessment = data.hasCompletedTennisAssessment === true;

  return { hasCompletedPadelAssessment, hasCompletedTennisAssessment, padelStats, tennisStats };
}

export function pickActiveSportStats(padelStats: SportUserStats, tennisStats: SportUserStats, sport: 'padel' | 'tennis') {
  return sport === 'padel' ? padelStats : tennisStats;
}
