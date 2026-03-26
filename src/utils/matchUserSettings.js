/** Maç / Lobi varsayılan ayarları — Firestore `users.settings` ile uyumlu */

export const DEFAULT_SWAP_SIDE_GAMES = [1, 3, 5, 7, 9, 11];
export const DEFAULT_GAMES_TO_WIN_SET = 6;
export const DEFAULT_SCOREBOARD_BG = '#000000';
export const SCOREBOARD_BG_COLORS = [
  '#000000', '#0a0a1a', '#0d1b0d', '#1a0d0d', '#1a1a0d', '#0d0d1a', '#1a0d1a', '#0d1a1a', '#ffffff',
];

export function emptyPersonalizationDefaults() {
  return {
    scoreMode: 'classic',
    scoreboardBackgroundColor: DEFAULT_SCOREBOARD_BG,
    swapSideGames: [...DEFAULT_SWAP_SIDE_GAMES],
    gamesToWinSet: DEFAULT_GAMES_TO_WIN_SET,
    isMiniGameActive: false,
    miniGameCount: 2,
    miniGamePointsToWin: 7,
    customTeamNameBlue: '',
    customTeamNameRed: '',
  };
}

export function emptyRemoteDefaults() {
  return {
    controllerType: 'twoButton',
    isRemoteEnabled: true,
  };
}

export function mergePersonalizationFromFirestore(p, legacyGoldenPoint) {
  const base = emptyPersonalizationDefaults();
  const x = p && typeof p === 'object' ? p : {};
  let scoreMode = base.scoreMode;
  if (['classic', 'star', 'golden'].includes(x.scoreMode)) scoreMode = x.scoreMode;
  else if (legacyGoldenPoint === true) scoreMode = 'golden';

  return {
    scoreMode,
    scoreboardBackgroundColor:
      typeof x.scoreboardBackgroundColor === 'string' ? x.scoreboardBackgroundColor : base.scoreboardBackgroundColor,
    swapSideGames: Array.isArray(x.swapSideGames) && x.swapSideGames.length ? [...x.swapSideGames] : base.swapSideGames,
    gamesToWinSet: typeof x.gamesToWinSet === 'number' && x.gamesToWinSet >= 1 ? x.gamesToWinSet : base.gamesToWinSet,
    isMiniGameActive: x.isMiniGameActive === true,
    miniGameCount: typeof x.miniGameCount === 'number' ? x.miniGameCount : base.miniGameCount,
    miniGamePointsToWin: typeof x.miniGamePointsToWin === 'number' ? x.miniGamePointsToWin : base.miniGamePointsToWin,
    customTeamNameBlue: typeof x.customTeamNameBlue === 'string' ? x.customTeamNameBlue : '',
    customTeamNameRed: typeof x.customTeamNameRed === 'string' ? x.customTeamNameRed : '',
  };
}

export function mergeRemoteFromFirestore(r, legacyController) {
  const base = emptyRemoteDefaults();
  const x = r && typeof r === 'object' ? r : {};
  let controllerType = base.controllerType;
  if (['oneButton', 'twoButton', 'multiButton'].includes(x.controllerType)) controllerType = x.controllerType;
  else if (legacyController === 'advanced') controllerType = 'multiButton';
  else if (legacyController === 'standard') controllerType = 'twoButton';

  return {
    controllerType,
    isRemoteEnabled: x.isRemoteEnabled !== false,
  };
}

/**
 * @param {object|null|undefined} settings Firestore users.settings
 */
export function mergeAllUserMatchSettings(settings) {
  const raw = settings && typeof settings === 'object' ? settings : {};
  const legacyController = raw.controller === 'advanced' ? 'advanced' : 'standard';
  const legacyGolden = raw.goldenPoint === true;
  const theme = raw.theme === 'light' ? 'light' : 'dark';

  return {
    theme,
    personalization: mergePersonalizationFromFirestore(raw.personalization, legacyGolden),
    remote: mergeRemoteFromFirestore(raw.remote, legacyController),
  };
}
