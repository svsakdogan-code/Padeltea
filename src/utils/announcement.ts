import * as Speech from 'expo-speech';
import { funnyPhrases } from './funnyPhrases';
import { getPointStatus } from './matchLogic';
import { matchScreenI18n } from '../i18n/matchScreen';
import { DEFAULT_FUNNY_LANG } from '../constants/matchConstants';

let speechToken = 0;
export const smartSpeak = async (fullText: string, speechCode: string, langCode: string) => {
  speechToken++;
  const currentToken = speechToken;
  Speech.stop();

  const rate = langCode === 'tr' ? 1.05 : 0.90;
  const sentences = fullText.match(/[^.!?]+[.!?]*/g) || [fullText];

  for (let i = 0; i < sentences.length; i++) {
    if (speechToken !== currentToken) break;
    const sentence = sentences[i].trim();
    if (!sentence) continue;

    await new Promise((resolve) => {
      Speech.speak(sentence, {
        language: speechCode,
        pitch: 1.15,
        rate: rate,
        onDone: () => resolve(undefined),
        onError: () => resolve(undefined)
      });
    });

    if (speechToken !== currentToken) break;

    if (i < sentences.length - 1) {
      await new Promise(res => setTimeout(res, 700));
    }
  }
};

export const smartAnnounce = async (_audioKeys: string[], fullText: string, speechCode: string, langCode: string, _isFunnyMode?: boolean) => {
  return smartSpeak(fullText, speechCode, langCode);
};

export function getRandomPhrase(category: string, language: string = DEFAULT_FUNNY_LANG) {
  const lang = funnyPhrases[language] ? language : DEFAULT_FUNNY_LANG;
  const byCategory = (funnyPhrases as any)[lang];
  if (!byCategory) return '';

  let arr = byCategory[category];
  if (!arr || arr.length === 0) arr = byCategory.random;
  if (!arr || arr.length === 0) {
    arr = [];
    Object.values(byCategory).forEach(val => { if (Array.isArray(val)) arr = arr.concat(val); });
  }
  return arr && arr.length > 0 ? arr[Math.floor(Math.random() * arr.length)] : '';
}

export function getFunnyCategory(state: any, teamName: string, lastPointRallyCount: number) {
  const l = state.leftPointsIndex;
  const r = state.rightPointsIndex;
  const lGames = state.leftGames;
  const rGames = state.rightGames;

  if (lastPointRallyCount > 10) return 'longRally';
  if (state.isTieBreak || (l >= 3 && r >= 3)) return 'comeback';
  if (Math.abs(l - r) >= 3 || Math.abs(lGames - rGames) >= 3) return teamName === 'Blue' ? 'blueDominating' : 'redDominating';
  if (l === r && l !== 0) return 'tie';
  return 'random';
}

