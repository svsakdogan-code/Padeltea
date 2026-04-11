// @ts-nocheck — Large scoreboard screen: strict RN/Expo typings (Image styles, AudioMode, etc.) deferred; core logic lives in utils/.
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  useWindowDimensions,
  Animated,
  Modal,
  Switch,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
// @ts-expect-error — expo vector types
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Haptics from 'expo-haptics';
import Constants from 'expo-constants';
import { createAudioPlayer, type AudioStatus } from 'expo-audio';
import {
  disposeAudioPlayer,
  setMatchPlaybackAudioMode,
  playSoundEffect,
  type ManagedAudioPlayer,
} from '../utils/expoAudioHelpers';
import ConfettiCannon from 'react-native-confetti-cannon';
import { useKeepAwake } from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { doc, setDoc, onSnapshot, getDoc, collection, addDoc, updateDoc } from 'firebase/firestore';
import { ref, onValue, update, set, remove } from 'firebase/database';
import { auth, db, rtdb } from '../services/firebase';
import { UserProfile, MatchData } from '../types';
import MatchIntro from '../components/MatchIntro';
import UserDetailModal from '../components/UserDetailModal';
import LanguageFlagPicker from '../components/LanguageFlagPicker';
import { useTheme, useThemeToggle } from '../context/ThemeContext';
import { useSportMode } from '../context/SportModeContext';
import { useAppThemeColors } from '../theme/useAppThemeColors';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { mergeAllUserMatchSettings } from '../utils/matchUserSettings';


import {
  PAST_MATCHES_KEY,
  SCORE_MODES,
  DEFAULT_PLAYER_NAMES,
  FIREWORKS_CANNON_COUNT,
  FIREWORKS_INTERVAL_MS,
  DEFAULT_SCOREBOARD_BG,
  SCOREBOARD_BG_COLORS,
  DEFAULT_SWAP_SIDE_GAMES,
  DEFAULT_GAMES_TO_WIN_SET,
  DUMMY_AVATAR,
  REMOTE_ONE_BTN_IMG,
  REMOTE_TWO_BTN_IMG,
  REMOTE_MULTI_BTN_IMG,
  type SetupPlayerNames,
  MATCH_TYPES,
  type MatchType,
} from '../constants/matchConstants';
import { COUNTRIES } from '../constants/countries';
import { matchScreenI18n } from '../i18n/matchScreen';
import {
  deriveMatchStatus,
  generateNewMatchId,
  isSameStoredMatch,
  getMatchFirestoreDocId,
  getInitialState,
  isMatchStatePristineForUserDefaults,
  handleScore,
  undo,
  formatTime,
  formatDate,
  getScoreDisplay,
  getPointStatus,
  type MatchGameState,
} from '../utils/matchLogic';
import { buildCompletedMatchRankingFirestoreDoc } from '../utils/completedMatchRankingPayload';
import { announceScore, announceUndo, smartSpeak } from '../utils/announcement';
import ScoreBar from '../components/ScoreBar';
import MatchSetupLandscape from '../components/MatchSetupLandscape';
import MatchDetailsPanel from '../components/MatchDetailsPanel';

async function mergePastMatchesIntoStorage(updater: (prev: unknown[]) => unknown[]): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(PAST_MATCHES_KEY);
    const prev = stored ? JSON.parse(stored) : [];
    const arr = Array.isArray(prev) ? prev : [];
    const next = updater(arr).slice(0, 20);
    await AsyncStorage.setItem(PAST_MATCHES_KEY, JSON.stringify(next));
  } catch (e) {
    console.log('mergePastMatchesIntoStorage', e);
  }
}

const EXPO_EXECUTION_ENV = Constants.executionEnvironment ?? Constants.default?.executionEnvironment;
const IS_EXPO_GO = EXPO_EXECUTION_ENV === 'storeClient';

let VolumeManager: { showNativeVolumeUI?: (o: { enabled: boolean }) => void; setVolume?: (v: number) => void; addVolumeListener?: (cb: (r: { volume: number }) => void) => { remove: () => void } } | null = null;
if (!IS_EXPO_GO) {
  try {
    VolumeManager = require('react-native-volume-manager').VolumeManager;
  } catch (e) {
    console.log('VolumeManager yüklenemedi:', e);
  }
}

// ----------------------------------------------------------------------
// ANA BİLEŞEN (APP) BAŞLANGICI
// ----------------------------------------------------------------------

