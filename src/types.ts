// src/types.ts

import type { MatchType } from './constants/matchConstants';
import type { SportMode } from './constants/sportMode';

/** TrueSkill / Elo-style belief; kept per sport under `padelStats` / `tennisStats`. */
export interface TrueSkillRating {
  mu: number;
  sigma: number;
}

/**
 * Progression and ladder data for one sport only. Never read Padel XP from `tennisStats` or vice versa.
 */
export interface SportUserStats {
  /** Display ladder rating (e.g. questionnaire / TrueSkill-derived). */
  level?: number;
  trueSkill?: TrueSkillRating;
  xp?: number;
  /** Level derived from XP tiers (e.g. floor(xp/500)+1) when stored explicitly. */
  gamificationLevel?: number;
  matchesPlayed?: number;
  wins?: number;
  losses?: number;
  /** 0..1 recommended (wins / max(1, wins+losses)) when not stored explicitly. */
  winRate?: number;
  stats?: {
    totalMatches?: number;
    totalPlayTimeMs?: number;
    friendsCount?: number;
    bagelsGiven?: number;
    comebacks?: number;
    tieBreaksWon?: number;
    currentWinStreak?: number;
    highestWinStreak?: number;
  };
}

// 1. Kullanıcı (User) Modeli
export interface UserProfile {
    uid: string;
    username: string;
    displayName?: string;
    email: string;
    photoURL?: string;
    aiAvatarUrl?: string;
    country?: string;
    city?: string;
    lastMatchTime?: number;
    expoPushToken?: string;
    settings?: {
      controller?: 'standard' | 'advanced';
      goldenPoint?: boolean;
      theme?: 'dark' | 'light';
    };

    /** Canonical per-sport progression (Firestore should converge here). */
    padelStats?: SportUserStats;
    tennisStats?: SportUserStats;

    hasCompletedPadelAssessment?: boolean;
    hasCompletedTennisAssessment?: boolean;

    /**
     * @deprecated Legacy single-sport flag; treat as padel completion. Prefer `hasCompletedPadelAssessment`.
     */
    levelAssessmentCompleted?: boolean;

    /**
     * @deprecated Prefer `padelStats.level`. Mirrored at root for existing leaderboard queries.
     */
    padelLevel?: number;
    /** Mirrored from `tennisStats.level` for queries / lists (optional until Tennis ladder ships). */
    tennisLevel?: number;

    /**
     * @deprecated Legacy flat gamification; readers should use `padelStats` / `tennisStats` by active sport.
     * Still populated for older clients during migration.
     */
    trueSkill?: TrueSkillRating;
    xp?: number;
    level?: number;
    stats?: {
      totalMatches?: number;
      totalPlayTimeMs?: number;
      friendsCount?: number;
      bagelsGiven?: number;
      comebacks?: number;
      tieBreaksWon?: number;
      currentWinStreak?: number;
      highestWinStreak?: number;
    };
    achievements?: {
      id: string;
      tier: number;
      unlockedAt: number;
    }[];
    unseenAchievements?: { id: string; tier: number }[];

    /** @deprecated Prefer sport-specific `matchesPlayed` inside `padelStats` / `tennisStats`. */
    totalMatches?: number;
    wins?: number;
    losses?: number;
  }
  
  // 2. Maç (Match) Modeli
  export interface MatchData {
    matchId: string;
    startTime: number;
    endTime?: number | null;
    winner?: 'blue' | 'red' | null;
    processed?: boolean;
    /** Singles: P2 slots may be null/empty in storage. */
    matchType?: MatchType;
    sportMode?: SportMode;
    players: {
      blue1: string | null;
      blue2: string | null;
      red1: string | null;
      red2: string | null;
    };
    // Maçın anlık skor durumu (opsiyonel/esnek bırakabiliriz şimdilik)
    score?: {
      blueSets: number;
      redSets: number;
      blueGames: number;
      redGames: number;
      bluePoints: number | string;
      redPoints: number | string;
    };
    lastUpdatedAt?: number;
    status?: 'active' | 'standby' | 'completed';
    participants?: string[];
  }