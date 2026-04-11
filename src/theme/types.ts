export type ThemeName = 'dark' | 'light';

/**
 * UI palette for one (theme × sport) combination.
 * Structural colors (`bg`, `primary`, …) + scoreboard / team tokens for sport-aware chrome.
 */
export type AppColorPalette = {
  bg: string;
  card: string;
  text: string;
  textMuted: string;
  inputBg: string;
  border: string;
  primary: string;
  danger: string;
  success: string;
  modalOverlay: string;
  historyCardBg: string;
  historyCardBorder: string;
  /** Left / “blue” side — main score neon, games row, setup name tags. */
  teamBlue: string;
  /** Right / “red” side — main score neon, games row, setup name tags. */
  teamRed: string;
  /** Set row bars (often deeper than games). */
  setsBlue: string;
  setsRed: string;
  /** Outer / depth ring for blue stack (optional; falls back in UI). */
  teamBlueDeep: string;
  teamRedDeep: string;
  /** Highlights: VS, chips, OTP, join CTA accent. */
  accent: string;
  /** Text on solid `accent` fills (e.g. yellow button). */
  onAccent: string;
  /** Icons / text on solid `primary` fills. */
  onPrimary: string;
};
