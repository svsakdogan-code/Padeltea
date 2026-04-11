import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ThemeName } from '../theme/types';

export type { ThemeName } from '../theme/types';

const THEME_KEY = '@padel_theme';

export type ThemeContextValue = {
  theme: ThemeName;
  setTheme: (value: ThemeName) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  setTheme: async () => {},
});

type ThemeProviderProps = { children: ReactNode };

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeName>('dark');

  useEffect(() => {
    void (async () => {
      try {
        const saved = await AsyncStorage.getItem(THEME_KEY);
        if (saved === 'light' || saved === 'dark') setThemeState(saved);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const setTheme = async (value: ThemeName) => {
    if (value !== 'light' && value !== 'dark') return;
    setThemeState(value);
    try {
      await AsyncStorage.setItem(THEME_KEY, value);
    } catch {
      /* ignore */
    }
  };

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeName {
  const ctx = useContext(ThemeContext);
  return ctx.theme ?? 'dark';
}

export function useThemeSetter(): ThemeContextValue['setTheme'] {
  const ctx = useContext(ThemeContext);
  return ctx.setTheme ?? (async () => {});
}

/** Global light/dark — tek kaynak ThemeProvider + AsyncStorage (Firestore ile ezilmesin) */
export function useThemeToggle(): () => void {
  const theme = useTheme();
  const setTheme = useThemeSetter();
  return useCallback(() => {
    void setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);
}

