/** Active sport for UI palette, stats scope, and (later) match rules. */
export type SportMode = 'padel' | 'tennis';

export const SPORT_MODES: readonly SportMode[] = ['padel', 'tennis'] as const;

export const SPORT_MODE_STORAGE_KEY = '@app_sport_mode';

export function isSportMode(value: string | null | undefined): value is SportMode {
  return value === 'padel' || value === 'tennis';
}
