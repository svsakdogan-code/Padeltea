import type { SportMode } from '../constants/sportMode';
import type { AppColorPalette, ThemeName } from './types';
import { getPaletteForSport } from './sportPalettes';

export type { AppColorPalette, ThemeName } from './types';

/** Static palette maps (e.g. Storybook, tests, server-side previews). */
export { PADEL_PALETTES, TENNIS_PALETTES, getPaletteForSport } from './sportPalettes';

/**
 * Resolved UI colors for the current light/dark theme **and** sport mode.
 * Prefer `useAppThemeColors()` / `useThemeColors()` in components; this is the pure resolver.
 */
export function getThemeColors(theme: ThemeName, sport: SportMode): AppColorPalette {
  return getPaletteForSport(sport)[theme];
}