export default function MatchScreen({ navigation, route }: { navigation: any; route: any }) {
  useKeepAwake();
  const isFocused = useIsFocused();

  const { mode = 'offline', roomId = null } = (route?.params || {}) as {
    mode?: string;
    roomId?: string | null;
    matchData?: MatchData & Record<string, any>;
  };

  // --- 1. TÜM STATELER (Değişkenler) ---
  const [state, setState] = useState<MatchGameState>(getInitialState);
  const [setupPlayers, setSetupPlayers] = useState<SetupPlayerNames>(DEFAULT_PLAYER_NAMES);
  const [matchType, setMatchType] = useState<MatchType>(MATCH_TYPES.DOUBLES);
  const [setupServingTeam, setSetupServingTeam] = useState<'blue' | 'red'>('blue');
  const [menuVisible, setMenuVisible] = useState<boolean>(mode !== 'viewer'); 
  const [modalTab, setModalTab] = useState<string>('menu');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFunnyMode, setIsFunnyMode] = useState<boolean>(false);
  const [language, setLanguage] = useState<string>('en'); 
  const [isRemoteEnabled, setIsRemoteEnabled] = useState<boolean>(true);
  const [remoteControllerType, setRemoteControllerType] = useState<string>('multiButton');
  const [tempIsRemoteEnabled, setTempIsRemoteEnabled] = useState<boolean>(true);
  const [tempRemoteControllerType, setTempRemoteControllerType] = useState<string>('multiButton');
  const [customTeamNameBlue, setCustomTeamNameBlue] = useState<string>('');
  const [customTeamNameRed, setCustomTeamNameRed] = useState<string>('');
  const [scoreboardBackgroundColor, setScoreboardBackgroundColor] = useState<string>(DEFAULT_SCOREBOARD_BG);
  const [swapSideGames, setSwapSideGames] = useState<number[]>(DEFAULT_SWAP_SIDE_GAMES);
  const [gamesToWinSet, setGamesToWinSet] = useState<number>(DEFAULT_GAMES_TO_WIN_SET);
  const [isMiniGameActive, setIsMiniGameActive] = useState<boolean>(false);
  const [miniGameCount, setMiniGameCount] = useState<number>(2);
  const [miniGamePointsToWin, setMiniGamePointsToWin] = useState<number>(7);

  // OYUNCU HAVUZU (PLAYER POOL VE ARKADAŞLAR)
  const [savedPlayersList, setSavedPlayersList] = useState<any[]>([]);
  const [friendsList, setFriendsList] = useState<any[]>([]); // YENİ: Firebase'den gelecek arkadaş isimleri
  const [sentInvites, setSentInvites] = useState<any[]>([]);
  const [shareMatchDetailUser, setShareMatchDetailUser] = useState<any>(null);
  const [activeViewers, setActiveViewers] = useState<any[]>([]);
  const [myUsername, setMyUsername] = useState<string>(auth.currentUser?.displayName || '');
  const [myProfile, setMyProfile] = useState<
    Partial<UserProfile> & { age?: string; settings?: any; avatarUrl?: string; gender?: string; aiAvatarUrl?: string | null }
  >({ age: '', country: 'TR', aiAvatarUrl: null, padelLevel: undefined, settings: null });
  // YENİ: TV Intro Ekranı Stateleri
  const [showIntro, setShowIntro] = useState<boolean>(false);

  useEffect(() => {
    setMatchPlaybackAudioMode({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      duckOthers: true,
    }).catch(() => {});
  }, []);

  // --- 2. TÜM REFERANSLAR (Refs) ---
  const hasAnnouncedMatch = useRef<boolean>(false);
  const soundRef = useRef<ManagedAudioPlayer | null>(null);
  const tensionSoundRef = useRef<ManagedAudioPlayer | null>(null);
  const tensionSoundLimitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blueBlinkAnim = useRef(new Animated.Value(1)).current;
  const redBlinkAnim = useRef(new Animated.Value(1)).current;

  const lastVolume = useRef<number>(0.7);
  const ignoreNextVolumeChange = useRef<boolean>(true);
  const personalizationSnapshotRef = useRef<any>(null);
  const touchStartData = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  /** Skor geri al: bu süre (ms) dolunca parmak hâlâ ekrandayken undo tetiklenir (bırakmayı beklemez). */
  const UNDO_HOLD_MS = 400;
  const undoHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoHoldDidFireRef = useRef(false);
  const hiddenInputRef = useRef<TextInput | null>(null);
  const lastHardwareKeyTime = useRef<number>(0);
  const volDownStartTime = useRef<number>(0);
  const lastVolActionTime = useRef<number>(0);
  const oneBtnState = useRef<{ startTime: number; lastEventTime: number; actionTriggered: string }>({ startTime: 0, lastEventTime: 0, actionTriggered: 'none' });
  const oneBtnReleaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAnnouncedTimestamp = useRef<number>(0);
  const setupFromOngoingMatchRef = useRef<boolean>(false);
  const stateRef = useRef<MatchGameState>(state);
  stateRef.current = state;
  const recAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (roomId == null || String(roomId).trim() === '') return;
    setState((prev) => {
      if (prev.matchId) return prev;
      return { ...prev, matchId: String(roomId).trim() };
    });
  }, [roomId]);

  useEffect(() => {
    return () => {
      if (undoHoldTimerRef.current) {
        clearTimeout(undoHoldTimerRef.current);
        undoHoldTimerRef.current = null;
      }
    };
  }, []);

  // --- 3. YARDIMCI SABİTLER ---
  const sportMode = useSportMode();

  useEffect(() => {
    if (sportMode === 'padel') {
      setMatchType(MATCH_TYPES.DOUBLES);
    }
  }, [sportMode]);

  useEffect(() => {
    if (matchType !== MATCH_TYPES.SINGLES) return;
    setSetupPlayers((prev) => ({ ...prev, blue2: '', red2: '' }));
  }, [matchType]);

  const t = matchScreenI18n[language] || matchScreenI18n.en;
  const theme = useTheme();
  const toggleTheme = useThemeToggle();
  const menuColors = useAppThemeColors();

  /** Sport-aware scoreboard neon + confetti (Phase 5). */
  const scoreChrome = useMemo(
    () => ({
      blueGlow: {
        color: menuColors.teamBlue,
        textShadowColor: menuColors.teamBlue,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 20,
      },
      blueBorder: {
        color: menuColors.teamBlue,
        textShadowColor: menuColors.teamBlue,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 2,
        transform: [{ scale: 1.05 }],
      },
      blueOuter: {
        color: menuColors.teamBlueDeep,
        textShadowColor: menuColors.teamBlueDeep,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 2,
        transform: [{ scale: 1.09 }],
      },
      redGlow: {
        color: menuColors.teamRed,
        textShadowColor: menuColors.teamRed,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 20,
      },
      redBorder: {
        color: menuColors.teamRed,
        textShadowColor: menuColors.teamRed,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 2,
        transform: [{ scale: 1.05 }],
      },
      redOuter: {
        color: menuColors.teamRedDeep,
        textShadowColor: menuColors.teamRedDeep,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 2,
        transform: [{ scale: 1.09 }],
      },
      fireworksColors: [
        menuColors.teamBlue,
        menuColors.teamRed,
        menuColors.accent,
        menuColors.primary,
        '#ffffff',
        menuColors.success,
      ],
    }),
    [menuColors],
  );

  /** Açık tema + varsayılan siyah skor tahtası: skor alanı lobideki gibi açık arka plana döner */
  const matchRootBackgroundColor = React.useMemo(() => {
    if (theme !== 'light') return scoreboardBackgroundColor;
    const c = (scoreboardBackgroundColor || '').toLowerCase();
    if (c === '#000000' || c === '#000' || c === '#0a0a0a') return menuColors.bg;
    return scoreboardBackgroundColor;
  }, [theme, scoreboardBackgroundColor, menuColors.bg]);
  const { height, width } = useWindowDimensions();
  const isPortrait = height > width;
  const scoreFontSize = height * 0.6;
  const fireworksOrigins = [ { x: -10, y: height * 0.3 }, { x: width, y: height * 0.3 }, { x: width / 2, y: 0 } ];
  const currentStatus = getPointStatus(state);
  const matchWinner = state.matchWinner;
  const leftPoint = getScoreDisplay(state.leftPointsIndex, state.isTieBreak, state.scoreMode, state.isMiniGameActive);
  const rightPoint = getScoreDisplay(state.rightPointsIndex, state.isTieBreak, state.scoreMode, state.isMiniGameActive);

  const completedSetsSummary = React.useMemo(() => {
    const sets: { setIndex: number; leftGames: number; rightGames: number }[] = [];
    const pl = state.pointLog;
    if (!pl || pl.length === 0) return sets;
    pl.forEach((entry, idx) => {
      const nextEntry = pl[idx + 1] || state;
      if (nextEntry.leftSets !== entry.leftSets || nextEntry.rightSets !== entry.rightSets) {
        sets.push({
          setIndex: sets.length + 1,
          leftGames: entry.leftGames + (entry.side === 'blue' ? 1 : 0),
          rightGames: entry.rightGames + (entry.side === 'red' ? 1 : 0),
        });
      }
    });
    return sets;
  }, [state.pointLog, state.leftSets, state.rightSets, state.leftGames, state.rightGames]);

  const lastAppliedMatchStartRef = useRef<number | null>(null);
  const matchHydratedFromRouteRef = useRef<boolean>(false);
  const matchUserDefaultsRef = useRef<any>(mergeAllUserMatchSettings(null));
  useFocusEffect(
    useCallback(() => {
      return () => {
        lastAppliedMatchStartRef.current = null;
        matchHydratedFromRouteRef.current = false;
      };
    }, [])
  );
  useEffect(() => {
    const md = route?.params?.matchData;
    if (!md || md.startTime == null) return;
    if (lastAppliedMatchStartRef.current === md.startTime) return;
    lastAppliedMatchStartRef.current = md.startTime;
    matchHydratedFromRouteRef.current = true;
    const rid = route?.params?.roomId;
    const resolvedId =
      (md.matchId != null && String(md.matchId).trim() !== '' && String(md.matchId).trim()) ||
      (md.id != null && String(md.id).trim() !== '' && String(md.id).trim()) ||
      (rid != null && String(rid).trim() !== '' && String(rid).trim()) ||
      String(md.startTime);
    setState({
      ...md,
      isMatchActive: true,
      matchSetupComplete: true,
      matchId: resolvedId,
      lastUpdatedAt: md.lastUpdatedAt ?? Date.now(),
      matchType: md.matchType === 'singles' ? 'singles' : 'doubles',
      sportMode: md.sportMode === 'tennis' ? 'tennis' : 'padel',
      status: deriveMatchStatus({ ...md, isMatchActive: true, matchSetupComplete: true, matchId: resolvedId }),
    });
    setMatchType(md.matchType === 'singles' ? MATCH_TYPES.SINGLES : MATCH_TYPES.DOUBLES);
    setMenuVisible(false);
    navigation.setParams({ matchData: undefined });
  }, [route?.params?.matchData, route?.params?.roomId, navigation]);

  const getCurrentServerName = () => {
    const { startingServingTeam, players, totalGamesPlayed, matchType: mt } = state;
    const games = totalGamesPlayed || 0;
    const isSingles = mt === 'singles';
    const sequence = isSingles
      ? startingServingTeam === 'red'
        ? [players.red1, players.blue1]
        : [players.blue1, players.red1]
      : startingServingTeam === 'red'
        ? [players.red1, players.blue1, players.red2, players.blue2]
        : [players.blue1, players.red1, players.blue2, players.red2];
    return sequence[games % sequence.length];
  };
  
  const getDisplayTeamName = useCallback((side) => (side === 'blue' ? (customTeamNameBlue.trim() || t.blue) : (customTeamNameRed.trim() || t.red)), [customTeamNameBlue, customTeamNameRed, t]);
  const isLightScoreboardBg = scoreboardBackgroundColor === '#ffffff';
  const isLightMatchChrome =
    isLightScoreboardBg || (theme === 'light' && matchRootBackgroundColor === menuColors.bg);
  const scoreForegroundColor = isLightMatchChrome ? '#000000' : undefined;
  
  const getServerIndicatorPosition = () => {
    const { servingTeam, serveCourtPosition, isCourtSwapped } = state;
    const right = serveCourtPosition === 'right';
    if (servingTeam === 'blue') {
      if (!isCourtSwapped) return right ? 'bottomLeft' : 'topLeft';
      return right ? 'topRight' : 'bottomRight';
    }
    if (!isCourtSwapped) return right ? 'topRight' : 'bottomRight';
    return right ? 'bottomLeft' : 'topLeft';
  };

  const stopTensionSound = useCallback(() => {
    if (tensionSoundLimitTimerRef.current) {
      clearTimeout(tensionSoundLimitTimerRef.current);
      tensionSoundLimitTimerRef.current = null;
    }
    disposeAudioPlayer(tensionSoundRef.current);
    tensionSoundRef.current = null;
  }, []);

  const playTensionSound = useCallback(async (type) => {
    if (isMuted) return;
    stopTensionSound();
    const asset = type === 'game' ? require('../../assets/hb.mp3') : type === 'set' ? require('../../assets/settansion.mp3') : require('../../assets/hightension.mp3');
    try {
      const player = createAudioPlayer(asset, { keepAudioSessionActive: true });
      tensionSoundRef.current = player;
      player.loop = true;
      player.play();
      if (tensionSoundLimitTimerRef.current) clearTimeout(tensionSoundLimitTimerRef.current);
      tensionSoundLimitTimerRef.current = setTimeout(() => {
        tensionSoundLimitTimerRef.current = null;
        stopTensionSound();
      }, 60000);
    } catch (e) {
      console.warn('Tension ses çalınamadı:', e);
      tensionSoundRef.current = null;
    }
  }, [isMuted, stopTensionSound]);


  // --- 4. TIKLAMA VE İŞLEM FONKSİYONLARI ---
  const handleLeftPress = useCallback(() => {
    if (
      !isFocused ||
      menuVisible ||
      showIntro ||
      (!state.matchSetupComplete && mode !== 'viewer') ||
      !!shareMatchDetailUser
    ) return;
    if (mode === 'viewer') return;
    if (!state.isMatchActive) return;
    stopTensionSound();
    
    setState((prevState) => {
      if (prevState.matchWinner) return prevState;
      const result = handleScore(prevState, 'blue');
      if (result.state === prevState) return prevState;
      
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      
      const newState = { ...result.state };
      if (result.announcement) {
        const ann = result.announcement;
        const extra = ann.leftGames != null ? { leftGames: ann.leftGames, rightGames: ann.rightGames, isTieBreak: ann.isTieBreak || false } : ann.leftSets != null ? { leftSets: ann.leftSets, rightSets: ann.rightSets } : null;
        announceScore(newState, ann.eventType, ann.teamName, isMuted, extra, isFunnyMode, language, ann.swap, getDisplayTeamName, prevState, playTensionSound, getPlayerDisplayName);
        
        newState.lastAnnouncement = {
          eventType: ann.eventType || 'point',
          teamName: ann.teamName || null,
          extra: extra || null,
          swap: ann.swap || false,
          timestamp: Date.now()
        };
      }
      return newState;
    });
  }, [isFocused, menuVisible, showIntro, state.matchSetupComplete, state.isMatchActive, shareMatchDetailUser, isMuted, isFunnyMode, language, getDisplayTeamName, stopTensionSound, playTensionSound, mode]);

  const handleUndo = useCallback(() => {
    if (mode === 'viewer') return;
    if (!state.isMatchActive) return;
    stopTensionSound();
    setState((prevState) => {
      if (prevState.history.length === 0) return prevState;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      const nextState = undo(prevState);
      announceUndo(nextState, isMuted, language, getDisplayTeamName);
      nextState.lastAnnouncement = { eventType: 'undo', timestamp: Date.now() };
      return nextState;
    });
  }, [state.isMatchActive, isMuted, language, getDisplayTeamName, stopTensionSound, mode]);

  const handleTwoButtonPatternUndo = useCallback(() => {
    if (mode === 'viewer') return;
    if (!state.isMatchActive) return;
    stopTensionSound();
    setState((prevState) => {
      if (prevState.history.length === 0) return prevState;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      let next = prevState;
      if (next.history.length >= 1) next = undo(next);
      if (next.history.length >= 1) next = undo(next);
      announceUndo(next, isMuted, language, getDisplayTeamName);
      return { ...next, lastAnnouncement: { eventType: 'undo', timestamp: Date.now() } };
    });
  }, [state.isMatchActive, isMuted, language, getDisplayTeamName, stopTensionSound, mode]);

  const handleLeftLongPress = useCallback(() => {
    handleUndo();
  }, [handleUndo]);

  const handleRightPress = useCallback(() => {
    if (
      !isFocused ||
      menuVisible ||
      showIntro ||
      (!state.matchSetupComplete && mode !== 'viewer') ||
      !!shareMatchDetailUser
    ) return;
    if (mode === 'viewer') return;
    if (!state.isMatchActive) return;
    stopTensionSound();
    setState((prevState) => {
      if (prevState.matchWinner) return prevState;
      const result = handleScore(prevState, 'red');
      if (result.state === prevState) return prevState;
      
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const newState = { ...result.state };
      if (result.announcement) {
        const ann = result.announcement;
        const extra = ann.leftGames != null ? { leftGames: ann.leftGames, rightGames: ann.rightGames, isTieBreak: ann.isTieBreak || false } : ann.leftSets != null ? { leftSets: ann.leftSets, rightSets: ann.rightSets } : null;
        announceScore(newState, ann.eventType, ann.teamName, isMuted, extra, isFunnyMode, language, ann.swap, getDisplayTeamName, prevState, playTensionSound, getPlayerDisplayName);
        
        newState.lastAnnouncement = {
          eventType: ann.eventType || 'point',
          teamName: ann.teamName || null,
          extra: extra || null,
          swap: ann.swap || false,
          timestamp: Date.now()
        };
      }
      return newState;
    });
  }, [isFocused, menuVisible, showIntro, state.matchSetupComplete, state.isMatchActive, shareMatchDetailUser, isMuted, isFunnyMode, language, getDisplayTeamName, stopTensionSound, playTensionSound, mode]);

  const handleRightLongPress = useCallback(() => {
    handleUndo();
  }, [handleUndo]);

  const handleDiscardRemoteSettings = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setModalTab('menu');
  }, []);

  const handleSaveRemoteSettings = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsRemoteEnabled(tempIsRemoteEnabled);
    setRemoteControllerType(tempRemoteControllerType);
    setModalTab('menu');
  }, [tempIsRemoteEnabled, tempRemoteControllerType]);

  const clearUndoHoldTimer = useCallback(() => {
    if (undoHoldTimerRef.current) {
      clearTimeout(undoHoldTimerRef.current);
      undoHoldTimerRef.current = null;
    }
  }, []);

  const handleSmartTouchStart = useCallback(
    (e) => {
      clearUndoHoldTimer();
      undoHoldDidFireRef.current = false;
      touchStartData.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, time: Date.now() };
      if (mode === 'viewer') return;
      if (
        !isFocused ||
        menuVisible ||
        showIntro ||
        (!state.matchSetupComplete && mode !== 'viewer') ||
        !!shareMatchDetailUser
      ) {
        return;
      }
      if (!stateRef.current.isMatchActive) return;
      undoHoldTimerRef.current = setTimeout(() => {
        undoHoldTimerRef.current = null;
        undoHoldDidFireRef.current = true;
        handleUndo();
      }, UNDO_HOLD_MS);
    },
    [
      clearUndoHoldTimer,
      mode,
      isFocused,
      menuVisible,
      showIntro,
      state.matchSetupComplete,
      shareMatchDetailUser,
      handleUndo,
    ]
  );

  const handleSmartTouchMove = useCallback(
    (e) => {
      if (!undoHoldTimerRef.current) return;
      const { x: sx, y: sy } = touchStartData.current;
      const mx = e.nativeEvent.pageX;
      const my = e.nativeEvent.pageY;
      if (Math.abs(mx - sx) > 18 || Math.abs(my - sy) > 18) {
        clearUndoHoldTimer();
      }
    },
    [clearUndoHoldTimer]
  );

  const handleSmartTouchCancel = useCallback(() => {
    clearUndoHoldTimer();
    undoHoldDidFireRef.current = false;
  }, [clearUndoHoldTimer]);

  const handleSmartTouchEnd = useCallback((e) => {
    clearUndoHoldTimer();
    if (undoHoldDidFireRef.current) {
      undoHoldDidFireRef.current = false;
      return;
    }
    if (mode === 'viewer') return;
    if (
      !isFocused ||
      menuVisible ||
      showIntro ||
      (!state.matchSetupComplete && mode !== 'viewer') ||
      !!shareMatchDetailUser
    ) return;
    const endX = e.nativeEvent.pageX;
    const endY = e.nativeEvent.pageY;
    // Sağ üst köşedeki Mute ve Ayarlar butonlarına basıldığında skor tetiklenmesini engelle
    if (endY < 100 && endX > width - 120) return;
    const { x: startX, y: startY, time: startTime } = touchStartData.current;

    const dx = endX - startX;
    const dy = endY - startY;
    const dt = Date.now() - startTime;
    const isSwapped = stateRef.current.isCourtSwapped;

    // TIKTOK KUMANDASI (Sanal Kaydırma / Swipe) ALGILAMASI
    if (Math.abs(dx) > 20 || Math.abs(dy) > 20) {
      if (!isRemoteEnabled || remoteControllerType !== 'multiButton') return;

      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 20) {
          // SOLA OK (dx: 271) -> MAVİ TAKIMA SAYI
          handleLeftPress(); 
        } else if (dx < -20) {
          // SAĞA OK (dx: -316) -> GERİ AL (UNDO)
          handleLeftLongPress();
        }
      } else {
        if (dy > 20) {
          // YUKARI OK (dy: 632) -> KIRMIZI TAKIMA SAYI
          handleRightPress();
        } 
      }
      return;
    }

    // NORMAL TELEFON DOKUNUŞU (geri alma UNDO_HOLD_MS süresince basılı tutunca timer ile, bırakmayı beklemez)
    if (dt < 50 && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;

    const isLeftPhysicalSide = endX < width / 2;

    if (isLeftPhysicalSide) {
      isSwapped ? handleRightPress() : handleLeftPress();
    } else {
      isSwapped ? handleLeftPress() : handleRightPress();
    }
  }, [
    clearUndoHoldTimer,
    mode,
    width,
    isFocused,
    menuVisible,
    showIntro,
    state.matchSetupComplete,
    shareMatchDetailUser,
    handleLeftPress,
    handleRightPress,
    isRemoteEnabled,
    remoteControllerType,
  ]);

  const handleHardwareKeyPress = useCallback((e) => {
    if (
      !isFocused ||
      menuVisible ||
      showIntro ||
      (!state.matchSetupComplete && mode !== 'viewer') ||
      !!shareMatchDetailUser
    ) return;
    const isMediaKeyMode = remoteControllerType === 'multiButton';
    if (!isRemoteEnabled || !isMediaKeyMode) return;
    const now = Date.now();
    if (now - lastHardwareKeyTime.current < 200) return;
    lastHardwareKeyTime.current = now;
    const key = e.nativeEvent?.key;

    if (key === 'ArrowUp' || key === 'MediaNextTrack' || key === 'PageUp') {
      handleRightPress();
    } else if (key === 'ArrowLeft' || key === 'MediaPreviousTrack' || key === 'PageDown') {
      handleLeftPress();
    } else if (key === 'ArrowRight' || key === 'MediaPlayPause' || key === ' ' || key === 'Enter') {
      handleLeftLongPress();
    }
  }, [isFocused, menuVisible, showIntro, state.matchSetupComplete, mode, shareMatchDetailUser, isRemoteEnabled, remoteControllerType, handleLeftPress, handleRightPress, handleLeftLongPress]);

  const toggleMute = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsMuted((m) => !m);
  }, []);

  const openMenu = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setModalTab('menu');
    setMenuVisible(true);
  }, []);

  const closeMenu = useCallback(() => {
    if (!state.isMatchActive) return;
    setMenuVisible(false);
    setTimeout(() => { setModalTab('menu'); }, 300);
  }, [state.isMatchActive]);

  const handleResumeMatch = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMenuVisible(false);
  }, []);

  const handleNewMatch = useCallback(() => {
    if (mode === 'viewer') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const hasOngoingMatch = state.matchSetupComplete && (
      state.leftGames > 0 || state.rightGames > 0 || state.leftSets > 0 || state.rightSets > 0 ||
      (state.pointLog && state.pointLog.length > 0)
    );
    if (hasOngoingMatch) {
      setupFromOngoingMatchRef.current = true;
      setState(prev => ({ ...prev, matchSetupComplete: false }));
      setSetupPlayers(state.players);
      setMatchType(state.matchType === 'singles' ? MATCH_TYPES.SINGLES : MATCH_TYPES.DOUBLES);
      setSetupServingTeam(state.servingTeam);
    } else {
      setupFromOngoingMatchRef.current = false;
      hasAnnouncedMatch.current = false;
      disposeAudioPlayer(soundRef.current);
      soundRef.current = null;
      {
        const pers = matchUserDefaultsRef.current.personalization;
        setScoreboardBackgroundColor(pers.scoreboardBackgroundColor);
        setSwapSideGames([...pers.swapSideGames]);
        setGamesToWinSet(pers.gamesToWinSet);
        setIsMiniGameActive(pers.isMiniGameActive);
        setMiniGameCount(pers.miniGameCount);
        setMiniGamePointsToWin(pers.miniGamePointsToWin);
        setCustomTeamNameBlue(pers.customTeamNameBlue || '');
        setCustomTeamNameRed(pers.customTeamNameRed || '');
        setState({
          ...getInitialState(),
          matchSetupComplete: false,
          matchType: MATCH_TYPES.DOUBLES,
          sportMode,
          scoreMode: pers.scoreMode,
          swapSideGames: [...pers.swapSideGames],
          gamesToWinSet: pers.gamesToWinSet,
          isMiniGameActive: pers.isMiniGameActive,
          miniGameCount: pers.miniGameCount,
          miniGamePointsToWin: pers.miniGamePointsToWin,
        });
        setMatchType(MATCH_TYPES.DOUBLES);
        setSetupPlayers(DEFAULT_PLAYER_NAMES);
      }
    }
    setMenuVisible(false);
  }, [mode, state, sportMode]);

  // --- 5. FİREBASE & LOCAL STORAGE ---

  useEffect(() => {
    const loadPlayers = async () => {
      try {
        const stored = await AsyncStorage.getItem('@padel_players');
        if (stored) setSavedPlayersList(JSON.parse(stored));
      } catch (e) {
        console.log("Oyuncu havuzu yüklenemedi:", e);
      }
    };
    const loadLanguage = async () => {
      try {
        const stored = await AsyncStorage.getItem('@padel_language');
        if (stored && ['en', 'es', 'tr'].includes(stored)) setLanguage(stored);
      } catch (e) {}
    };
    loadPlayers();
    loadLanguage();
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), async (document) => {
      if (document.exists()) {
        const data = document.data();
        
        if (data.username) setMyUsername(data.username);
        setMyProfile({
          age: data.age || '',
          country: data.country || 'TR',
          gender: data.gender || 'M',
          aiAvatarUrl: data.aiAvatarUrl || null,
          avatarUrl: data.avatarUrl || null,
          fullName: data.fullName || '',
          totalMatches: data.totalMatches ?? 0,
          wins: data.wins ?? 0,
          losses: data.losses ?? 0,
          padelLevel: data.padelLevel,
          settings: data.settings ?? null,
        });

        const full = mergeAllUserMatchSettings(data.settings);
        matchUserDefaultsRef.current = full;
        const { personalization: pers, remote: rem } = full;
        setRemoteControllerType(rem.controllerType);
        setTempRemoteControllerType(rem.controllerType);
        setIsRemoteEnabled(rem.isRemoteEnabled);
        setTempIsRemoteEnabled(rem.isRemoteEnabled);
        setCustomTeamNameBlue(pers.customTeamNameBlue || '');
        setCustomTeamNameRed(pers.customTeamNameRed || '');
        setScoreboardBackgroundColor(pers.scoreboardBackgroundColor);
        setSwapSideGames([...pers.swapSideGames]);
        setGamesToWinSet(pers.gamesToWinSet);
        setIsMiniGameActive(pers.isMiniGameActive);
        setMiniGameCount(pers.miniGameCount);
        setMiniGamePointsToWin(pers.miniGamePointsToWin);
        setState((prev) => {
          if (matchHydratedFromRouteRef.current || !isMatchStatePristineForUserDefaults(prev)) return prev;
          return {
            ...prev,
            scoreMode: pers.scoreMode,
            swapSideGames: [...pers.swapSideGames],
            gamesToWinSet: pers.gamesToWinSet,
            isMiniGameActive: pers.isMiniGameActive,
            miniGameCount: pers.miniGameCount,
            miniGamePointsToWin: pers.miniGamePointsToWin,
          };
        });

        const friendUids = data.friends || [];
        if (friendUids.length > 0) {
          const fList = [];
          for (let uid of friendUids) {
            try {
              const fDoc = await getDoc(doc(db, 'users', uid));
              if (fDoc.exists()) {
                const fData = fDoc.data();
                // YENİ: Arkadaşın avatarUrl'sini de listeye ekliyoruz
                fList.push({ uid: uid, name: fData.username, fullName: fData.fullName || '', age: fData.age, country: fData.country, gender: fData.gender || 'M', aiAvatarUrl: fData.aiAvatarUrl || null, avatarUrl: fData.avatarUrl || null, totalMatches: fData.totalMatches ?? 0, wins: fData.wins ?? 0, losses: fData.losses ?? 0, padelLevel: fData.padelLevel });
              }
            } catch (e) {}
          }
          setFriendsList(fList);
        } else { setFriendsList([]); }
      }
    });
    return () => unsub();
  }, [auth.currentUser?.uid]);
  
  useEffect(() => {
    if (mode !== 'host' || !roomId) return;
    const timeoutId = setTimeout(async () => {
      try {
        await update(ref(rtdb, `matches/${roomId}`), state);
      } catch (e) {
        console.log("RTDB sync error:", e);
      }
    }, 800);
    return () => clearTimeout(timeoutId);
  }, [state, mode, roomId]);

  useEffect(() => {
    if (mode === 'viewer') return;
    if (!state.matchId || String(state.matchId).trim() === '') return;
    if (!state.isMatchActive && !state.matchWinner) return;
    const t = setTimeout(() => {
      const s = stateRef.current;
      if (!s.matchId || String(s.matchId).trim() === '') return;
      const participants = [...new Set([...(s.participantUids || []), auth.currentUser?.uid].filter(Boolean))];
      const payload = {
        ...s,
        lastUpdatedAt: s.lastUpdatedAt ?? Date.now(),
        status: s.status ?? deriveMatchStatus(s),
        participants,
      };
      setDoc(doc(db, 'matches', String(s.matchId).trim()), payload, { merge: true }).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [state, mode, auth.currentUser?.uid]);

  useEffect(() => {
    if (mode !== 'host' || !roomId) return;
    const unsub = onValue(ref(rtdb, `matches/${roomId}/activeViewers`), (snapshot) => {
      const val = snapshot.val();
      setActiveViewers(val ? Object.keys(val) : []);
    });
    return () => unsub();
  }, [mode, roomId]);

  useEffect(() => {
    if (mode !== 'viewer' || !roomId || !auth.currentUser) return;
    set(ref(rtdb, `matches/${roomId}/activeViewers/${auth.currentUser.uid}`), true).catch(() => {});
    return () => {
      remove(ref(rtdb, `matches/${roomId}/activeViewers/${auth.currentUser.uid}`)).catch(() => {});
    };
  }, [mode, roomId]);

  useEffect(() => {
    if (mode !== 'viewer' || !roomId) return;
    const unsubscribe = onValue(ref(rtdb, `matches/${roomId}`), (snapshot) => {
      if (!snapshot.exists()) {
        Alert.alert(t.roomClosedTitle, t.roomClosedMessage);
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate('LobbyScreen');
        return;
      }
      const data = snapshot.val();
      if (!data.pointLog) {
        Alert.alert(t.roomClosedTitle, t.roomClosedMessage);
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate('LobbyScreen');
        return;
      }
      setState(data);
      const viewers = data.activeViewers ? Object.keys(data.activeViewers) : [];
      setActiveViewers(viewers);
      if (data.lastAnnouncement && data.lastAnnouncement.timestamp > lastAnnouncedTimestamp.current) {
        lastAnnouncedTimestamp.current = data.lastAnnouncement.timestamp;
        stopTensionSound();
        if (data.lastAnnouncement.eventType === 'undo') {
          announceUndo(data, isMuted, language, getDisplayTeamName);
        } else {
          const ann = data.lastAnnouncement;
          announceScore(data, ann.eventType, ann.teamName, isMuted, ann.extra, isFunnyMode, language, ann.swap, getDisplayTeamName, null, playTensionSound, getPlayerDisplayName);
        }
      }
    });
    return () => unsubscribe();
  }, [mode, roomId, isMuted, isFunnyMode, language, getDisplayTeamName, playTensionSound, navigation, stopTensionSound, t]);

// Maç kurulumu, maç veya intro: yatay kilitle; menüde serbest bırak
useEffect(() => {
  const inMatchSetup = !state.matchSetupComplete && mode !== 'viewer';
  const inMatchFlow = (state.isMatchActive || showIntro) && !menuVisible;
  if (inMatchSetup || inMatchFlow) {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
  } else {
    ScreenOrientation.unlockAsync().catch(() => {});
  }
}, [state.matchSetupComplete, state.isMatchActive, showIntro, menuVisible, mode]);

  useEffect(() => {
    if (mode !== 'offline') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(recAnim, { toValue: 0.1, duration: 800, useNativeDriver: true }),
          Animated.timing(recAnim, { toValue: 1, duration: 800, useNativeDriver: true })
        ])
      ).start();
    }
  }, [mode, recAnim]);

  useEffect(() => {
    return () => {
      ScreenOrientation.unlockAsync().catch(() => {}); // YENİ: Ekransan çıkıldığında yön kilidini tamamen kaldır
      disposeAudioPlayer(soundRef.current);
      soundRef.current = null;
      const s = stateRef.current;
      const hasOngoing = s.matchSetupComplete && !s.matchWinner && (s.leftGames > 0 || s.rightGames > 0 || s.leftSets > 0 || s.rightSets > 0 || (s.pointLog && s.pointLog.length > 0));
      if (hasOngoing) {
        const participants = [...new Set([...(s.participantUids || []), auth.currentUser?.uid].filter(Boolean))];
        const incomplete = {
          ...s,
          endTime: null,
          lastUpdatedAt: Date.now(),
          status: 'active',
          participants,
        };
        mergePastMatchesIntoStorage((prev) => {
          const filtered = prev.filter((match) => !isSameStoredMatch(match, incomplete));
          return [incomplete, ...filtered];
        }).then(() => {
          if (auth.currentUser) {
            const docId = getMatchFirestoreDocId(incomplete);
            setDoc(doc(db, 'users', auth.currentUser.uid, 'matchHistory', docId), incomplete, { merge: true }).catch(() => {});
          }
        });
      }
    };
  }, []);

  useEffect(() => {
    if (currentStatus.team === 'blue') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(blueBlinkAnim, { toValue: 0.15, duration: 500, useNativeDriver: true }),
          Animated.timing(blueBlinkAnim, { toValue: 1, duration: 500, useNativeDriver: true })
        ])
      ).start();
    } else {
      blueBlinkAnim.stopAnimation();
      blueBlinkAnim.setValue(1);
    }

    if (currentStatus.team === 'red') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(redBlinkAnim, { toValue: 0.15, duration: 500, useNativeDriver: true }),
          Animated.timing(redBlinkAnim, { toValue: 1, duration: 500, useNativeDriver: true })
        ])
      ).start();
    } else {
      redBlinkAnim.stopAnimation();
      redBlinkAnim.setValue(1);
    }
  }, [currentStatus.team, blueBlinkAnim, redBlinkAnim]);

  useEffect(() => {
    const winner = state.matchWinner;
    if (!winner) return;

    if (hasAnnouncedMatch.current) return;
    hasAnnouncedMatch.current = true;

    const endTime = Date.now();
    const participants = [...new Set([...(state.participantUids || []), auth.currentUser?.uid].filter(Boolean))];
    const completedMatch = {
      ...state,
      endTime,
      lastUpdatedAt: endTime,
      status: 'completed',
      participants,
    };
    mergePastMatchesIntoStorage((prev) => {
      const filtered = prev.filter((match) => !isSameStoredMatch(match, completedMatch));
      return [completedMatch, ...filtered];
    });

    if (auth.currentUser && (state.participantUids?.length || 0) > 0) {
      const uids = state.participantUids.includes(auth.currentUser.uid) ? state.participantUids : [auth.currentUser.uid, ...(state.participantUids || [])];
      const historyDocId = getMatchFirestoreDocId(state);
      Promise.all(uids.map((uid) => setDoc(doc(db, 'users', uid, 'matchHistory', historyDocId), completedMatch, { merge: true }).catch(() => {})));
      // Cloud Function'ı tetiklemek için maçı merkezi 'completedMatches' koleksiyonuna yaz
      setDoc(
        doc(db, 'completedMatches', historyDocId),
        buildCompletedMatchRankingFirestoreDoc(state, { historyDocId, winner, endTime }),
      ).catch((e) => console.log('Completed match kaydı hatası:', e));
    }

    (async () => {
      try {
        await setMatchPlaybackAudioMode({
          playsInSilentMode: true,
          shouldPlayInBackground: false,
          duckOthers: true,
        });
        disposeAudioPlayer(soundRef.current);
        const player = createAudioPlayer(require('../../assets/applouse.wav'), {
          keepAudioSessionActive: true,
        });
        soundRef.current = player;
        let playCount = 0;
        const sub = player.addListener('playbackStatusUpdate', (s: AudioStatus) => {
          if (!s.didJustFinish || !soundRef.current) return;
          playCount += 1;
          if (playCount < 3) {
            void soundRef.current.seekTo(0).then(() => soundRef.current?.play());
          } else {
            sub.remove();
            disposeAudioPlayer(soundRef.current);
            soundRef.current = null;
          }
        });
        player.play();
      } catch (e) {
        console.warn('Applause sound failed:', e);
      }
    })();

    stopTensionSound();
    if (!isMuted) {
      const t = matchScreenI18n[language] || matchScreenI18n.en;
      const teamLabel = getDisplayTeamName(winner);
      smartSpeak(`${t.matchWonBy} ${teamLabel} ${t.team}!`, t.speechCode, language);
    }
  }, [state.matchWinner, isMuted, language, getDisplayTeamName, stopTensionSound]);

  // Android: Tek/çift tuş kumandada sistem ses çubuğunu gizle — ilk basışın KeyEvent'e düşmesi ve çift tıklama zorunluluğunu azaltır.
  // (react-native-volume-manager API: showNativeVolumeUI; `showVolumeUI({ show })` yoktur.)
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    if (IS_EXPO_GO) return undefined;
    const hideVolumeUI =
      isRemoteEnabled &&
      (remoteControllerType === 'oneButton' || remoteControllerType === 'twoButton');
    try {
      VolumeManager?.showNativeVolumeUI?.({ enabled: !hideVolumeUI });
    } catch (e) {
      console.warn('Sistem ses çubuğu ayarı uygulanamadı:', e);
    }
    return undefined;
  }, [isRemoteEnabled, remoteControllerType]);

  useEffect(() => {
    return () => {
      if (Platform.OS !== 'android' || IS_EXPO_GO) return;
      try {
        VolumeManager?.showNativeVolumeUI?.({ enabled: true });
      } catch (_) { /* ignore */ }
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return; // Web ortamında fiziksel ses tuşu donanımı aranmaz
    if (!isRemoteEnabled || remoteControllerType !== 'oneButton') return;
    
    // YENİ: Uygulamanın standart "Expo Go" içinde mi yoksa gerçek bir Build/Dev Client'ta mı olduğunu kesin olarak anlar
    const isExpoGo = IS_EXPO_GO;
    
    if (isExpoGo) {
      console.log("Expo Go ortamında fiziksel ses tuşları dinlenemez. Kırmızı ekran engellendi.");
      return; // Expo Go'da kütüphaneyi HİÇ ÇAĞIRMADAN iptal eder, böylece kırmızı ekran ÇIKMAZ!
    }

    let volumeListener;

    try {
      // Ses çubuğunu gizle ve referans sesi ayarla
      VolumeManager?.showNativeVolumeUI?.({ enabled: false });
      VolumeManager?.setVolume?.(0.5);
      ignoreNextVolumeChange.current = true;
      lastVolume.current = 0.5;

      volumeListener = VolumeManager?.addVolumeListener?.((result) => {
        if (
          menuVisible ||
          mode === 'viewer' ||
          !isFocused ||
          showIntro ||
          (!state.matchSetupComplete && mode !== 'viewer') ||
          !!shareMatchDetailUser
        ) return;

        if (ignoreNextVolumeChange.current) {
          ignoreNextVolumeChange.current = false;
          lastVolume.current = result.volume;
          return;
        }

        ignoreNextVolumeChange.current = true;
        try { VolumeManager?.setVolume?.(0.5); } catch (_) {}

        const now = Date.now();
        if (oneBtnState.current.startTime === 0) {
          oneBtnState.current.startTime = now;
          oneBtnState.current.actionTriggered = 'none';
        }
        oneBtnState.current.lastEventTime = now;

        const holdDuration = now - oneBtnState.current.startTime;

        // 4 Saniye Basılı Tutulursa (Undo): 600ms'deki mavi + asıl hedef (kırmızı) birlikte geri alınır
        if (holdDuration >= 4000 && oneBtnState.current.actionTriggered !== 'undo') {
          handleTwoButtonPatternUndo();
          oneBtnState.current.actionTriggered = 'undo';
        } else if (holdDuration >= 600 && holdDuration < 4000 && oneBtnState.current.actionTriggered === 'none') {
          handleLeftPress();
          oneBtnState.current.actionTriggered = 'blue';
        }

        if (oneBtnReleaseTimer.current) clearTimeout(oneBtnReleaseTimer.current);
        oneBtnReleaseTimer.current = setTimeout(() => {
          if (oneBtnState.current.actionTriggered === 'none') {
            handleRightPress();
          }
          oneBtnState.current.startTime = 0;
          oneBtnState.current.actionTriggered = 'none';
          oneBtnReleaseTimer.current = null;
        }, 400);
      });
    } catch (e) {
      console.log("Ses kütüphanesi başlatılamadı:", e);
      return;
    }

    return () => {
      try {
        if (oneBtnReleaseTimer.current) clearTimeout(oneBtnReleaseTimer.current);
        oneBtnReleaseTimer.current = null;
        volumeListener?.remove?.();
        VolumeManager?.showNativeVolumeUI?.({ enabled: true });
      } catch (e) {}
      oneBtnState.current = { startTime: 0, lastEventTime: 0, actionTriggered: 'none' };
    };
  }, [handleLeftPress, handleRightPress, handleTwoButtonPatternUndo, isRemoteEnabled, remoteControllerType, menuVisible, mode, isFocused, showIntro, state.matchSetupComplete, shareMatchDetailUser]);

  // ÇİFT TUŞ KUMANDA: react-native-volume-manager ile yön tespiti
  // SesAç → Kırmızı (600ms cooldown) | SesKıs → ilk basış Mavi; basılı tutunca 2sn sonra çift geri al
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (IS_EXPO_GO) return;
    if (!isRemoteEnabled || remoteControllerType !== 'twoButton') {
      volDownStartTime.current = 0;
      return;
    }

    const TARGET_VOLUME = 0.5;

    try {
      VolumeManager?.showNativeVolumeUI?.({ enabled: false });
      VolumeManager?.setVolume?.(TARGET_VOLUME);
    } catch (_) {}

    ignoreNextVolumeChange.current = true;
    lastVolume.current = TARGET_VOLUME;

    const listener = VolumeManager?.addVolumeListener?.((result) => {
      if (
        menuVisible ||
        mode === 'viewer' ||
        !isFocused ||
        showIntro ||
        (!state.matchSetupComplete && mode !== 'viewer') ||
        !!shareMatchDetailUser
      ) return;

      if (ignoreNextVolumeChange.current) {
        ignoreNextVolumeChange.current = false;
        lastVolume.current = result.volume;
        return;
      }

      const isUp = result.volume > lastVolume.current;
      const isDown = result.volume < lastVolume.current;
      lastVolume.current = result.volume;

      ignoreNextVolumeChange.current = true;
      try { VolumeManager?.setVolume?.(TARGET_VOLUME); } catch (_) {}

      const now = Date.now();
      const timeSinceLastAction = now - lastVolActionTime.current;

      if (isUp) {
        if (timeSinceLastAction > 600) {
          handleRightPress();
          volDownStartTime.current = 0;
        }
        lastVolActionTime.current = now;
      } else if (isDown) {
        if (timeSinceLastAction > 600) {
          handleLeftPress();
          volDownStartTime.current = now;
        } else if (volDownStartTime.current > 0 && now - volDownStartTime.current >= 2000) {
          handleTwoButtonPatternUndo();
          volDownStartTime.current = 0;
        }
        lastVolActionTime.current = now;
      }
    });

    return () => {
      try { listener?.remove?.(); } catch (_) {}
      try { VolumeManager?.showNativeVolumeUI?.({ enabled: true }); } catch (_) {}
      volDownStartTime.current = 0;
    };
  }, [
    isRemoteEnabled,
    remoteControllerType,
    menuVisible,
    mode,
    isFocused,
    showIntro,
    state.matchSetupComplete,
    shareMatchDetailUser,
    handleLeftPress,
    handleRightPress,
    handleTwoButtonPatternUndo,
  ]);

  useEffect(() => {
    if (!menuVisible && isRemoteEnabled && remoteControllerType === 'multiButton') {
      const t = setTimeout(() => hiddenInputRef.current?.focus(), 150);
      return () => clearTimeout(t);
    }
  }, [menuVisible, isRemoteEnabled, remoteControllerType]);

  // Multi-button remote'da klavye dinleyicisinin odakta kalmasini garanti ediyoruz.
  // Fare pointer/tik'leri araya girse bile oklar doğru şekilde yakalansin diye periyodik focus atiyoruz.
  useEffect(() => {
    if (!isRemoteEnabled || remoteControllerType !== 'multiButton' || menuVisible) return;
    const id = setInterval(() => {
      hiddenInputRef.current?.focus();
    }, 600);
    return () => clearInterval(id);
  }, [isRemoteEnabled, remoteControllerType, menuVisible]);


