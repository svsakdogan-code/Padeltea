import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SportMode } from '../constants/sportMode';
import { isSportMode, SPORT_MODE_STORAGE_KEY } from '../constants/sportMode';

export type SportModeContextValue = {
  sportMode: SportMode;
  setSportMode: (value: SportMode) => Promise<void>;
};

const SportModeContext = createContext<SportModeContextValue>({
  sportMode: 'padel',
  setSportMode: async () => {},
});

type SportModeProviderProps = { children: ReactNode };

export function SportModeProvider({ children }: SportModeProviderProps) {
  const [sportMode, setSportModeState] = useState<SportMode>('padel');

  useEffect(() => {
    void (async () => {
      try {
        const saved = await AsyncStorage.getItem(SPORT_MODE_STORAGE_KEY);
        if (isSportMode(saved)) setSportModeState(saved);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const setSportMode = useCallback(async (value: SportMode) => {
    setSportModeState(value);
    try {
      await AsyncStorage.setItem(SPORT_MODE_STORAGE_KEY, value);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ sportMode, setSportMode }), [sportMode, setSportMode]);

  return <SportModeContext.Provider value={value}>{children}</SportModeContext.Provider>;
}

export function useSportMode(): SportMode {
  const ctx = useContext(SportModeContext);
  return ctx.sportMode ?? 'padel';
}

export function useSportModeSetter(): SportModeContextValue['setSportMode'] {
  const ctx = useContext(SportModeContext);
  return ctx.setSportMode ?? (async () => {});
}