export function announceScore(
  state: any,
  eventType: string,
  teamName: string,
  isMuted: boolean,
  extra: any = null,
  isFunnyMode: boolean = false,
  language: string = 'en',
  swap: boolean = false,
  getTeamLabel?: (side: string) => string,
  stateBeforePoint: any = null,
  onPointStatusAnnounced?: (status: string) => void,
  getPlayerDisplayName?: (name: string) => string
) {
  if (isMuted) return;
  const t = (matchScreenI18n as any)[language] || matchScreenI18n.en;
  const blueLabel = getTeamLabel ? getTeamLabel('blue') : t.blue;
  const redLabel = getTeamLabel ? getTeamLabel('red') : t.red;
  let text = '';
  let serverAnnouncement = '';
  let pointStatusForCallback = null;
  let audioKeys: string[] = [];

  if (eventType === 'point') {
    if (state.isMiniGameActive || state.isTieBreak) {
      const blueScore = state.leftPointsIndex.toString();
      const redScore = state.rightPointsIndex.toString();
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
          text = state.scoreMode === 'star' ? `${t.advantage} ${state.deuceCount + 1} ${blueLabel}` : `${t.advantage} ${blueLabel}`;
          audioKeys.push('adv_blue');
        } else if (r === 4) {
          text = state.scoreMode === 'star' ? `${t.advantage} ${state.deuceCount + 1} ${redLabel}` : `${t.advantage} ${redLabel}`;
          audioKeys.push('adv_red');
        }
      } else {
        const getPointLabel = (idx: number) => {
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

        text = `${serverColor} ${serverScoreText} ${t.to} ${receiverColor} ${receiverScoreText}`;
        if (l === r) text = `${serverScoreText} ${t.all}`;

        audioKeys.push(state.servingTeam === 'blue' ? lData.k : rData.k, state.servingTeam === 'blue' ? rData.k : lData.k);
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
        baseText = (language === 'tr' ? `${setPointLabel} ${t.setPoint}. ` : `${t.setPoint} ${setPointLabel}. `);
      }
    }
    if (isTieBreak) {
      baseText += `${t.tieBreak}! ${t.gamesNow} ${leftGames} ${t.to} ${rightGames}.`;
    } else {
      baseText += `${t.game} ${teamLabel} ${t.team}. ${t.gamesNow} ${leftGames} ${t.to} ${rightGames}.`;
    }

    const totalGamesPlayed = state.totalGamesPlayed || 0;
    const sequence = state.startingServingTeam === 'red'
      ? [ { name: state.players.red1, teamName: redLabel }, { name: state.players.blue1, teamName: blueLabel }, { name: state.players.red2, teamName: redLabel }, { name: state.players.blue2, teamName: blueLabel } ]
      : [ { name: state.players.blue1, teamName: blueLabel }, { name: state.players.red1, teamName: redLabel }, { name: state.players.blue2, teamName: blueLabel }, { name: state.players.red2, teamName: redLabel } ];

    const nextServerData = sequence[totalGamesPlayed % 4];
    const nextServer = nextServerData.name;
    const serverTeam = nextServerData.teamName;
    const serverDisplayName = getPlayerDisplayName ? getPlayerDisplayName(nextServer) : nextServer;

    switch (language) {
      case 'tr': serverAnnouncement = `${serverTeam} takımından servis atacak oyuncu, ${serverDisplayName}`; break;
      case 'es': serverAnnouncement = `Turno de saque para ${serverDisplayName} del equipo ${serverTeam}`; break;
      default: serverAnnouncement = `It's ${serverDisplayName}'s turn to serve for the ${serverTeam} team`; break;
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
    let category = getFunnyCategory(state, teamName, 0);
    const funnyLine = getRandomPhrase(category, language);
    if (funnyLine) {
      text = `${funnyLine}. ${text}`;
    }
  }

  if (text) {
    let fullText = text;
    if (swap) {
      fullText += ". " + t.swapSides + ".";
      audioKeys.push('swap');
      if (serverAnnouncement) {
        fullText += " " + serverAnnouncement + ".";
      }
    } else {
      if (serverAnnouncement) {
        fullText += " " + serverAnnouncement + ".";
      }
    }

    if (language === 'tr') {
      fullText = fullText.replace(/(\d+)\./g, '$1,');
    }
    smartAnnounce(audioKeys, fullText, t.speechCode, language, isFunnyMode);

    if (pointStatusForCallback && onPointStatusAnnounced) {
      onPointStatusAnnounced(pointStatusForCallback);
    }
  }
}

export function announceUndo(state: any, isMuted: boolean, language: string = 'en', getTeamLabel?: (side: string) => string) {
  if (isMuted) return;
  const t = (matchScreenI18n as any)[language] || matchScreenI18n.en;
  const blueLabel = getTeamLabel ? getTeamLabel('blue') : t.blue;
  const redLabel = getTeamLabel ? getTeamLabel('red') : t.red;

  const POINTS = ['0', '15', '30', '40', 'AD', 'DC'];
  const bluePoint = POINTS[state.leftPointsIndex];
  const redPoint = POINTS[state.rightPointsIndex];

  const text = `${t.scoreUndone} ${state.leftSets} ${t.to} ${state.rightSets}. ${t.gamesNow} ${state.leftGames} ${t.to} ${state.rightGames}. ${t.score}: ${blueLabel} ${bluePoint}. ${redLabel} ${redPoint}.`;
  const audioKeys = ['undo'];
  let finalText = text;
  if (language === 'tr') {
    finalText = finalText.replace(/(\d+)\./g, '$1,');
  }
  smartAnnounce(audioKeys, finalText, t.speechCode, language, false);
}
