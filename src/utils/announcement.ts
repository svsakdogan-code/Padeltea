import * as Speech from 'expo-speech';
import { DEFAULT_FUNNY_LANG, POINTS } from '../constants/matchConstants';
import { matchScreenI18n, type MatchScreenStrings } from '../i18n/matchScreen';
import { funnyPhrases } from './funnyPhrases';
import { getPointStatus, type MatchGameState } from './matchLogic';

let speechToken = 0;

/** Queue-friendly TTS used by match win lines and {@link smartAnnounce}. */
export async function smartSpeak(fullText: string, speechCode: string, langCode: string): Promise<void> {
  speechToken++;
  const currentToken = speechToken;
  Speech.stop();

  const rate = langCode === 'tr' ? 1.05 : 0.9;
  const sentences = fullText.match(/[^.!?]+[.!?]*/g) || [fullText];

  for (let i = 0; i < sentences.length; i++) {
    if (speechToken !== currentToken) break;
    const sentence = sentences[i].trim();
    if (!sentence) continue;

    await new Promise<void>((resolve) => {
      Speech.speak(sentence, {
        language: speechCode,
        pitch: 1.15,
        rate,
        onDone: () => resolve(),
        onError: () => resolve(),
      });
    });

    if (speechToken !== currentToken) break;

    if (i < sentences.length - 1) {
      await new Promise((res) => setTimeout(res, 700));
    }
  }
}

export async function smartAnnounce(
  _audioKeys: string[],
  fullText: string,
  speechCode: string,
  langCode: string,
  _isFunnyMode: boolean
): Promise<void> {
  return smartSpeak(fullText, speechCode, langCode);
}

function getRandomPhrase(category: string, language = DEFAULT_FUNNY_LANG): string {
  const lang = funnyPhrases[language as keyof typeof funnyPhrases] ? language : DEFAULT_FUNNY_LANG;
  const byCategory = funnyPhrases[lang as keyof typeof funnyPhrases] as Record<string, string[]> | undefined;
  if (!byCategory) return '';

  let arr = byCategory[category];
  if (!arr || arr.length === 0) arr = byCategory.random;
  if (!arr || arr.length === 0) {
    arr = [];
    Object.values(byCategory).forEach((val) => {
      if (Array.isArray(val)) arr = arr!.concat(val);
    });
  }
  return arr && arr.length > 0 ? arr[Math.floor(Math.random() * arr.length)] : '';
}

function getFunnyCategory(state: MatchGameState, teamName: string, _lastPointRallyCount: number): string {
  const l = state.leftPointsIndex;
  const r = state.rightPointsIndex;
  const lGames = state.leftGames;
  const rGames = state.rightGames;

  if (_lastPointRallyCount > 10) return 'longRally';
  if (state.isTieBreak || (l >= 3 && r >= 3)) return 'comeback';
  if (Math.abs(l - r) >= 3 || Math.abs(lGames - rGames) >= 3)
    return teamName === 'Blue' ? 'blueDominating' : 'redDominating';
  if (l === r && l !== 0) return 'tie';
  return 'random';
}

type GameExtra = {
  leftGames?: number;
  rightGames?: number;
  isTieBreak?: boolean;
  leftSets?: number;
  rightSets?: number;
};

