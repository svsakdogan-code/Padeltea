import { useMemo } from 'react';
import type { SportMode } from '../constants/sportMode';

export type AssessmentCheckResult = {
  /** True when the active sport still needs the onboarding questionnaire. */
  needsAssessment: boolean;
  /** Which sport is blocking; null if none or still loading. */
  blockingSport: SportMode | null;
  /** Firestore booleans not yet received for this user. */
  isLoading: boolean;
};

/**
 * Central gate for level assessment: depends only on `sportMode` and sport-specific completion flags.
 * Use before showing Lobby or before navigating to Match (host / join / offline).
 */
export function useAssessmentCheck(params: {
  sportMode: SportMode;
  hasCompletedPadelAssessment: boolean | null;
  hasCompletedTennisAssessment: boolean | null;
  isAuthenticated: boolean;
}): AssessmentCheckResult {
  return useMemo(() => {
    if (!params.isAuthenticated) {
      return { needsAssessment: false, blockingSport: null, isLoading: false };
    }
    if (params.hasCompletedPadelAssessment === null || params.hasCompletedTennisAssessment === null) {
      return { needsAssessment: false, blockingSport: null, isLoading: true };
    }

    if (params.sportMode === 'padel' && !params.hasCompletedPadelAssessment) {
      return { needsAssessment: true, blockingSport: 'padel', isLoading: false };
    }
    if (params.sportMode === 'tennis' && !params.hasCompletedTennisAssessment) {
      return { needsAssessment: true, blockingSport: 'tennis', isLoading: false };
    }
    return { needsAssessment: false, blockingSport: null, isLoading: false };
  }, [
    params.isAuthenticated,
    params.sportMode,
    params.hasCompletedPadelAssessment,
    params.hasCompletedTennisAssessment,
  ]);
}
