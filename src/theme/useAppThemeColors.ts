import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useSportMode } from '../context/SportModeContext';
import { getThemeColors } from './colors';
import type { AppColorPalette } from './types';

/** Hook: light/dark + padel/tennis → single `AppColorPalette` for the tree. */
export function useAppThemeColors(): AppColorPalette {
  const theme = useTheme();
  const sportMode = useSportMode();
  return useMemo(() => getThemeColors(theme, sportMode), [theme, sportMode]);
}

/** Alias — same as `useAppThemeColors` (Phase 5 sport-aware theme entry point). */
export const useThemeColors = useAppThemeColors;
