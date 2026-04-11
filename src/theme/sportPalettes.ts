import type { AppColorPalette } from './types';
import type { ThemeName } from './types';
import type { SportMode } from '../constants/sportMode';

/** Padel: neon cyan / magenta-red, glass borders — existing product look. */
export const PADEL_PALETTES: Record<ThemeName, AppColorPalette> = {
  dark: {
    bg: '#0d1424',
    card: '#151d30',
    text: '#f4f7fb',
    textMuted: '#94a3b8',
    inputBg: 'rgba(255,255,255,0.07)',
    border: 'rgba(0, 212, 255, 0.22)',
    primary: '#00d4ff',
    danger: '#ff4d7a',
    success: '#c8f542',
    modalOverlay: 'rgba(0,0,0,0.92)',
    historyCardBg: '#141c2e',
    historyCardBorder: 'rgba(0,212,255,0.1)',
    teamBlue: '#00d4ff',
    teamRed: '#ff4d7a',
    setsBlue: '#0044ff',
    setsRed: '#800020',
    teamBlueDeep: '#0033ab',
    teamRedDeep: '#800000',
    accent: '#ccff00',
    onAccent: '#0a0a0a',
    onPrimary: '#0a0a0a',
  },
  light: {
    bg: '#e4eef6',
    card: '#ffffff',
    text: '#0f172a',
    textMuted: '#475569',
    inputBg: '#f8fafc',
    border: 'rgba(5, 95, 120, 0.16)',
    primary: '#056f8a',
    danger: '#b91c48',
    success: '#2d6a32',
    modalOverlay: 'rgba(15,23,42,0.45)',
    historyCardBg: '#f1f6fa',
    historyCardBorder: 'rgba(5, 95, 120, 0.12)',
    teamBlue: '#0284c7',
    teamRed: '#e11d48',
    setsBlue: '#1d4ed8',
    setsRed: '#9f1239',
    teamBlueDeep: '#1e3a8a',
    teamRedDeep: '#881337',
    accent: '#84cc16',
    onAccent: '#0f172a',
    onPrimary: '#ffffff',
  },
};

/**
 * Tennis: Wimbledon-inspired — championship green, optic yellow, crisp white on deep green-black.
 */
export const TENNIS_PALETTES: Record<ThemeName, AppColorPalette> = {
  dark: {
    bg: '#0a1410',
    card: '#102219',
    text: '#f4faf7',
    textMuted: '#9bb0a3',
    inputBg: 'rgba(255,255,255,0.06)',
    border: 'rgba(0, 99, 65, 0.42)',
    primary: '#006341',
    danger: '#f43f5e',
    success: '#4ade80',
    modalOverlay: 'rgba(0,0,0,0.92)',
    historyCardBg: '#0d1a14',
    historyCardBorder: 'rgba(204, 255, 0, 0.18)',
    teamBlue: '#6ee7b7',
    teamRed: '#fda4af',
    setsBlue: '#047857',
    setsRed: '#9f1239',
    teamBlueDeep: '#115e59',
    teamRedDeep: '#881337',
    accent: '#ccff00',
    onAccent: '#0a0a0a',
    onPrimary: '#f8fafc',
  },
  light: {
    bg: '#eef6f0',
    card: '#ffffff',
    text: '#0f1f16',
    textMuted: '#4a5d51',
    inputBg: '#f4faf6',
    border: 'rgba(0, 99, 65, 0.2)',
    primary: '#006341',
    danger: '#be123c',
    success: '#15803d',
    modalOverlay: 'rgba(15,23,42,0.45)',
    historyCardBg: '#e8f2ec',
    historyCardBorder: 'rgba(0, 99, 65, 0.14)',
    teamBlue: '#047857',
    teamRed: '#be123c',
    setsBlue: '#065f46',
    setsRed: '#881337',
    teamBlueDeep: '#064e3b',
    teamRedDeep: '#4c0519',
    accent: '#b8e600',
    onAccent: '#0f1f16',
    onPrimary: '#ffffff',
  },
};

const BY_SPORT: Record<SportMode, Record<ThemeName, AppColorPalette>> = {
  padel: PADEL_PALETTES,
  tennis: TENNIS_PALETTES,
};

export function getPaletteForSport(sport: SportMode): Record<ThemeName, AppColorPalette> {
  return BY_SPORT[sport];
}
