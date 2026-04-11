import { updateDoc, doc } from 'firebase/firestore';
import type { SportMode } from '../constants/sportMode';
import type { Firestore } from 'firebase/firestore';

const INITIAL_XP = 0;
const INITIAL_GAMIFICATION_LEVEL = 1;

/**
 * Field paths for the first completion of the level questionnaire for a given sport.
 * Writes nested `padelStats` / `tennisStats` and the matching `hasCompleted*Assessment` flag.
 * Mirrors `padelLevel` / `tennisLevel` at the document root for existing leaderboard queries.
 */
export function buildSportAssessmentCompletionUpdate(
  sport: SportMode,
  calculatedLevel: number,
  totalMu: number,
): Record<string, unknown> {
  const base = sport === 'padel' ? 'padelStats' : 'tennisStats';
  const payload: Record<string, unknown> = {
    [`${base}.level`]: calculatedLevel,
    [`${base}.trueSkill`]: { mu: totalMu, sigma: 6.0 },
    [`${base}.xp`]: INITIAL_XP,
    [`${base}.gamificationLevel`]: INITIAL_GAMIFICATION_LEVEL,
    [`${base}.matchesPlayed`]: 0,
    [`${base}.wins`]: 0,
    [`${base}.losses`]: 0,
    [`${base}.winRate`]: 0,
  };

  if (sport === 'padel') {
    payload.hasCompletedPadelAssessment = true;
    payload.padelLevel = calculatedLevel;
    payload.levelAssessmentCompleted = true;
  } else {
    payload.hasCompletedTennisAssessment = true;
    payload.tennisLevel = calculatedLevel;
  }

  return payload;
}

/** Persists assessment outcome to the correct nested stats object (and legacy index fields). */
export async function commitSportAssessmentResult(
  db: Firestore,
  uid: string,
  sport: SportMode,
  calculatedLevel: number,
  totalMu: number,
): Promise<void> {
  const ref = doc(db, 'users', uid);
  await updateDoc(ref, buildSportAssessmentCompletionUpdate(sport, calculatedLevel, totalMu) as any);
}