export function announceScore(
  state: MatchGameState,
  eventType: string,
  teamName: string,
  isMuted: boolean,
  extra: GameExtra | null,
  isFunnyMode = false,
  language = 'en',
  swap = false,
  getTeamLabel: ((side: 'blue' | 'red') => string) | null = null,
  stateBeforePoint: MatchGameState | null = null,
  onPointStatusAnnounced: ((t: string) => void) | null = null,
  getPlayerDisplayName: ((name: string) => string) | null = null
): void {
  if (isMuted) return;
  const t = (matchScreenI18n[language as keyof typeof matchScreenI18n] || matchScreenI18n.en) as MatchScreenStrings;
  const blueLabel = getTeamLabel ? getTeamLabel('blue') : t.blue;
  const redLabel = getTeamLabel ? getTeamLabel('red') : t.red;
  let text = '';
  let serverAnnouncement = '';
  let pointStatusForCallback: string | null = null;
  const audioKeys: string[] = [];

  if (eventType === 'point') {
    let blueScore = '';
    let redScore = '';

    if (state.isMiniGameActive || state.isTieBreak) {
      blueScore = state.leftPointsIndex.toString();
      redScore = state.rightPointsIndex.toString();
      text = `${blueScore} - ${redScore}`;
      audioKeys.push(blueScore, redScore);
    } else {
      const l = state.leftPointsIndex;
      const r = state.rightPointsIndex;
      if (l >= 3 && r >= 3) {
        if (l === r) {
          if (state.scoreMode === 'star') {
            const deuceNum = state.deuceCount + 1;
            text = deuceNum === 3 ? t.starPt : `${t.deuce} ${deuceNum}`;
            audioKeys.push('deuce');
          } else if (state.scoreMode === 'golden') {
            text = t.goldenPt;
            audioKeys.push('deuce');
          } else {
            text = t.deuce;
            audioKeys.push('deuce');
          }
        } else if (l === 4) {
          text =
            state.scoreMode === 'star'
              ? `${t.advantage} ${state.deuceCount + 1} ${blueLabel}`
              : `${t.advantage} ${blueLabel}`;
          audioKeys.push('adv_blue');
        } else if (r === 4) {
          text =
            state.scoreMode === 'star'
              ? `${t.advantage} ${state.deuceCount + 1} ${redLabel}`
              : `${t.advantage} ${redLabel}`;
          audioKeys.push('adv_red');
        }
      } else {
        const getPointLabel = (idx: number): { t: string; k: string } => {
          if (idx === 0) return { t: t.love, k: '00' };
          if (idx === 1) return { t: '15', k: '15' };
          if (idx === 2) return { t: '30', k: '30' };
          if (idx === 3) return { t: '40', k: '40' };
          return { t: '', k: '' };
        };
        const lData = getPointLabel(l);
        const rData = getPointLabel(r);

        const serverColor = state.servingTeam === 'blue' ? blueLabel : redLabel;
        const receiverColor = state.servingTeam === 'blue' ? redLabel : blueLabel;
        const serverScoreText = state.servingTeam === 'blue' ? lData.t : rData.t;
        const receiverScoreText = state.servingTeam === 'blue' ? rData.t : lData.t;

        const serverScoreKey = state.servingTeam === 'blue' ? lData.k : rData.k;
        const receiverScoreKey = state.servingTeam === 'blue' ? rData.k : lData.k;

        text = `${serverColor} ${serverScoreText} ${t.to} ${receiverColor} ${receiverScoreText}`;
        if (l === r) text = `${serverScoreText} ${t.all}`;

        audioKeys.push(serverScoreKey, receiverScoreKey);
      }
    }

    const pStatus = getPointStatus(state);
    if (pStatus.type) {
      pointStatusForCallback = pStatus.type;
      const teamLabelStatus = pStatus.team === 'blue' ? blueLabel : redLabel;
      let pointPhrase = '';

      if (pStatus.type === 'match') {
        pointPhrase = language === 'tr' ? `${teamLabelStatus} ${t.matchPoint}` : `${t.matchPoint} ${teamLabelStatus}`;
        audioKeys.push('match_point');
      } else if (pStatus.type === 'set') {
        pointPhrase = language === 'tr' ? `${teamLabelStatus} ${t.setPoint}` : `${t.setPoint} ${teamLabelStatus}`;
        audioKeys.push('set_point');
      } else if (pStatus.type === 'game') {
        pointPhrase = language === 'tr' ? `${teamLabelStatus} ${t.gamePoint}` : `${t.gamePoint} ${teamLabelStatus}`;
        audioKeys.push('game');
      }

      text = text + '. ' + pointPhrase;
    }
  } else if (eventType === 'game') {
    const { leftGames, rightGames, isTieBreak } = extra || {};
    const teamLabel = teamName === 'Blue' ? blueLabel : redLabel;
    audioKeys.push('game');

    let baseText = '';
    if (stateBeforePoint) {
      const beforeStatus = getPointStatus(stateBeforePoint);
      if (beforeStatus.type === 'set') {
        const setPointLabel = beforeStatus.team === 'blue' ? blueLabel : redLabel;
        baseText =
          language === 'tr' ? `${setPointLabel} ${t.setPoint}. ` : `${t.setPoint} ${setPointLabel}. `;
      }
    }
    if (isTieBreak) {
      baseText += `${t.tieBreak}! ${t.gamesNow} ${leftGames} ${t.to} ${rightGames}.`;
    } else {
      baseText += `${t.game} ${teamLabel} ${t.team}. ${t.gamesNow} ${leftGames} ${t.to} ${rightGames}.`;
    }

    const totalGamesPlayed = state.totalGamesPlayed || 0;
    const isSingles = state.matchType === 'singles';
    const sequence = isSingles
      ? state.startingServingTeam === 'red'
        ? [
            { name: state.players.red1, teamName: redLabel },
            { name: state.players.blue1, teamName: blueLabel },
          ]
        : [
            { name: state.players.blue1, teamName: blueLabel },
            { name: state.players.red1, teamName: redLabel },
          ]
      : state.startingServingTeam === 'red'
        ? [
            { name: state.players.red1, teamName: redLabel },
            { name: state.players.blue1, teamName: blueLabel },
            { name: state.players.red2, teamName: redLabel },
            { name: state.players.blue2, teamName: blueLabel },
          ]
        : [
            { name: state.players.blue1, teamName: blueLabel },
            { name: state.players.red1, teamName: redLabel },
            { name: state.players.blue2, teamName: blueLabel },
            { name: state.players.red2, teamName: redLabel },
          ];

    const nextServerData = sequence[totalGamesPlayed % sequence.length];
    const nextServer = nextServerData.name;
    const serverTeam = nextServerData.teamName;
    const serverDisplayName = getPlayerDisplayName ? getPlayerDisplayName(nextServer) : nextServer;

    switch (language) {
      case 'tr':
        serverAnnouncement = `${serverTeam} takımından servis atacak oyuncu, ${serverDisplayName}`;
        break;
      case 'es':
        serverAnnouncement = `Turno de saque para ${serverDisplayName} del equipo ${serverTeam}`;
        break;
      default:
        serverAnnouncement = `It's ${serverDisplayName}'s turn to serve for the ${serverTeam} team`;
        break;
    }

    text = baseText;
  } else if (eventType === 'set') {
    const { leftSets, rightSets } = extra || {};
    const teamLabel = teamName === 'Blue' ? blueLabel : redLabel;
    text = `${t.set} ${teamLabel} ${t.team}. ${t.setsNow} ${leftSets} ${t.to} ${rightSets}.`;
    audioKeys.push('set');
  } else if (eventType === 'match') {
    const teamLabel = teamName === 'Blue' ? blueLabel : redLabel;
    text = `${t.matchWonBy} ${teamLabel} ${t.team}!`;
    audioKeys.push('win');
  }

  if (isFunnyMode && text) {
    const category = getFunnyCategory(state, teamName, 0);
    const funnyLine = getRandomPhrase(category, language);
    if (funnyLine) {
      text = `${funnyLine}. ${text}`;
    }
  }

  if (text) {
    let fullText = text;
    if (swap) {
      fullText += '. ' + t.swapSides + '.';
      audioKeys.push('swap');
      if (serverAnnouncement) {
        fullText += ' ' + serverAnnouncement + '.';
      }
    } else {
      if (serverAnnouncement) {
        fullText += ' ' + serverAnnouncement + '.';
      }
    }

    if (language === 'tr') {
      fullText = fullText.replace(/(\d+)\./g, '$1,');
    }
    void smartAnnounce(audioKeys, fullText, t.speechCode, language, isFunnyMode);

    if (pointStatusForCallback && onPointStatusAnnounced) {
      onPointStatusAnnounced(pointStatusForCallback);
    }
  }
}

export function announceUndo(
  state: MatchGameState,
  isMuted: boolean,
  language = 'en',
  getTeamLabel: ((side: 'blue' | 'red') => string) | null = null
): void {
  if (isMuted) return;
  const t = (matchScreenI18n[language as keyof typeof matchScreenI18n] || matchScreenI18n.en) as MatchScreenStrings;
  const blueLabel = getTeamLabel ? getTeamLabel('blue') : t.blue;
  const redLabel = getTeamLabel ? getTeamLabel('red') : t.red;
  const bluePoint = POINTS[state.leftPointsIndex];
  const redPoint = POINTS[state.rightPointsIndex];
  const text = `${t.scoreUndone} ${state.leftSets} ${t.to} ${state.rightSets}. ${t.gamesNow} ${state.leftGames} ${t.to} ${state.rightGames}. ${t.score}: ${blueLabel} ${bluePoint}. ${redLabel} ${redPoint}.`;
  const audioKeys = ['undo'];
  let finalText = text;
  if (language === 'tr') {
    finalText = finalText.replace(/(\d+)\./g, '$1,');
  }
  void smartAnnounce(audioKeys, finalText, t.speechCode, language, false);
}