// YENİ: Performans artışı ve titreme (flicker) engellemek için pool'u Memoize ettik
  const combinedPool = React.useMemo(() => {
    const pool = [];
    const currentUserName = myUsername.trim() || auth.currentUser?.displayName?.trim();
    
    if (currentUserName) {
      pool.push({ 
        name: currentUserName, fullName: myProfile.fullName || '', isFriend: false, isMe: true, 
        age: myProfile.age, country: myProfile.country, gender: myProfile.gender, 
        aiAvatarUrl: myProfile.aiAvatarUrl, avatarUrl: myProfile.avatarUrl,
        avatarSource: myProfile.aiAvatarUrl ? { uri: myProfile.aiAvatarUrl } : (myProfile.avatarUrl ? { uri: myProfile.avatarUrl } : (myProfile.gender === 'F' ? require('../../assets/jane.png') : require('../../assets/jhon.png'))),
        totalMatches: myProfile.totalMatches ?? 0, wins: myProfile.wins ?? 0, losses: myProfile.losses ?? 0,
        padelLevel: myProfile.padelLevel,
      });
    }
    
    friendsList.forEach(f => { 
      if (f.name !== currentUserName) {
        pool.push({ 
          name: f.name, fullName: f.fullName || '', isFriend: true, isMe: false, 
          age: f.age, country: f.country, gender: f.gender, 
          aiAvatarUrl: f.aiAvatarUrl, avatarUrl: f.avatarUrl,
          avatarSource: f.aiAvatarUrl ? { uri: f.aiAvatarUrl } : (f.avatarUrl ? { uri: f.avatarUrl } : (f.gender === 'F' ? require('../../assets/jane.png') : require('../../assets/jhon.png'))),
          totalMatches: f.totalMatches ?? 0, wins: f.wins ?? 0, losses: f.losses ?? 0,
          padelLevel: f.padelLevel,
        }); 
      }
    });
    
    savedPlayersList.forEach(pName => { 
      if (!friendsList.find(friend => friend.name === pName) && pName !== currentUserName) {
        pool.push({ 
          name: pName, fullName: '', isFriend: false, isMe: false, 
          age: '--', country: 'TR', gender: 'M', 
          aiAvatarUrl: null, avatarUrl: null,
          avatarSource: require('../../assets/jhon.png'),
          totalMatches: 0, wins: 0, losses: 0
        });
      } 
    });

    return pool;
  }, [myUsername, auth.currentUser?.displayName, myProfile, friendsList, savedPlayersList]);

  const getCountryName = (code, lang) => {
    const country = COUNTRIES.find(c => c.code === code);
    if (country) return country.name[lang] || country.name.en;
    return code; 
  };
  
  const getCountryFlag = (code) => {
    const country = COUNTRIES.find(c => c.code === code);
    return country ? country.flag : '🏳️';
  };

  // SAV-44: displayName = fullName when available, else username (name)
  const getPlayerDetails = React.useCallback((playerName) => {
    const p = combinedPool.find(x => x.name === playerName) || {};
    const displayName = (p.fullName && String(p.fullName).trim()) ? String(p.fullName).trim() : (playerName || p.name || '');
    return {
      name: playerName,
      displayName,
      fullName: p.fullName || '',
      countryName: getCountryName(p.country || 'TR', language), 
      flag: getCountryFlag(p.country || 'TR'),
      age: p.age || '--',
      avatar: p.avatarSource || require('../../assets/jhon.png'),
      totalMatches: p.totalMatches ?? 0,
      wins: p.wins ?? 0,
      losses: p.losses ?? 0,
      padelLevel: p.padelLevel,
    };
  }, [combinedPool, language]);

  const handleAddPlayerToPool = async (name: string) => {
    const n = name.trim();
    if (!n) return false;
    if (savedPlayersList.includes(n) || friendsList.some((f) => f.name === n)) {
      Alert.alert(t.error, t.playerExists);
      return false;
    }
    const newList = [...savedPlayersList, n];
    setSavedPlayersList(newList);
    await AsyncStorage.setItem('@padel_players', JSON.stringify(newList));
    return true;
  };

  const handleDeletePlayerFromPool = (nameToDelete: string) => {
    Alert.alert(t.deletePlayerTitle, (t.deletePlayerConfirm || '%s silinecek?').replace('%s', nameToDelete), [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          const newList = savedPlayersList.filter((item) => item !== nameToDelete);
          setSavedPlayersList(newList);
          await AsyncStorage.setItem('@padel_players', JSON.stringify(newList));
          setSetupPlayers((prev) => {
            const updated = { ...prev };
            Object.keys(updated).forEach((k) => {
              if (updated[k] === nameToDelete) updated[k] = '';
            });
            return updated;
          });
        },
      },
    ]);
  };

  const handleSetupClose = () => {
    if (setupFromOngoingMatchRef.current) {
      setupFromOngoingMatchRef.current = false;
      setState((prev) => ({ ...prev, matchSetupComplete: true }));
    } else {
      setState((prev) => ({ ...prev, matchSetupComplete: true }));
      setMenuVisible(true);
    }
  };

  const handleSetupReady = () => {
    const needFour = matchType === MATCH_TYPES.DOUBLES;
    const b1 = String(setupPlayers.blue1 || '').trim();
    const b2 = String(setupPlayers.blue2 || '').trim();
    const r1 = String(setupPlayers.red1 || '').trim();
    const r2 = String(setupPlayers.red2 || '').trim();
    if (!b1 || !r1 || (needFour && (!b2 || !r2))) {
      return Alert.alert(t.missingPlayerTitle, t.missingPlayerMessage);
    }
    const playersForState =
      matchType === MATCH_TYPES.SINGLES
        ? { blue1: b1, blue2: '', red1: r1, red2: '' }
        : { blue1: b1, blue2: b2, red1: r1, red2: r2 };
    const startNewMatch = async () => {
      const hasOngoing =
        state.leftGames > 0 ||
        state.rightGames > 0 ||
        state.leftSets > 0 ||
        state.rightSets > 0 ||
        (state.pointLog && state.pointLog.length > 0);
      if (hasOngoing) {
        const cur = stateRef.current;
        const participants = [...new Set([...(cur.participantUids || []), auth.currentUser?.uid].filter(Boolean))];
        const incomplete = {
          ...cur,
          endTime: null,
          lastUpdatedAt: Date.now(),
          status: 'active',
          participants,
        };
        mergePastMatchesIntoStorage((prev) => {
          const filtered = prev.filter((match) => !isSameStoredMatch(match, incomplete));
          return [incomplete, ...filtered];
        });
        if (auth.currentUser) {
          const docId = getMatchFirestoreDocId(incomplete);
          setDoc(doc(db, 'users', auth.currentUser.uid, 'matchHistory', docId), incomplete, { merge: true }).catch(() => {});
        }
      }

      {
        const pers = matchUserDefaultsRef.current.personalization;
        const md = route?.params?.matchData;
        const newMatchId =
          (roomId != null && String(roomId).trim() !== '' && String(roomId).trim()) ||
          (md?.id != null && String(md.id).trim() !== '' && String(md.id).trim()) ||
          (md?.matchId != null && String(md.matchId).trim() !== '' && String(md.matchId).trim()) ||
          generateNewMatchId();
        const nowTs = Date.now();
        setScoreboardBackgroundColor(pers.scoreboardBackgroundColor);
        setSwapSideGames([...pers.swapSideGames]);
        setGamesToWinSet(pers.gamesToWinSet);
        setIsMiniGameActive(pers.isMiniGameActive);
        setMiniGameCount(pers.miniGameCount);
        setMiniGamePointsToWin(pers.miniGamePointsToWin);
        setState({
          ...getInitialState(),
          matchSetupComplete: true,
          isMatchActive: true,
          isMiniGameActive: pers.isMiniGameActive,
          miniGameCount: pers.miniGameCount,
          miniGamePointsToWin: pers.miniGamePointsToWin,
          matchType,
          sportMode,
          players: playersForState,
          servingTeam: setupServingTeam,
          startingServingTeam: setupServingTeam,
          swapSideGames: [...pers.swapSideGames],
          gamesToWinSet: pers.gamesToWinSet,
          scoreMode: pers.scoreMode,
          participantUids: auth.currentUser ? [auth.currentUser.uid] : [],
          matchId: newMatchId,
          lastUpdatedAt: nowTs,
          status: 'active',
        });
      }

      setShowIntro(true);
    };

    if (setupFromOngoingMatchRef.current) {
      setupFromOngoingMatchRef.current = false;
      Alert.alert(t.resetMatchConfirmTitle, t.resetMatchConfirmMessage, [
        {
          text: t.cancel,
          style: 'cancel',
          onPress: () => {
            setState((prev) => ({ ...prev, matchSetupComplete: true }));
            setupFromOngoingMatchRef.current = false;
          },
        },
        { text: t.newMatch, onPress: () => void startNewMatch() },
      ]);
      return;
    }
    void startNewMatch();
  };

  // SAV-44: in-game announcements use full name when available
  const getPlayerDisplayName = React.useCallback((playerName) => {
    const p = combinedPool.find(x => x.name === playerName);
    if (p && p.fullName && String(p.fullName).trim()) return String(p.fullName).trim();
    return playerName || '';
  }, [combinedPool]);

  const introTeamLeft = React.useMemo(() => {
    if (state.matchType === 'singles') {
      return [getPlayerDetails(state.players.blue1)];
    }
    return [getPlayerDetails(state.players.blue1), getPlayerDetails(state.players.blue2)];
  }, [state.matchType, state.players.blue1, state.players.blue2, getPlayerDetails]);

  const introTeamRight = React.useMemo(() => {
    if (state.matchType === 'singles') {
      return [getPlayerDetails(state.players.red1)];
    }
    return [getPlayerDetails(state.players.red1), getPlayerDetails(state.players.red2)];
  }, [state.matchType, state.players.red1, state.players.red2, getPlayerDetails]);

  return (
    <View 
      style={[styles.container, { backgroundColor: matchRootBackgroundColor }]}
      onTouchStart={handleSmartTouchStart}
      onTouchMove={handleSmartTouchMove}
      onTouchEnd={handleSmartTouchEnd}
      onTouchCancel={handleSmartTouchCancel}
    >
      <TextInput
        ref={hiddenInputRef}
        style={{ position: 'absolute', width: 0, height: 0, opacity: 0 }}
        autoFocus={true}
        showSoftInputOnFocus={false}
        autoCorrect={false}
        spellCheck={false}
        onKeyPress={handleHardwareKeyPress}
        onBlur={() => {
          if (isRemoteEnabled && remoteControllerType === 'multiButton' && !menuVisible) {
            setTimeout(() => hiddenInputRef.current?.focus(), 100);
          }
        }}
      />
      <StatusBar hidden />

{/* YENİ: TV BROADCAST INTRO ŞOVU */}
{showIntro && (
        <View style={{ ...StyleSheet.absoluteFillObject, zIndex: 9999 }}>
          <MatchIntro 
            teamLeft={introTeamLeft}
            teamRight={introTeamRight}
            teamLeftName={getDisplayTeamName('blue')}
            teamRightName={getDisplayTeamName('red')}
            language={language}
            isFunnyMode={isFunnyMode} // YENİ: Eğlence modu aktifse gaz veren sözler eklenecek
            onIntroFinish={() => {
              setShowIntro(false);
              (() => {
                playSoundEffect(require('../../assets/newgame.wav'), (error) => {
                  console.log('New Game sesi çalınamadı:', error);
                });
              })();
            }}
            // ÇÖZÜM: Geri butonuna basılınca Kurulum menüsüne dönmesini sağlayan eksik kod
            onIntroCancel={() => {
              setShowIntro(false);
              setState(prev => ({ ...prev, matchSetupComplete: false })); 
            }}
          />
        </View>
      )}

      {mode !== 'offline' && (
        <View style={styles.recLightContainer} pointerEvents="none">
          <Animated.View
            style={[
              styles.recLight,
              { opacity: recAnim, backgroundColor: mode === 'host' ? menuColors.teamRed : menuColors.teamBlue },
            ]}
          />
          {activeViewers.map((viewerUid) => (
            <View key={viewerUid} style={styles.viewerDot} />
          ))}
        </View>
      )}

      <View style={styles.topRightRow}>
        <Pressable style={styles.iconButton} onPress={toggleMute} hitSlop={8}>
          <View style={[styles.menuIconWrap, isLightMatchChrome && styles.menuIconWrapLightBg]}>
            <Ionicons name={isMuted ? 'volume-mute' : 'volume-high'} size={26} color={isLightMatchChrome ? '#555555' : '#ffffff'} />
          </View>
        </Pressable>
        <Pressable style={styles.iconButton} onPress={openMenu} hitSlop={8}>
          <View style={[styles.menuIconWrap, isLightMatchChrome && styles.menuIconWrapLightBg]}>
            <Ionicons name="settings" size={28} color={isLightMatchChrome ? '#555555' : '#ffffff'} />
          </View>
        </Pressable>
      </View>

      <View style={[styles.mainRow, { flexDirection: state.isCourtSwapped ? 'row-reverse' : 'row' }]}>
      <View style={styles.half}>
          <View style={styles.scoreNumberWrap}>
            <Animated.View style={{ opacity: blueBlinkAnim, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[styles.scoreText, scoreChrome.blueGlow, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{leftPoint}</Text>
              <Text style={[styles.scoreText, scoreChrome.blueOuter, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{leftPoint}</Text>
              <Text style={[styles.scoreText, scoreChrome.blueBorder, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{leftPoint}</Text>
              <Text style={[styles.scoreText, styles.neonForeground, { fontSize: scoreFontSize }, scoreForegroundColor ? { color: scoreForegroundColor, textShadowColor: scoreForegroundColor } : null]} numberOfLines={1} adjustsFontSizeToFit>{leftPoint}</Text>
            </Animated.View>
          </View>
        </View>
        <View style={styles.dividerWrap}>
          <View style={[styles.divider, isLightMatchChrome && { backgroundColor: '#333' }]} />
          {state.pointLog && state.pointLog.length > 0 && state.leftPointsIndex + state.rightPointsIndex > 0 && (
            <View
              pointerEvents="none"
              style={[
                styles.lastPointBall,
                (state.pointLog[state.pointLog.length - 1].side === 'blue') === state.isCourtSwapped
                  ? styles.lastPointBallRight
                  : styles.lastPointBallLeft,
              ]}
            />
          )}
        </View>
        <View style={styles.half}>
          <View style={styles.scoreNumberWrap}>
            <Animated.View style={{ opacity: redBlinkAnim, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[styles.scoreText, scoreChrome.redGlow, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{rightPoint}</Text>
              <Text style={[styles.scoreText, scoreChrome.redOuter, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{rightPoint}</Text>
              <Text style={[styles.scoreText, scoreChrome.redBorder, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{rightPoint}</Text>
              <Text style={[styles.scoreText, styles.neonForeground, { fontSize: scoreFontSize }, scoreForegroundColor ? { color: scoreForegroundColor, textShadowColor: scoreForegroundColor } : null]} numberOfLines={1} adjustsFontSizeToFit>{rightPoint}</Text>
            </Animated.View>
          </View>
        </View>
      </View>

      <Pressable
        style={styles.centralGamesRow}
        onPress={() =>
          setSetInfoModal({
            visible: true,
            title: t.activeSet || 'Aktif Set',
            leftGames: state.leftGames,
            rightGames: state.rightGames,
          })
        }
      >
        <View style={[styles.centralHalf, styles.centralHalfLeft]}>
          <ScoreBar
            count={state.isCourtSwapped ? state.rightGames : state.leftGames}
            color={state.isCourtSwapped ? menuColors.teamRed : menuColors.teamBlue}
            showNumber={true}
            isRightSide={false}
          />
        </View>
        <View style={[styles.centralHalf, styles.centralHalfRight]}>
          <ScoreBar
            count={state.isCourtSwapped ? state.leftGames : state.rightGames}
            color={state.isCourtSwapped ? menuColors.teamBlue : menuColors.teamRed}
            showNumber={true}
            isRightSide={true}
          />
        </View>
      </Pressable>
      {completedSetsSummary.length > 0 && (
        <View style={styles.completedSetsStrip} pointerEvents="box-none">
          {completedSetsSummary.map((s) => (
            <Pressable
              key={s.setIndex}
              style={({ pressed }) => [styles.completedSetChip, pressed && { opacity: 0.88 }]}
              onPress={() =>
                setSetInfoModal({
                  visible: true,
                  title: `${t.set} ${s.setIndex}`,
                  leftGames: s.leftGames,
                  rightGames: s.rightGames,
                })
              }
            >
              <Text style={[styles.completedSetChipTextBlue, { color: menuColors.teamBlue }]}>{s.leftGames}</Text>
              <Text style={styles.completedSetChipDash}>-</Text>
              <Text style={[styles.completedSetChipTextRed, { color: menuColors.teamRed }]}>{s.rightGames}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Pressable
        style={styles.centralSetsRow}
        onPress={() =>
          setSetInfoModal({
            visible: true,
            title: t.setsLabel,
            leftGames: state.leftSets,
            rightGames: state.rightSets,
          })
        }
      >
        <View style={[styles.centralHalf, styles.centralHalfLeft]}>
          <ScoreBar
            count={state.isCourtSwapped ? state.rightSets : state.leftSets}
            color={state.isCourtSwapped ? menuColors.setsRed : menuColors.setsBlue}
            bordered
          />
        </View>
        <View style={[styles.centralHalf, styles.centralHalfRight]}>
          <ScoreBar
            count={state.isCourtSwapped ? state.leftSets : state.rightSets}
            color={state.isCourtSwapped ? menuColors.setsBlue : menuColors.setsRed}
            bordered
          />
        </View>
      </Pressable>

      {!matchWinner && (state.servingTeam === 'blue' || state.servingTeam === 'red') && (
        <View style={[styles.serverIndicatorWrap, styles[`serverIndicator_${getServerIndicatorPosition()}`]]} pointerEvents="none">
          <View style={styles.serverIndicatorInner}>
            {(getServerIndicatorPosition() === 'topRight' || getServerIndicatorPosition() === 'bottomRight') ? (
              <>
                <View style={styles.serverIndicatorPill}>
                  <Text style={styles.serverIndicatorText} numberOfLines={1}>{getCurrentServerName()}</Text>
                </View>
                <Ionicons name="tennisball" size={48} color={menuColors.accent} style={styles.serverIndicatorBall} />
              </>
            ) : (
              <>
                <Ionicons name="tennisball" size={48} color={menuColors.accent} style={styles.serverIndicatorBall} />
                <View style={styles.serverIndicatorPill}>
                  <Text style={styles.serverIndicatorText} numberOfLines={1}>{getCurrentServerName()}</Text>
                </View>
              </>
            )}
          </View>
        </View>
      )}

      {matchWinner ? (
        <>
          <View style={styles.celebrationOverlay} pointerEvents="none">
            <Text style={styles.celebrationTitle}>{getDisplayTeamName(matchWinner).toUpperCase()} {t.wins}</Text>
            <Text style={styles.celebrationHint}>{t.newMatchHint}</Text>
          </View>
          {Array.from({ length: FIREWORKS_CANNON_COUNT }).map((_, i) => (
            <ConfettiCannon
              key={`fireworks-${i}`}
              count={50}
              origin={fireworksOrigins[i % 3]}
              colors={scoreChrome.fireworksColors}
              autoStart={true}
              autoStartDelay={i * FIREWORKS_INTERVAL_MS}
              explosionSpeed={300}
              fallSpeed={3500}
              fadeOut={false}
            />
          ))}
        </>
      ) : null}

      <Modal visible={!state.matchSetupComplete && mode !== 'viewer'} transparent animationType="fade">
        <View style={[styles.setupModalRoot, { backgroundColor: menuColors.bg }]}>
          <MatchSetupLandscape
            t={t}
            language={language}
            menuColors={menuColors}
            sportMode={sportMode}
            matchType={matchType}
            setMatchType={setMatchType}
            setupPlayers={setupPlayers}
            setSetupPlayers={setSetupPlayers}
            customTeamNameBlue={customTeamNameBlue}
            setCustomTeamNameBlue={setCustomTeamNameBlue}
            customTeamNameRed={customTeamNameRed}
            setCustomTeamNameRed={setCustomTeamNameRed}
            setupServingTeam={setupServingTeam}
            setSetupServingTeam={setSetupServingTeam}
            combinedPool={combinedPool}
            getPlayerDetails={getPlayerDetails}
            defaultBlueName={t.blue}
            defaultRedName={t.red}
            onClose={handleSetupClose}
            onReady={handleSetupReady}
            onAddPlayerToPool={handleAddPlayerToPool}
            onDeletePlayerFromPool={handleDeletePlayerFromPool}
          />
        </View>
      </Modal>

      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={closeMenu}>
        <View style={[
          styles.modalOverlay,
          { backgroundColor: menuColors.modalOverlay || (theme === 'dark' ? 'rgba(0,0,0,0.94)' : 'rgba(0,0,0,0.5)') },
          modalTab !== 'menu' && isPortrait && styles.modalOverlayFullscreenPortrait,
        ]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} pointerEvents={state.isMatchActive ? 'auto' : 'none'} />
          <View style={[
            styles.modalContent,
            modalTab !== 'menu' && styles.modalContentFullscreen,
            isPortrait && modalTab !== 'menu' && styles.modalContentPortraitFill,
            modalTab === 'remoteSettings' && isPortrait && { flex: 1, minHeight: 0 },
            { backgroundColor: menuColors.card, borderColor: menuColors.border },
          ]}>
          <View style={styles.modalHeader}>
            {modalTab === 'remoteSettings' ? (
              <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
                <Pressable
                  style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}
                  onPress={handleDiscardRemoteSettings}
                  accessibilityRole="button"
                  accessibilityLabel={t.settingsModalBackDiscard}
                >
                  <Ionicons name="arrow-back" size={26} color={menuColors.text} />
                </Pressable>
                <Text style={[styles.modalTitle, { flex: 1, textAlign: 'center', color: menuColors.text, fontSize: 16, marginHorizontal: 6 }]} numberOfLines={2}>
                  {t.remoteSettings}
                </Text>
                <Pressable
                  style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}
                  onPress={handleSaveRemoteSettings}
                  accessibilityRole="button"
                  accessibilityLabel={t.settingsModalSave}
                >
                  <Ionicons name="checkmark-circle" size={30} color={menuColors.primary} />
                </Pressable>
              </View>
            ) : (
              <>
                {modalTab === 'menu' && roomId ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 12 }}>
                    <Pressable
                      style={{ flexDirection: 'row', gap: 4 }}
                      onPress={async () => {
                        await Clipboard.setStringAsync(roomId);
                        Alert.alert(t.copied, roomId);
                      }}
                    >
                      {roomId.split('').map((char, index) => (
                        <View key={index} style={{ backgroundColor: 'rgba(0,0,0,0.5)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 6, width: 26, height: 36, justifyContent: 'center', alignItems: 'center' }}>
                          <Text style={{ color: menuColors.accent, fontSize: 18, fontWeight: '900', fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' }}>{char}</Text>
                        </View>
                      ))}
                    </Pressable>
                    <Pressable
                      onPress={() => setModalTab('shareMatch')}
                      style={{ padding: 6, backgroundColor: `${menuColors.primary}26`, borderRadius: 8 }}
                    >
                      <Ionicons name="arrow-forward" size={22} color={menuColors.primary} />
                    </Pressable>
                  </View>
                ) : (
                  modalTab !== 'matchDetails' && (
                    <Text style={[styles.modalTitle, { color: menuColors.text }]}>
                      {modalTab === 'menu' ? t.menu : modalTab === 'personalization' ? t.personalization : modalTab === 'shareMatch' ? t.shareMatch : t.matchDetails}
                    </Text>
                  )
                )}
                {modalTab !== 'menu' && (
                  <Pressable style={styles.backButton} onPress={() => {
                    if (modalTab === 'personalization' || modalTab === 'shareMatch') { setModalTab('menu'); }
                    else { setModalTab('menu'); }
                  }}>
                    <Ionicons name="arrow-back" size={24} color={menuColors.text} />
                  </Pressable>
                )}
              </>
            )}
          </View>

            {modalTab === 'remoteSettings' && (
              <ScrollView
                style={isPortrait ? { flex: 1, width: '100%', minHeight: 0 } : styles.menuScrollView}
                contentContainerStyle={[styles.menuScrollContent, { paddingBottom: 32, flexGrow: isPortrait ? 1 : 0 }]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
              >
                {[
                  { type: 'oneButton', label: t.remoteTypeOneButton, img: REMOTE_ONE_BTN_IMG, footer: <Text style={{ color: menuColors.textMuted, marginTop: 10, fontSize: 14 }}>{t.functionPoint}</Text> },
                  { type: 'twoButton', label: t.remoteTypeTwoButton, img: REMOTE_TWO_BTN_IMG, footer: (
                    <View style={{ marginTop: 10 }}>
                      <Text style={{ color: menuColors.textMuted, fontSize: 14 }}>{t.functionRedPoint} · {t.functionBluePoint}</Text>
                      <Text style={{ color: menuColors.textMuted, fontSize: 13, marginTop: 6 }}>{t.undoPatternDescription}</Text>
                    </View>
                  ) },
                  { type: 'multiButton', label: t.remoteTypeMultiButton, img: REMOTE_MULTI_BTN_IMG, footer: (
                    <Text style={{ color: menuColors.textMuted, marginTop: 10, fontSize: 13 }}>
                      ↑↓ {t.functionForward} / {t.functionBack} · ← {t.functionUndo} · → {t.functionForward}
                    </Text>
                  ) },
                ].map((opt) => (
                  <View key={opt.type} style={{ marginBottom: 24, borderWidth: 1, borderColor: menuColors.border, borderRadius: 12, padding: 12, backgroundColor: menuColors.inputBg }}>
                    <Pressable
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
                      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTempRemoteControllerType(opt.type); }}
                    >
                      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: menuColors.primary, alignItems: 'center', justifyContent: 'center' }}>
                        {tempRemoteControllerType === opt.type ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: menuColors.primary }} /> : null}
                      </View>
                      <Text style={{ flex: 1, color: menuColors.text, fontSize: 16, fontWeight: '700' }}>{opt.label}</Text>
                    </Pressable>
                    <Image source={opt.img} style={{ width: '100%', height: 200, resizeMode: 'contain', marginTop: 14 }} />
                    {opt.footer}
                  </View>
                ))}
              </ScrollView>
            )}

{modalTab === 'shareMatch' && (
              <View style={{ flex: 1, minHeight: 0, width: '100%' }}>
                <ScrollView style={{ flex: 1, width: '100%' }} contentContainerStyle={{ paddingVertical: 4, paddingBottom: 24, flexGrow: 1 }} showsVerticalScrollIndicator={true}>
                  {friendsList.length === 0 ? (
                    <Text style={{ color: menuColors.textMuted, textAlign: 'center', marginTop: 20 }}>Henüz arkadaşın yok.</Text>
                  ) : (
                    friendsList.map((f, i) => {
                      const isSent = sentInvites.includes(f.uid);
                      const avatarUri = f.aiAvatarUrl || f.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png';
                      return (
                        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: menuColors.inputBg, padding: 12, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: menuColors.border }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                            <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShareMatchDetailUser(f); }}>
                              <Image source={{ uri: avatarUri }} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: menuColors.primary }} />
                            </Pressable>
                            <Text style={{ color: menuColors.text, fontSize: 16, fontWeight: 'bold', flex: 1 }} numberOfLines={1}>{f.name}</Text>
                          </View>
                          <Pressable 
                            style={{ backgroundColor: isSent ? menuColors.success : menuColors.primary, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0, marginLeft: 8 }}
                            onPress={async () => {
                              if (isSent) return;
                              try {
                                await addDoc(collection(db, 'friendRequests'), {
                                  senderId: auth.currentUser.uid,
                                  senderName: auth.currentUser.displayName,
                                  receiverId: f.uid,
                                  type: 'match_invite',
                                  roomId: roomId,
                                  timestamp: Date.now()
                                });
                                setSentInvites(prev => [...prev, f.uid]);
                                Alert.alert(t.success || "Başarılı", t.inviteSent);
                              } catch(e) {
                                console.log("Davet hatası:", e);
                              }
                            }}
                          >
                            {isSent ? (
                              <>
                                <Ionicons name="checkmark-circle" size={16} color="#000" />
                                <Text style={{ color: '#000', fontWeight: 'bold' }}>Gönderildi</Text>
                              </>
                            ) : (
                              <Text style={{ color: '#000', fontWeight: 'bold' }}>{t.sendInvite}</Text>
                            )}
                          </Pressable>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
                <UserDetailModal visible={!!shareMatchDetailUser} onClose={() => setShareMatchDetailUser(null)} user={shareMatchDetailUser} language={language} getFlag={getCountryFlag} />
              </View>
            )}

            {modalTab === 'menu' && (
              <ScrollView
                style={[styles.menuScrollView, isPortrait && { width: '100%', maxHeight: height * 0.78 }]}
                contentContainerStyle={styles.menuScrollContent}
                showsVerticalScrollIndicator
              >
                <View style={[styles.langRow, { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }]}>
                  <LanguageFlagPicker
                    value={language}
                    currentLang={language}
                    onSelect={(lang) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setLanguage(lang); AsyncStorage.setItem('@padel_language', lang); }}
                    compact
                    style={{ borderColor: menuColors.border }}
                  />
                  <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); toggleTheme(); }} style={{ paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, borderWidth: 2, borderColor: menuColors.border }}>
                    <Text style={{ fontSize: 20 }}>{theme === 'dark' ? '☀️' : '🌙'}</Text>
                  </Pressable>
                </View>
                <View style={styles.modalRow}>
                  <Text style={[styles.modalLabel, { color: menuColors.text }]}>{t.funnyMode}</Text>
                  <Switch value={isFunnyMode} onValueChange={(value) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIsFunnyMode(value); }} trackColor={{ false: menuColors.border, true: menuColors.primary }} thumbColor={theme === 'dark' ? '#ffffff' : '#f0f0f0'} />
                </View>

                {mode !== 'viewer' && (
                  <>
                    <View style={styles.modalRow}>
                      <Text style={[styles.modalLabel, { color: menuColors.text }]}>{t.remoteToggle}</Text>
                      <Switch value={isRemoteEnabled} onValueChange={(value) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIsRemoteEnabled(value); }} trackColor={{ false: menuColors.border, true: menuColors.primary }} thumbColor={theme === 'dark' ? '#ffffff' : '#f0f0f0'} />
                    </View>
                    {isRemoteEnabled && (
                      <Pressable style={({ pressed }) => [styles.modalButton, styles.modalButtonNewMatch, pressed && styles.modalButtonPressed, { marginBottom: 16, borderColor: menuColors.primary, backgroundColor: menuColors.primary + '26' }]} onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setTempIsRemoteEnabled(isRemoteEnabled);
                        setTempRemoteControllerType(remoteControllerType);
                        setModalTab('remoteSettings');
                      }}>
                        <Text style={[styles.modalButtonText, { color: menuColors.primary }]}>{t.remoteSettings}</Text>
                      </Pressable>
                    )}
                  </>
                )}

                <View style={[styles.menuGrid, { justifyContent: 'center', gap: 12 }]}>
                  <Pressable style={({ pressed }) => [styles.menuGridButton, pressed && styles.modalButtonPressed, { justifyContent: 'center', backgroundColor: menuColors.inputBg, borderColor: menuColors.border }]} onPress={() => setModalTab('matchDetails')}>
                    <Ionicons name="list" size={32} color={menuColors.primary} />
                  </Pressable>
                  <Pressable style={({ pressed }) => [styles.menuGridButton, pressed && styles.modalButtonPressed, { justifyContent: 'center', backgroundColor: menuColors.inputBg, borderColor: menuColors.border }]} onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    personalizationSnapshotRef.current = { customTeamNameBlue, customTeamNameRed, scoreboardBackgroundColor, swapSideGames: [...swapSideGames], gamesToWinSet, isMiniGameActive, miniGameCount, miniGamePointsToWin };
                    setModalTab('personalization');
                  }}>
                    <Ionicons name="color-palette" size={32} color={menuColors.primary} />
                  </Pressable>
                </View>

                {state.isMatchActive && (
                  <Pressable style={({ pressed }) => [styles.modalButton, styles.modalButtonResume, pressed && styles.modalButtonPressed, { borderColor: menuColors.border, backgroundColor: menuColors.inputBg }]} onPress={handleResumeMatch}>
                    <Text style={[styles.modalButtonText, { color: menuColors.text }]}>{t.resume}</Text>
                  </Pressable>
                )}

                {mode !== 'viewer' && (
                  <Pressable style={({ pressed }) => [styles.modalButton, styles.modalButtonNewMatch, pressed && styles.modalButtonPressed, { borderColor: menuColors.primary, backgroundColor: menuColors.primary + '26' }]} onPress={handleNewMatch}>
                    <Text style={[styles.modalButtonText, { color: menuColors.primary }]}>{t.newMatch}</Text>
                  </Pressable>
                )}

                <Pressable 
                  style={({ pressed }) => [styles.modalButton, { borderColor: menuColors.danger, backgroundColor: menuColors.danger + '26', marginTop: 10 }, pressed && styles.modalButtonPressed]} 
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    const hasOngoingMatch = state.matchSetupComplete && (
                      state.leftGames > 0 || state.rightGames > 0 || state.leftSets > 0 || state.rightSets > 0 ||
                      (state.pointLog && state.pointLog.length > 0)
                    );

                    const doLeave = () => {
                      setMenuVisible(false);
                      ScreenOrientation.unlockAsync().catch(() => {});

                      if (hasOngoingMatch) {
                        const cur = stateRef.current;
                        const participants = [...new Set([...(cur.participantUids || []), auth.currentUser?.uid].filter(Boolean))];
                        const incomplete = {
                          ...cur,
                          endTime: null,
                          lastUpdatedAt: Date.now(),
                          status: 'active',
                          participants,
                        };
                        mergePastMatchesIntoStorage((prev) => {
                          const filtered = prev.filter((m) => !isSameStoredMatch(m, incomplete));
                          return [incomplete, ...filtered];
                        });
                        if (auth.currentUser) {
                          const docId = getMatchFirestoreDocId(incomplete);
                          setDoc(doc(db, 'users', auth.currentUser.uid, 'matchHistory', docId), incomplete, { merge: true }).catch(() => {});
                        }
                      }
                      if (mode === 'host' && roomId) {
                        try {
                          remove(ref(rtdb, `matches/${roomId}`)).catch(() => {});
                        } catch (e) {}
                      }

                      setTimeout(() => {
                        navigation.reset({
                          index: 0,
                          routes: [{ name: auth.currentUser ? 'LobbyScreen' : 'LoginScreen' }],
                        });
                      }, 300);
                    };

                    if (hasOngoingMatch) {
                      Alert.alert(
                        t.exitMatchConfirmTitle,
                        t.exitMatchConfirmMessage,
                        [
                          { text: t.cancel, style: 'cancel' },
                          { text: t.confirm, style: 'destructive', onPress: doLeave }
                        ]
                      );
                    } else {
                      doLeave();
                    }
                  }}
                >
                  <Text style={[styles.modalButtonText, { color: menuColors.danger }]}>
                    {t.returnToLobby}
                  </Text>
                </Pressable>

              </ScrollView>
            )}

            {modalTab === 'personalization' && (
              <ScrollView style={[styles.menuScrollView, isPortrait && { maxHeight: '100%', flex: 1 }]} contentContainerStyle={styles.menuScrollContent}>
                {mode !== 'viewer' && (
                  <View style={styles.scoreModeSection}>
                    <Text style={[styles.modalLabel, { color: menuColors.text }]}>{t.scoreMode}</Text>
                    <View style={styles.scoreModeRow}>
                      {Object.values(SCORE_MODES).map((scoreModeType) => (
                        <Pressable key={scoreModeType} style={[ styles.scoreModeButton, { borderColor: menuColors.border, backgroundColor: menuColors.inputBg }, state.scoreMode === scoreModeType && { borderColor: menuColors.primary, backgroundColor: menuColors.primary + '26' } ]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setState((prev) => ({ ...prev, scoreMode: scoreModeType })); }}>
                          <Text style={[styles.scoreModeText, { color: menuColors.textMuted }, state.scoreMode === scoreModeType && { color: menuColors.primary }]}>{scoreModeType === 'classic' ? t.classic : scoreModeType === 'star' ? t.starPoint : t.goldenPoint}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
                <View style={styles.setupSection}>
                  <Text style={[styles.setupLabel, { color: menuColors.text }]}>{t.scoreboardBackground}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
                    {SCOREBOARD_BG_COLORS.map((color) => (
                      <Pressable key={color} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setScoreboardBackgroundColor(color); }} style={[ { width: 40, height: 40, borderRadius: 20, backgroundColor: color, borderWidth: 3, borderColor: scoreboardBackgroundColor === color ? menuColors.primary : menuColors.border }, ]} />
                    ))}
                  </View>
                </View>
                {mode !== 'viewer' && (
                  <>
                    <View style={styles.modalRow}>
                      <Text style={[styles.modalLabel, { color: menuColors.text }]}>{t.miniGame}</Text>
                      <Switch value={isMiniGameActive} onValueChange={(value) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIsMiniGameActive(value); }} trackColor={{ false: menuColors.border, true: menuColors.primary }} thumbColor={theme === 'dark' ? '#ffffff' : '#f0f0f0'} />
                    </View>
                    {isMiniGameActive && (
                      <>
                        <View style={styles.setupSection}>
                          <Text style={[styles.setupLabel, { color: menuColors.text }]}>{t.numberOfGames}</Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Pressable key={n} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMiniGameCount(n); }} style={[ styles.scoreModeButton, { borderColor: menuColors.border, backgroundColor: menuColors.inputBg }, miniGameCount === n && { borderColor: menuColors.primary, backgroundColor: menuColors.primary + '26' }, { minWidth: 44 } ]}>
                                <Text style={[styles.scoreModeText, { color: menuColors.textMuted }, miniGameCount === n && { color: menuColors.primary }]}>{n}</Text>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                        <View style={styles.setupSection}>
                          <Text style={[styles.setupLabel, { color: menuColors.text }]}>{t.pointsToWin}</Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                            {[5, 7, 11, 15, 21].map((n) => (
                              <Pressable key={n} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMiniGamePointsToWin(n); }} style={[ styles.scoreModeButton, { borderColor: menuColors.border, backgroundColor: menuColors.inputBg }, miniGamePointsToWin === n && { borderColor: menuColors.primary, backgroundColor: menuColors.primary + '26' }, { minWidth: 44 } ]}>
                                <Text style={[styles.scoreModeText, { color: menuColors.textMuted }, miniGamePointsToWin === n && { color: menuColors.primary }]}>{n}</Text>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      </>
                    )}
                    <View style={[styles.setupSection, isMiniGameActive && { opacity: 0.3 }, isMiniGameActive && { pointerEvents: 'none' }]}>
                      <Text style={[styles.setupLabel, { color: menuColors.text }]}>{t.swapSideAfterGames}</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => {
                          const checked = swapSideGames.includes(n);
                          return (
                            <Pressable key={n} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSwapSideGames(prev => checked ? prev.filter(g => g !== n) : [...prev, n].sort((a, b) => a - b)); }} style={[ { width: 36, height: 36, borderRadius: 8, borderWidth: 2, borderColor: checked ? menuColors.primary : menuColors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: checked ? menuColors.primary + '26' : 'transparent' }, ]}>
                              <Text style={{ color: checked ? menuColors.primary : menuColors.textMuted, fontWeight: '700', fontSize: 14 }}>{n}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                    <View style={[styles.setupSection, isMiniGameActive && { opacity: 0.3 }, isMiniGameActive && { pointerEvents: 'none' }]}>
                      <Text style={[styles.setupLabel, { color: menuColors.text }]}>{t.gamesPerSet}</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <Pressable key={n} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setGamesToWinSet(n); }} style={[ styles.scoreModeButton, { borderColor: menuColors.border, backgroundColor: menuColors.inputBg }, gamesToWinSet === n && { borderColor: menuColors.primary, backgroundColor: menuColors.primary + '26' }, { minWidth: 44 }, ]}>
                            <Text style={[styles.scoreModeText, { color: menuColors.textMuted }, gamesToWinSet === n && { color: menuColors.primary }]}>{n}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </>
                )}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, width: '100%' }}>
                  <Pressable style={({ pressed }) => [styles.modalButton, { flex: 1, marginBottom: 0, backgroundColor: menuColors.inputBg, borderColor: menuColors.border }, pressed && styles.modalButtonPressed]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setCustomTeamNameBlue(''); setCustomTeamNameRed(''); setScoreboardBackgroundColor(DEFAULT_SCOREBOARD_BG); if(mode !== 'viewer'){ setSwapSideGames(DEFAULT_SWAP_SIDE_GAMES); setGamesToWinSet(DEFAULT_GAMES_TO_WIN_SET); setIsMiniGameActive(false); setMiniGameCount(2); setMiniGamePointsToWin(7); } }}>
                    <Text style={[styles.modalButtonText, { color: menuColors.text }]}>{t.resetToDefault}</Text>
                  </Pressable>
                  <Pressable style={({ pressed }) => [styles.modalButton, { flex: 1, marginBottom: 0, borderColor: menuColors.border, backgroundColor: menuColors.inputBg }, pressed && styles.modalButtonPressed]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); const snap = personalizationSnapshotRef.current; if (snap) { setCustomTeamNameBlue(snap.customTeamNameBlue); setCustomTeamNameRed(snap.customTeamNameRed); setScoreboardBackgroundColor(snap.scoreboardBackgroundColor); if (snap.swapSideGames && mode !== 'viewer') setSwapSideGames(snap.swapSideGames); if (snap.gamesToWinSet != null && mode !== 'viewer') setGamesToWinSet(snap.gamesToWinSet); if (snap.isMiniGameActive != null) setIsMiniGameActive(snap.isMiniGameActive); if (snap.miniGameCount != null) setMiniGameCount(snap.miniGameCount); if (snap.miniGamePointsToWin != null) setMiniGamePointsToWin(snap.miniGamePointsToWin); } setModalTab('menu'); }}>
                    <Text style={[styles.modalButtonText, { color: menuColors.text }]}>{t.cancel}</Text>
                  </Pressable>
                  <Pressable style={({ pressed }) => [styles.modalButton, { flex: 1, marginBottom: 0, borderColor: menuColors.primary, backgroundColor: menuColors.primary + '26' }, pressed && styles.modalButtonPressed]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setModalTab('menu'); }}>
                    <Text style={[styles.modalButtonText, { color: menuColors.primary }]}>{t.ok}</Text>
                  </Pressable>
                </View>
              </ScrollView>
            )}

            {modalTab === 'matchDetails' && (
              <MatchDetailsPanel
                matchState={state}
                language={language}
                customTeamNameBlue={customTeamNameBlue}
                customTeamNameRed={customTeamNameRed}
                getPlayerDetails={getPlayerDetails}
                getCurrentServerName={getCurrentServerName}
                treatAsLive={!state.matchWinner}
              />
            )}

          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  topRightRow: { position: 'absolute', top: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 100 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  menuIconWrap: { shadowColor: '#ffffff', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.9, shadowRadius: 8, elevation: 8 },
  menuIconWrapLightBg: { shadowColor: '#333333', shadowOpacity: 0.4 },
  mainRow: { flex: 1, flexDirection: 'row' },
  half: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dividerWrap: { width: 20, justifyContent: 'center', alignItems: 'center', position: 'relative', overflow: 'visible' },
  divider: { width: 2, backgroundColor: '#ffffff', position: 'absolute', left: 9, top: 0, bottom: 0 },
  lastPointBall: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: '#d4b896', top: '50%', marginTop: -7 },
  lastPointBallLeft: { left: -12 },
  lastPointBallRight: { right: -12 },
  scoreNumberWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  scoreText: { fontWeight: '900', textAlign: 'center' },
  neonBlueGlow: { position: 'absolute', left: 0, right: 0, color: '#00d4ff', textShadowColor: '#00d4ff', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 20 },
  neonBlueBorder: { position: 'absolute', left: 0, right: 0, color: '#00d4ff', textShadowColor: '#00d4ff', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2, transform: [{ scale: 1.05 }] },
  neonBlueOuterBorder: { position: 'absolute', left: 0, right: 0, color: '#0033AB', textShadowColor: '#002060', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2, transform: [{ scale: 1.09 }] },
  neonRedGlow: { position: 'absolute', left: 0, right: 0, color: '#ff3366', textShadowColor: '#ff3366', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 20 },
  neonRedBorder: { position: 'absolute', left: 0, right: 0, color: '#ff3366', textShadowColor: '#ff3366', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2, transform: [{ scale: 1.05 }] },
  neonRedOuterBorder: { position: 'absolute', left: 0, right: 0, color: '#800000', textShadowColor: '#800000', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2, transform: [{ scale: 1.09 }] },
  neonForeground: { color: '#ffffff', textShadowColor: '#ffffff', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 4 },
  centralGamesRow: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', paddingTop: 16, paddingHorizontal: 0, zIndex: 10 },
  completedSetsStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 88,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    zIndex: 10,
    paddingHorizontal: 12,
  },
  completedSetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  completedSetChipTextBlue: { color: '#00d4ff', fontSize: 15, fontWeight: '800' },
  completedSetChipDash: { color: 'rgba(255,255,255,0.75)', marginHorizontal: 6, fontWeight: '700', fontSize: 15 },
  completedSetChipTextRed: { color: '#ff3366', fontSize: 15, fontWeight: '800' },
  centralSetsRow: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', paddingBottom: 16, paddingHorizontal: 0, zIndex: 10 },
  centralHalf: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  centralHalfLeft: { justifyContent: 'flex-end', marginRight: 12 },
  centralHalfRight: { justifyContent: 'flex-start', marginLeft: 12 },
  celebrationOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  celebrationTitle: { fontSize: 48, fontWeight: '800', color: '#ffffff', textShadowColor: '#ffffff', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 20, marginBottom: 12 },
  celebrationHint: { fontSize: 16, color: 'rgba(255,255,255,0.7)' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  /** Alt menüler (kumanda ayarları vb.) dikey modda tam ekran dolsun */
  modalOverlayFullscreenPortrait: { justifyContent: 'flex-start', alignItems: 'stretch', padding: 0 },
  modalContent: { width: '100%', maxWidth: 280, alignItems: 'center', backgroundColor: '#111', borderRadius: 24, padding: 16 },
  modalContentFullscreen: { width: '100%', maxWidth: '100%', flex: 1, minHeight: 0, borderRadius: 0, padding: 24, paddingTop: 30 },
  modalContentPortraitFill: { alignSelf: 'stretch', width: '100%' },
  modalHeader: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  backButton: { position: 'absolute', left: 0 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#ffffff', letterSpacing: 1 },
  langRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  langButton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)', minWidth: 44, alignItems: 'center' },
  langButtonSelected: { borderColor: '#00d4ff', backgroundColor: 'rgba(0, 212, 255, 0.15)' },
  langButtonText: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  langButtonTextSelected: { color: '#00d4ff' },
  modalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 16, paddingVertical: 4 },
  modalLabel: { fontSize: 16, fontWeight: '600', color: '#ffffff' },
  scoreModeSection: { width: '100%', marginBottom: 16 },
  scoreModeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  scoreModeButton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.05)', flexGrow: 1, alignItems: 'center' },
  scoreModeButtonSelected: { borderColor: '#00d4ff', backgroundColor: 'rgba(0, 212, 255, 0.15)' },
  scoreModeText: { fontSize: 12, color: 'rgba(255,255,255,0.6)', fontWeight: '600' },
  scoreModeTextSelected: { color: '#00d4ff', fontWeight: '700' },
  menuGrid: { flexDirection: 'row', width: '100%', gap: 10, marginBottom: 16 },
  menuGridButton: { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 12, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  menuGridButtonText: { color: '#ffffff', fontSize: 11, fontWeight: '600' },
  modalButton: { width: '100%', paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 8, borderWidth: 2 },
  modalButtonResume: { borderColor: 'rgba(255, 255, 255, 0.6)', backgroundColor: 'rgba(255, 255, 255, 0.06)' },
  modalButtonNewMatch: { borderColor: '#00d4ff', backgroundColor: 'rgba(0, 212, 255, 0.06)' },
  modalButtonPressed: { opacity: 0.7 },
  modalButtonText: { fontSize: 15, fontWeight: '700', letterSpacing: 1 },
  neonWhiteText: { color: '#ffffff', textShadowColor: 'rgba(255, 255, 255, 0.8)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 },
  neonCyanText: { color: '#00d4ff', textShadowColor: 'rgba(0, 212, 255, 0.9)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 },
  menuScrollView: { width: '100%', maxHeight: 320 },
  menuScrollContent: { paddingVertical: 4 },
  setupModalRoot: { flex: 1 },
  setupModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16 },
  setupModalContent: { width: '100%', maxWidth: 400, maxHeight: '90%', backgroundColor: '#111', borderRadius: 24, padding: 20, flex: 1, minHeight: 0 },
  setupInputAddPlayer: { backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', paddingVertical: 6, paddingHorizontal: 10, fontSize: 13, minHeight: 40 },
  setupScrollContent: { paddingBottom: 40 },
  setupSection: { width: '100%', marginBottom: 16 },
  setupPlayersTitle: { textAlign: 'center', marginBottom: 12 },
  setupLabel: { color: '#ffffff', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  setupInputRow: { flexDirection: 'row', gap: 10 },
  setupRedRow: { marginTop: 30 },
  setupInput: { flex: 1, color: '#1a1a1a', padding: 12, borderRadius: 8, fontSize: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  setupInputBlue: { backgroundColor: '#4da6ff' },
  setupInputRed: { backgroundColor: '#ff5555' },
  setupPlayerBox: { position: 'relative', justifyContent: 'center', alignItems: 'center', minHeight: 40 },
  setupPlayerBoxSide: { flex: 1, minWidth: 0 },
  setupPlayerRow: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  setupServeBallBetween: { width: 44, justifyContent: 'center', alignItems: 'center' },
  setupPlayerSideLabel: { position: 'absolute', top: 2, left: 5, fontSize: 9, color: 'rgba(0,0,0,0.55)', fontWeight: '700' },
  setupPlayerName: { fontSize: 13, fontWeight: 'bold' },
  setupPlayersGrid: { width: '100%' },
  setupPlayersGridRow: { flexDirection: 'row', gap: 15 },
  setupPlayersGridCell: { flex: 1, minWidth: 0 },
  setupPlayersGridBallRow: { height: 44, justifyContent: 'center' },
  setupServeBallTarget: { justifyContent: 'center', alignItems: 'center' },
  setupTwoColRow: { flexDirection: 'row', alignItems: 'stretch', gap: 15 },
  setupCol: { flex: 1, minWidth: 0 },
  setupPlayerBoxSecond: { marginTop: 8 },
  setupBallStrip: { width: 44, flexDirection: 'row', alignItems: 'stretch' },
  setupBallStripHalf: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  serverRow: { flexDirection: 'row', gap: 10 },
  serverOption: { flex: 1, padding: 12, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
  serverOptionBlue: { borderColor: 'rgba(77,166,255,0.4)' },
  serverOptionRed: { borderColor: 'rgba(255,85,85,0.4)' },
  serverOptionSelectedBlue: { borderColor: '#4da6ff', backgroundColor: 'rgba(77,166,255,0.25)', borderWidth: 2 },
  serverOptionSelectedRed: { borderColor: '#ff5555', backgroundColor: 'rgba(255,85,85,0.25)', borderWidth: 2 },
  serverOptionText: { fontWeight: '600' },
  serverOptionTextDim: { color: 'rgba(255,255,255,0.4)' },
  serverOptionTextSelectedBlue: { color: '#4da6ff', fontWeight: '700' },
  serverOptionTextSelectedRed: { color: '#ff5555', fontWeight: '700' },
  serveBall: { position: 'absolute', zIndex: 20 },
  serveBallTopLeft: { top: 10, left: -20 },
  serveBallBottomLeft: { bottom: 10, left: -20 },
  serveBallTopRight: { top: 10, right: -20 },
  serveBallBottomRight: { bottom: 10, right: -20 },
  serverNameMiniLeft: { color: '#888888', fontSize: 10, fontWeight: '700', marginLeft: 6 },
  serverNameMiniRight: { color: '#888888', fontSize: 10, fontWeight: '700', marginRight: 6 },
  serverIndicatorWrap: { position: 'absolute', zIndex: 25, flexDirection: 'row', alignItems: 'center' },
  serverIndicator_topLeft: { top: 35, left: 16 },
  serverIndicator_topRight: { top: 35, right: 16 },
  serverIndicator_bottomLeft: { bottom: 40, left: 16 },
  serverIndicator_bottomRight: { bottom: 40, right: 16 },
  serverIndicatorInner: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  serverIndicatorBall: { width: 48, height: 48 },
  serverIndicatorPill: { backgroundColor: '#0d3d0d', borderRadius: 16, paddingVertical: 4, paddingHorizontal: 12, maxWidth: 245 },
  serverIndicatorText: { color: '#ccff00', fontSize: 15, fontWeight: '800', letterSpacing: 0.5 },
  roomBadge: { position: 'absolute', top: 20, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.6)', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, zIndex: 100 },
  roomBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 14, letterSpacing: 1 },
  recLightContainer: { position: 'absolute', top: 30, left: '50%', width: 24, marginLeft: -12, alignItems: 'center', zIndex: 5 },
  recLight: { width: 12, height: 12, borderRadius: 6, shadowColor: '#ff3366', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 8, elevation: 5 },
  viewerDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#39FF14', marginTop: 5, shadowColor: '#39FF14', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 4, elevation: 3 },

  // YENİ: TV BROADCAST INTRO STİLLERİ
  introOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000', zIndex: 9999, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  introTeamContainer: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 20 },
  introTeamLeft: { paddingRight: 40 },
  introTeamRight: { paddingLeft: 40 },
  introVsContainer: { position: 'absolute', left: '50%', top: '50%', marginLeft: -40, marginTop: -40, width: 80, height: 80, zIndex: 10 },
  introVsDiamond: { width: 80, height: 80, backgroundColor: '#000', transform: [{ rotate: '45deg' }], justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff' },
  introVsText: { color: '#ccff00', fontSize: 32, fontWeight: '900', fontStyle: 'italic', transform: [{ rotate: '-45deg' }] },
  introGoButtonWrap: { position: 'absolute', bottom: -70, alignSelf: 'center', zIndex: 11 },
  introGoButton: { backgroundColor: '#ccff00', paddingVertical: 10, paddingHorizontal: 30, borderRadius: 25, shadowColor: '#ccff00', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 10, elevation: 5, minWidth: 100, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  introGoButtonText: { color: '#000000', fontSize: 18, fontWeight: '900', fontStyle: 'italic', letterSpacing: 1 },
  introBackButton: { position: 'absolute', top: 25, left: 30, zIndex: 100, padding: 8, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 25 },
  introPlayerCard: { alignItems: 'center', justifyContent: 'center' },
  introAvatar: { width: 140, height: 180, marginBottom: 10 },
  introPlayerInfo: { backgroundColor: 'rgba(255,255,255,0.1)', paddingVertical: 6, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center', minWidth: 100 },
  introPlayerName: { fontSize: 18, fontWeight: '900', textTransform: 'uppercase', marginBottom: 4 },
  introPlayerDetail: { color: '#aaa', fontSize: 14, fontWeight: 'bold' },
});