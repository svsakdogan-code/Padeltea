// SAV-41: Dark / daylight theme for login, lobby, main menu (not scoreboard)
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = '@padel_theme';

const ThemeContext = createContext({ theme: 'dark', setTheme: () => {} });

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState('dark');

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(THEME_KEY);
        if (saved === 'light' || saved === 'dark') setThemeState(saved);
      } catch (e) {}
    })();
  }, []);

  const setTheme = async (value) => {
    if (value !== 'light' && value !== 'dark') return;
    setThemeState(value);
    try {
      await AsyncStorage.setItem(THEME_KEY, value);
    } catch (e) {}
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  return ctx.theme ?? 'dark';
}

export function useThemeSetter() {
  const ctx = useContext(ThemeContext);
  return ctx.setTheme ?? (() => {});
}

/** Global light/dark — tek kaynak ThemeProvider + AsyncStorage (Firestore ile ezilmesin) */
export function useThemeToggle() {
  const theme = useTheme();
  const setTheme = useThemeSetter();
  return useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);
}

export const themeColors = {
  dark: {
    bg: '#0a0a0a',
    card: '#121218',
    text: '#ffffff',
    textMuted: '#888888',
    inputBg: '#1a1a20',
    border: 'rgba(255,255,255,0.18)',
    primary: '#00d4ff',
    danger: '#ff3366',
    success: '#ccff00',
    modalOverlay: 'rgba(0,0,0,0.94)',
  },
  light: {
    bg: '#f0f2f5',
    card: '#ffffff',
    text: '#1a1a1a',
    textMuted: '#555555',
    inputBg: '#ffffff',
    border: 'rgba(0,0,0,0.12)',
    primary: '#0088bb',
    danger: '#cc2255',
    success: '#22aa44',
    modalOverlay: 'rgba(0,0,0,0.5)',
    historyCardBg: '#f8f4ed',
    historyCardBorder: 'rgba(0,0,0,0.08)',
  },
};
