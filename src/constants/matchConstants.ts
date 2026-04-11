import type { ImageSourcePropType } from 'react-native';

export const PAST_MATCHES_KEY = '@padel_pastMatches';

export const POINTS = ['0', '15', '30', '40', 'AD', 'DC'] as const;

export const SCORE_MODES = { CLASSIC: 'classic', STAR_POINT: 'star', GOLDEN_POINT: 'golden' } as const;

export const MATCH_TYPES = { SINGLES: 'singles', DOUBLES: 'doubles' } as const;
export type MatchType = (typeof MATCH_TYPES)[keyof typeof MATCH_TYPES];

export const DEFAULT_PLAYER_NAMES = { blue1: '', blue2: '', red1: '', red2: '' };

export const FIREWORKS_CANNON_COUNT = 3;
export const FIREWORKS_INTERVAL_MS = 2500;
export const FIREWORKS_COLORS = [
  '#00d4ff',
  '#ff3366',
  '#ffff00',
  '#ffd700',
  '#ffffff',
  '#ff00ff',
  '#00ff88',
  '#ff6600',
];

export const DEFAULT_FUNNY_LANG = 'en';

export const GAMES_BLUE_COLOR = '#0044ff';
export const GAMES_RED_COLOR = '#ff3366';
export const SETS_BLUE_COLOR = '#0000FF';
export const SETS_RED_COLOR = '#800020';

export const SCORE_BAR_BOX_SIZE = { width: 34, height: 34 };

export const DEFAULT_SCOREBOARD_BG = '#000000';
export const SCOREBOARD_BG_COLORS = [
  '#000000',
  '#0a0a1a',
  '#0d1b0d',
  '#1a0d0d',
  '#1a1a0d',
  '#0d0d1a',
  '#1a0d1a',
  '#0d1a1a',
  '#ffffff',
];

export const DEFAULT_SWAP_SIDE_GAMES = [1, 3, 5, 7, 9, 11];
export const DEFAULT_GAMES_TO_WIN_SET = 6;

export const DUMMY_AVATAR = 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png';

export const REMOTE_ONE_BTN_IMG: ImageSourcePropType = require('../../assets/1button.png');
export const REMOTE_TWO_BTN_IMG: ImageSourcePropType = require('../../assets/2buttons.png');
export const REMOTE_MULTI_BTN_IMG: ImageSourcePropType = require('../../assets/mButton.png');

export type SetupPlayerNames = typeof DEFAULT_PLAYER_NAMES;

/** Slots shown in setup / drag-swap for the current match format. */
export function getActiveSetupSlotOrder(matchType: MatchType): (keyof SetupPlayerNames)[] {
  return matchType === MATCH_TYPES.SINGLES ? ['blue1', 'red1'] : ['blue2', 'blue1', 'red1', 'red2'];
}
