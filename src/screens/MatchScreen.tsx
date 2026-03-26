// @ts-nocheck — Kritik maç ekranı: kademeli TS sıkılaştırması öncesi bu dosyada tam tip denetimi kapalı (mantık değişmez).
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet, Text, View, Pressable, useWindowDimensions, Animated, Modal,
  Switch, ScrollView, TextInput, KeyboardAvoidingView, Platform, Alert, Image
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
// @ts-ignore
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import * as Constants from 'expo-constants';
import { Audio } from 'expo-av';
import ConfettiCannon from 'react-native-confetti-cannon';
import { useKeepAwake } from 'expo-keep-awake'; 
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
// import { VolumeManager } from 'react-native-volume-manager';

import { doc, setDoc, onSnapshot, getDoc, collection, addDoc, updateDoc } from 'firebase/firestore';
import { ref, onValue, update, set, remove } from 'firebase/database';
import { auth, db, rtdb } from '../services/firebase';
import { UserProfile, MatchData } from '../types';
import { funnyPhrases } from '../utils/funnyPhrases';
import MatchIntro from '../components/MatchIntro';
import UserDetailModal from '../components/UserDetailModal';
import LanguageFlagPicker from '../components/LanguageFlagPicker';
import { useTheme, themeColors, useThemeToggle } from '../context/ThemeContext';
import { LEVEL_ASSESSMENT_I18N } from '../i18n/levelAssessment';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { mergeAllUserMatchSettings } from '../utils/matchUserSettings';

function deriveMatchStatus(s) {
  if (!s) return 'standby';
  if (s.matchWinner) return 'completed';
  if (s.isMatchActive) return 'active';
  return 'standby';
}

function generateNewMatchId() {
  return Date.now().toString() + Math.random().toString(36).substring(7);
}

function isSameStoredMatch(m, ref) {
  if (ref.matchId && m.matchId) return m.matchId === ref.matchId;
  return m.startTime === ref.startTime;
}

function getMatchFirestoreDocId(s) {
  if (s && s.matchId != null && String(s.matchId).trim() !== '') return String(s.matchId).trim();
  return String(s.startTime);
}

const PAST_MATCHES_KEY = '@padel_pastMatches';

async function mergePastMatchesIntoStorage(updater) {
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

let speechToken = 0;
const smartSpeak = async (fullText, speechCode, langCode) => {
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

const smartAnnounce = async (_audioKeys, fullText, speechCode, langCode, _isFunnyMode) => {
  // Skor / maç seslendirmeleri yalnızca Siri (TTS); assets/Sounds MP3 zinciri kaldırıldı
  return smartSpeak(fullText, speechCode, langCode);
};

const i18n = {
  en: {
    menu: 'Menu', newMatch: 'New Match', resume: 'Resume Match', funnyMode: 'Funny Mode',
    mute: 'Mute', matchWonBy: 'Match won by', blue: 'Blue', red: 'Red', game: 'Game', set: 'Set',
    all: 'All', team: 'Team', gamesNow: 'Games are now', setsNow: 'Sets are now',
    blueWins: 'BLUE WINS!', redWins: 'RED WINS!', newMatchHint: 'Menu → New Match to reset',
    gamesLabel: 'GAMES', setsLabel: 'SETS', activeSet: 'Active set', scoreUndone: 'Score undone. Sets', to: 'to',
    score: 'Score', matchDetails: 'Match Details', recentMatches: 'Recent Matches',
    noRecentMatches: 'No recent matches', matchStart: 'Start', duration: 'Duration',
    history: 'History', statistics: 'Statistics', back: 'Back', close: 'Close',
    scoreMode: 'Score Mode', classic: 'Advantage (Classic)', starPoint: 'Star Point',
    goldenPoint: 'Golden Point (No Ad)', deuce: 'Deuce', advantage: 'Advantage',
    tieBreak: 'Tie-break', love: 'Love', draw: 'Draw', goldenPt: 'Golden Point',
    starPt: 'Star Point', players: 'Players', redTeam: 'Red Team', blueTeam: 'Blue Team',
    server: 'Server', startMatch: 'Start Match', swapSides: 'Teams, please change sides',
    remoteMode: 'Remote Mode', modeA: 'Mode A (Double=Blue)', modeB: 'Mode B (Hold=Blue)',
    gamePoint: 'Game point for', setPoint: 'Set point for', matchPoint: 'Match point for',
    speechCode: 'en-US', personalization: 'Personalization', teamNameBlueLabel: 'Blue team name', 
    teamNameRedLabel: 'Red team name', scoreboardBackground: 'Scoreboard background', 
    wins: 'WINS!', resetToDefault: 'Reset to default', ok: 'OK', cancel: 'Cancel', 
    swapSideAfterGames: 'Change sides after game', gamesPerSet: 'Games per set',
    selectPlayer: 'Select Player', addNewPlayer: 'Add New Player', add: 'Add',
    playerExists: 'This player is already in your pool.', noPlayers: 'No players saved yet. Add one above!',
    firstServeQuestion: 'Who serves first?', firstServeHint: 'The right player of the selected team will start serving!',
    leftLabel: 'LEFT', rightLabel: 'RIGHT',
    returnToLobby: 'Return to Lobby', returnToHome: 'Back to Home',
    exitMatchConfirmTitle: 'Leave match?', exitMatchConfirmMessage: 'You will exit the match in progress. Are you sure?', confirm: 'Yes',
    missingPlayerTitle: 'Missing Player', missingPlayerMessage: 'Please select all four players from the pool before starting.',
    roomClosedTitle: 'Room Closed', roomClosedMessage: 'The host has left the room.',
    deletePlayerTitle: 'Delete', deletePlayerConfirm: '%s will be deleted?', delete: 'Delete', error: 'Error',
    resetMatchConfirmTitle: 'Reset match?', resetMatchConfirmMessage: 'Your current match will be reset. Are you sure?',
    incompleteMatch: 'Incomplete', continueMatch: 'Continue match', deleteMatch: 'Delete match',
    copied: 'Copied', shareMatch: 'Share Match', inviteSent: 'Invite Sent', sendInvite: 'Invite', teams: 'Teams', tapForDetails: 'Tap to see details',
    remoteSettings: 'Remote Settings', remoteToggle: 'Remote Control', oneButtonRemote: 'One-Button Remote', multiButtonRemote: 'Multi-Button Remote', smartwatchRemote: 'Smart Watch', multiButtonComingSoon: 'Coming soon...', miniGame: 'Mini Game', numberOfGames: 'Number of games', pointsToWin: 'Points to win',
    settingsModalBackDiscard: 'Back (Discard)', settingsModalSave: 'Save',
    remoteTypeOneButton: 'One-Button Remote', remoteTypeTwoButton: 'Two-Button Remote', remoteTypeMultiButton: 'Multi-Button Remote',
    functionPoint: 'Point', functionRedPoint: 'Red Point', functionBluePoint: 'Blue Point', functionUndo: 'Undo', functionForward: 'Forward', functionBack: 'Back',
    undoPatternDescription: 'Undo: hold Volume Down for 2 seconds',
    ...LEVEL_ASSESSMENT_I18N.en,
  },
  es: {
    menu: 'Menú', newMatch: 'Nuevo Partido', resume: 'Continuar Partido', funnyMode: 'Modo Divertido',
    mute: 'Silenciar', matchWonBy: 'Partido ganado por', blue: 'Azul', red: 'Rojo', game: 'Juego', set: 'Set',
    all: 'Iguales', team: 'Equipo', gamesNow: 'Juegos', setsNow: 'Sets', blueWins: '¡AZUL GANA!',
    redWins: '¡ROJO GANA!', newMatchHint: 'Menú → Nuevo Partido para reiniciar', gamesLabel: 'JUEGOS',
    setsLabel: 'SETS', activeSet: 'Set activo', scoreUndone: 'Anulado. Sets', to: 'a', score: 'Puntuación',
    matchDetails: 'Detalles del Partido', recentMatches: 'Partidos Recientes',
    noRecentMatches: 'No hay partidos recientes', matchStart: 'Inicio', duration: 'Duración',
    history: 'Historial', statistics: 'Estadísticas', back: 'Volver', close: 'Cerrar',
    scoreMode: 'Modo de Puntuación', classic: 'Ventaja (Clásico)', starPoint: 'Punto Estrella',
    goldenPoint: 'Punto de Oro', deuce: 'Iguales', advantage: 'Ventaja', tieBreak: 'Tie-break',
    love: 'Cero', draw: 'Empate', goldenPt: 'Punto de Oro', starPt: 'Punto Estrella',
    players: 'Jugadores', redTeam: 'Equipo Rojo', blueTeam: 'Equipo Azul', server: 'Servidor',
    startMatch: 'Empezar Partido', swapSides: 'Equipos, cambien de lado',
    remoteMode: 'Modo Remoto', modeA: 'Modo A (Doble=Azul)', modeB: 'Modo B (Mantener=Azul)',
    gamePoint: 'Punto de juego para', setPoint: 'Punto de set para', matchPoint: 'Punto de partido para',
    speechCode: 'es-ES', personalization: 'Personalización', teamNameBlueLabel: 'Nombre equipo azul', 
    teamNameRedLabel: 'Nombre equipo rojo', scoreboardBackground: 'Fondo del marcador', 
    wins: '¡GANA!', resetToDefault: 'Restablecer', ok: 'OK', cancel: 'Cancelar', 
    swapSideAfterGames: 'Cambiar lado después del juego', gamesPerSet: 'Juegos por set',
    selectPlayer: 'Seleccionar Jugador', addNewPlayer: 'Añadir Nuevo Jugador', add: 'Añadir',
    playerExists: 'Este jugador ya está en tu lista.', noPlayers: 'No hay jugadores guardados.',
    firstServeQuestion: '¿Quién saca primero?', firstServeHint: '¡El jugador derecho del equipo seleccionado sacará!',
    leftLabel: 'IZQ', rightLabel: 'DER',
    returnToLobby: 'Volver al Lobby', returnToHome: 'Volver al Inicio',
    exitMatchConfirmTitle: '¿Salir del partido?', exitMatchConfirmMessage: 'Saldrás del partido en curso. ¿Estás seguro?', confirm: 'Sí',
    missingPlayerTitle: 'Jugador faltante', missingPlayerMessage: 'Selecciona los cuatro jugadores del grupo antes de empezar.',
    roomClosedTitle: 'Sala cerrada', roomClosedMessage: 'El anfitrión ha abandonado la sala.',
    deletePlayerTitle: 'Eliminar', deletePlayerConfirm: '¿Se eliminará a %s?', delete: 'Eliminar', error: 'Error',
    resetMatchConfirmTitle: '¿Reiniciar partido?', resetMatchConfirmMessage: 'Tu partido actual se reiniciará. ¿Estás seguro?',
    incompleteMatch: 'Incompleto', continueMatch: 'Continuar partido', deleteMatch: 'Eliminar partido',
    copied: 'Copiado', shareMatch: 'Compartir', inviteSent: 'Invitación enviada', sendInvite: 'Invitar', teams: 'Equipos', tapForDetails: 'Toca para ver detalles',
    remoteSettings: 'Ajustes de mando', remoteToggle: 'Mando a distancia', oneButtonRemote: 'Mando de un botón', multiButtonRemote: 'Mando multibotón', smartwatchRemote: 'Reloj inteligente', multiButtonComingSoon: 'Próximamente...', miniGame: 'Mini juego', numberOfGames: 'Número de juegos', pointsToWin: 'Puntos para ganar',
    settingsModalBackDiscard: 'Atrás (Descartar)', settingsModalSave: 'Guardar',
    remoteTypeOneButton: 'Mando de un botón', remoteTypeTwoButton: 'Mando de dos botones', remoteTypeMultiButton: 'Mando multibotón',
    functionPoint: 'Punto', functionRedPoint: 'Punto rojo', functionBluePoint: 'Punto azul', functionUndo: 'Deshacer', functionForward: 'Adelante', functionBack: 'Atrás',
    undoPatternDescription: 'Deshacer: mantén bajar volumen 2 segundos',
  },
  tr: {
    menu: 'Menü', newMatch: 'Yeni Maç', resume: 'Oyuna Dön', funnyMode: 'Eğlence Modu',
    mute: 'Sessiz', matchWonBy: 'Maçı kazanan', blue: 'Mavi', red: 'Kırmızı', game: 'Oyun', set: 'Set',
    all: 'Berabere', team: 'Takım', gamesNow: 'Oyunlar', setsNow: 'Setler', blueWins: 'MAVİ KAZANDI!',
    redWins: 'KIRMIZI KAZANDI!', newMatchHint: 'Sıfırlamak için Menü → Yeni Maç', gamesLabel: 'OYUN',
    setsLabel: 'SET', activeSet: 'Aktif set', scoreUndone: 'Geri alındı. Setler', to: '-', score: 'Skor',
    matchDetails: 'Maç Detayları', recentMatches: 'Son Maçlar', noRecentMatches: 'Henüz maç yok',
    matchStart: 'Başlangıç', duration: 'Süre', history: 'Geçmiş', statistics: 'İstatistikler',
    back: 'Geri', close: 'Kapat', scoreMode: 'Skor Modu', classic: 'Avantaj (Klasik)',
    starPoint: 'Yıldız Puanı', goldenPoint: 'Altın Puan', deuce: 'Berabere', advantage: 'Avantaj',
    tieBreak: 'Tie-break', love: 'Sıfır', draw: 'Berabere', goldenPt: 'Altın Puan', starPt: 'Yıldız Puanı',
    players: 'Oyuncular', redTeam: 'Kırmızı Takım', blueTeam: 'Mavi Takım', server: 'Servis',
    startMatch: 'Maçı Başlat', swapSides: 'Takımlar lütfen saha değiştirin',
    remoteMode: 'Kumanda Modu', modeA: 'Mod A (Çift Tık = Mavi)', modeB: 'Mod B (Uzun Bas = Mavi)',
    gamePoint: 'takımı için oyun sayısı', setPoint: 'takımı için set sayısı', matchPoint: 'takımı için maç sayısı',
    speechCode: 'tr-TR', personalization: 'Kişiselleştirme', teamNameBlueLabel: 'Mavi takım adı', 
    teamNameRedLabel: 'Kırmızı takım adı', scoreboardBackground: 'Skor ekranı arka planı', 
    wins: 'KAZANDI!', resetToDefault: 'Varsayılana dön', ok: 'Tamam', cancel: 'İptal', 
    swapSideAfterGames: 'Saha değiştirme (oyun sonrası)', gamesPerSet: 'Sette kaç oyun',
    selectPlayer: 'Havuzdan Seç', addNewPlayer: 'Yeni Oyuncu Adı', add: 'Ekle',
    playerExists: 'Bu oyuncu zaten havuzunda var.', noPlayers: 'Havuzda oyuncu yok. Yukarıdan ekleyin!',
    firstServeQuestion: 'Maç ilk servis?', firstServeHint: 'Seçili takımın sağ oyuncusu servisi ile oyun başlayacak!',
    leftLabel: 'SOL', rightLabel: 'SAĞ',
    returnToLobby: 'Lobiye Dön', returnToHome: 'Ana Ekrana Dön',
    exitMatchConfirmTitle: 'Maçtan çıkılsın mı?', exitMatchConfirmMessage: 'Oynanan maçtan çıkılacak, emin misiniz?', confirm: 'Evet',
    missingPlayerTitle: 'Eksik Oyuncu', missingPlayerMessage: 'Lütfen başlamadan önce dört oyuncuyu da havuzdan seçin.',
    roomClosedTitle: 'Oda Kapatıldı', roomClosedMessage: 'Maç kurucusu odadan ayrıldı.',
    deletePlayerTitle: 'Sil', deletePlayerConfirm: '%s silinecek?', delete: 'Sil', error: 'Hata',
    resetMatchConfirmTitle: 'Açık maç sıfırlanacak', resetMatchConfirmMessage: 'Açık maçınız sıfırlanacak, emin misiniz?',
    incompleteMatch: 'Yarım kalan', continueMatch: 'Maça devam et', deleteMatch: 'Maçı sil',
    copied: 'Kopyalandı', shareMatch: 'Maçı Paylaş', inviteSent: 'Davet Gönderildi', sendInvite: 'Davet Et', teams: 'Takımlar', tapForDetails: 'Detaylar için tıkla',
    remoteSettings: 'Kumanda Ayarları', remoteToggle: 'Uzaktan Kumanda', oneButtonRemote: 'Tek Tuşlu Kumanda', multiButtonRemote: 'Çok Tuşlu Kumanda', smartwatchRemote: 'Akıllı Saat', multiButtonComingSoon: 'Yakında...', miniGame: 'Mini Oyun', numberOfGames: 'Oyun Sayısı', pointsToWin: 'Bitiş Puanı',
    settingsModalBackDiscard: 'Geri (Yoksay)', settingsModalSave: 'Kaydet',
    remoteTypeOneButton: 'Tek Tuşlu Kumanda', remoteTypeTwoButton: 'Çift Tuşlu Kumanda', remoteTypeMultiButton: 'Çok Tuşlu Kumanda',
    functionPoint: 'Puan', functionRedPoint: 'Kırmızı Puan', functionBluePoint: 'Mavi Puan', functionUndo: 'Geri Al', functionForward: 'İleri', functionBack: 'Geri',
    undoPatternDescription: 'Geri al: Ses kıs tuşunu 2 sn basılı tut',
    ...LEVEL_ASSESSMENT_I18N.tr,
  },
};

export { i18n as matchScreenI18n };

const COUNTRIES = [
  { code: 'DE', name: { en: 'Germany', es: 'Alemania', tr: 'Almanya' }, flag: '🇩🇪' },
  { code: 'US', name: { en: 'United States', es: 'Estados Unidos', tr: 'Amerika Birleşik Devletleri' }, flag: '🇺🇸' },
  { code: 'AD', name: { en: 'Andorra', es: 'Andorra', tr: 'Andorra' }, flag: '🇦🇩' },
  { code: 'AR', name: { en: 'Argentina', es: 'Argentina', tr: 'Arjantin' }, flag: '🇦🇷' },
  { code: 'AL', name: { en: 'Albania', es: 'Albania', tr: 'Arnavutluk' }, flag: '🇦🇱' },
  { code: 'AU', name: { en: 'Australia', es: 'Australia', tr: 'Avustralya' }, flag: '🇦🇺' },
  { code: 'AT', name: { en: 'Austria', es: 'Austria', tr: 'Avusturya' }, flag: '🇦🇹' },
  { code: 'BE', name: { en: 'Belgium', es: 'Bélgica', tr: 'Belçika' }, flag: '🇧🇪' },
  { code: 'BY', name: { en: 'Belarus', es: 'Bielorrusia', tr: 'Belarus' }, flag: '🇧🇾' },
  { code: 'GB', name: { en: 'United Kingdom', es: 'Reino Unido', tr: 'Birleşik Krallık' }, flag: '🇬🇧' },
  { code: 'BA', name: { en: 'Bosnia & Herzegovina', es: 'Bosnia y Herzegovina', tr: 'Bosna-Hersek' }, flag: '🇧🇦' },
  { code: 'BR', name: { en: 'Brazil', es: 'Brasil', tr: 'Brezilya' }, flag: '🇧🇷' },
  { code: 'BG', name: { en: 'Bulgaria', es: 'Bulgaria', tr: 'Bulgaristan' }, flag: '🇧🇬' },
  { code: 'CZ', name: { en: 'Czechia', es: 'Chequia', tr: 'Çekya' }, flag: '🇨🇿' },
  { code: 'CN', name: { en: 'China', es: 'China', tr: 'Çin' }, flag: '🇨🇳' },
  { code: 'DK', name: { en: 'Denmark', es: 'Dinamarca', tr: 'Danimarka' }, flag: '🇩🇰' },
  { code: 'ID', name: { en: 'Indonesia', es: 'Indonesia', tr: 'Endonezya' }, flag: '🇮🇩' },
  { code: 'EE', name: { en: 'Estonia', es: 'Estonia', tr: 'Estonya' }, flag: '🇪🇪' },
  { code: 'FI', name: { en: 'Finland', es: 'Finlandia', tr: 'Finlandiya' }, flag: '🇫🇮' },
  { code: 'FR', name: { en: 'France', es: 'Francia', tr: 'Fransa' }, flag: '🇫🇷' },
  { code: 'KR', name: { en: 'South Korea', es: 'Corea del Sur', tr: 'Güney Kore' }, flag: '🇰🇷' },
  { code: 'IN', name: { en: 'India', es: 'India', tr: 'Hindistan' }, flag: '🇮🇳' },
  { code: 'NL', name: { en: 'Netherlands', es: 'Países Bajos', tr: 'Hollanda' }, flag: '🇳🇱' },
  { code: 'HR', name: { en: 'Croatia', es: 'Croacia', tr: 'Hırvatistan' }, flag: '🇭🇷' },
  { code: 'IE', name: { en: 'Ireland', es: 'Irlanda', tr: 'İrlanda' }, flag: '🇮🇪' },
  { code: 'ES', name: { en: 'Spain', es: 'España', tr: 'İspanya' }, flag: '🇪🇸' },
  { code: 'SE', name: { en: 'Sweden', es: 'Suecia', tr: 'İsveç' }, flag: '🇸🇪' },
  { code: 'CH', name: { en: 'Switzerland', es: 'Suiza', tr: 'İsviçre' }, flag: '🇨🇭' },
  { code: 'IT', name: { en: 'Italy', es: 'Italia', tr: 'İtalya' }, flag: '🇮🇹' },
  { code: 'IS', name: { en: 'Iceland', es: 'Islandia', tr: 'İzlanda' }, flag: '🇮🇸' },
  { code: 'JP', name: { en: 'Japan', es: 'Japón', tr: 'Japonya' }, flag: '🇯🇵' },
  { code: 'CA', name: { en: 'Canada', es: 'Canadá', tr: 'Kanada' }, flag: '🇨🇦' },
  { code: 'ME', name: { en: 'Montenegro', es: 'Montenegro', tr: 'Karadağ' }, flag: '🇲🇪' },
  { code: 'XK', name: { en: 'Kosovo', es: 'Kosovo', tr: 'Kosova' }, flag: '🇽🇰' },
  { code: 'LV', name: { en: 'Latvia', es: 'Letonia', tr: 'Letonya' }, flag: '🇱🇻' },
  { code: 'LI', name: { en: 'Liechtenstein', es: 'Liechtenstein', tr: 'Liechtenstein' }, flag: '🇱🇮' },
  { code: 'LT', name: { en: 'Lithuania', es: 'Lituania', tr: 'Litvanya' }, flag: '🇱🇹' },
  { code: 'LU', name: { en: 'Luxembourg', es: 'Luxemburgo', tr: 'Lüksemburg' }, flag: '🇱🇺' },
  { code: 'HU', name: { en: 'Hungary', es: 'Hungría', tr: 'Macaristan' }, flag: '🇭🇺' },
  { code: 'MK', name: { en: 'North Macedonia', es: 'Macedonia del Norte', tr: 'Kuzey Makedonya' }, flag: '🇲🇰' },
  { code: 'MT', name: { en: 'Malta', es: 'Malta', tr: 'Malta' }, flag: '🇲🇹' },
  { code: 'MX', name: { en: 'Mexico', es: 'México', tr: 'Meksika' }, flag: '🇲🇽' },
  { code: 'MD', name: { en: 'Moldova', es: 'Moldova', tr: 'Moldova' }, flag: '🇲🇩' },
  { code: 'MC', name: { en: 'Monaco', es: 'Mónaco', tr: 'Monako' }, flag: '🇲🇨' },
  { code: 'NO', name: { en: 'Norway', es: 'Noruega', tr: 'Norveç' }, flag: '🇳🇴' },
  { code: 'PL', name: { en: 'Poland', es: 'Polonia', tr: 'Polonya' }, flag: '🇵🇱' },
  { code: 'PT', name: { en: 'Portugal', es: 'Portugal', tr: 'Portekiz' }, flag: '🇵🇹' },
  { code: 'RO', name: { en: 'Romania', es: 'Rumanía', tr: 'Romanya' }, flag: '🇷🇴' },
  { code: 'RU', name: { en: 'Russia', es: 'Rusia', tr: 'Rusya' }, flag: '🇷🇺' },
  { code: 'SM', name: { en: 'San Marino', es: 'San Marino', tr: 'San Marino' }, flag: '🇸🇲' },
  { code: 'SA', name: { en: 'Saudi Arabia', es: 'Arabia Saudita', tr: 'Suudi Arabistan' }, flag: '🇸🇦' },
  { code: 'RS', name: { en: 'Serbia', es: 'Serbia', tr: 'Sırbistan' }, flag: '🇷🇸' },
  { code: 'SK', name: { en: 'Slovakia', es: 'Eslovaquia', tr: 'Slovakya' }, flag: '🇸🇰' },
  { code: 'SI', name: { en: 'Slovenia', es: 'Eslovenia', tr: 'Slovenya' }, flag: '🇸🇮' },
  { code: 'TR', name: { en: 'Turkey', es: 'Turquía', tr: 'Türkiye' }, flag: '🇹🇷' },
  { code: 'UA', name: { en: 'Ukraine', es: 'Ucrania', tr: 'Ukrayna' }, flag: '🇺🇦' },
  { code: 'VA', name: { en: 'Vatican City', es: 'Ciudad del Vaticano', tr: 'Vatikan' }, flag: '🇻🇦' },
  { code: 'GR', name: { en: 'Greece', es: 'Grecia', tr: 'Yunanistan' }, flag: '🇬🇷' },
  { code: 'OTHER', name: { en: 'Other', es: 'Otro', tr: 'Diğer' }, flag: '🏳️' }
];

const EXPO_EXECUTION_ENV = Constants.executionEnvironment ?? Constants.default?.executionEnvironment;
const IS_EXPO_GO = EXPO_EXECUTION_ENV === 'storeClient';

let VolumeManager: any = null;
if (!IS_EXPO_GO) {
  try {
    VolumeManager = require('react-native-volume-manager').VolumeManager;
  } catch (e) {
    console.log('VolumeManager yüklenemedi:', e);
  }
}

const REMOTE_ONE_BTN_IMG = require('../../assets/1button.png');
const REMOTE_TWO_BTN_IMG = require('../../assets/2buttons.png');
const REMOTE_MULTI_BTN_IMG = require('../../assets/mButton.png');

const POINTS = ['0', '15', '30', '40', 'AD', 'DC'];
const SCORE_MODES = { CLASSIC: 'classic', STAR_POINT: 'star', GOLDEN_POINT: 'golden' };
const DEFAULT_PLAYER_NAMES = { blue1: '', blue2: '', red1: '', red2: '' }; 
const FIREWORKS_CANNON_COUNT = 3;
const FIREWORKS_INTERVAL_MS = 2500;
const FIREWORKS_COLORS = ['#00d4ff', '#ff3366', '#ffff00', '#ffd700', '#ffffff', '#ff00ff', '#00ff88', '#ff6600'];
const DEFAULT_FUNNY_LANG = 'en';
const GAMES_BLUE_COLOR = '#0044ff';
const GAMES_RED_COLOR = '#ff3366';
const SETS_BLUE_COLOR = '#0000FF';
const SETS_RED_COLOR = '#800020';
const SCORE_BAR_BOX_SIZE = { width: 34, height: 34 };
const DEFAULT_SCOREBOARD_BG = '#000000';
const SCOREBOARD_BG_COLORS = ['#000000', '#0a0a1a', '#0d1b0d', '#1a0d0d', '#1a1a0d', '#0d0d1a', '#1a0d1a', '#0d1a1a', '#ffffff'];
const DEFAULT_SWAP_SIDE_GAMES = [1, 3, 5, 7, 9, 11];
const DEFAULT_GAMES_TO_WIN_SET = 6;
const DUMMY_AVATAR = "https://cdn-icons-png.flaticon.com/512/4128/4128176.png";

// ============================================================================
// DÜZENLENMİŞ: KOMPAKT BÜYÜTEÇLİ OYUNCU SEÇİCİ (WHEEL PICKER)
// ============================================================================
const WheelPicker = ({
  data,
  onSelect,
  onDelete,
  noDataText,
}: {
  data: any[];
  onSelect: (name: string) => void;
  onDelete: (name: string) => void;
  noDataText: string;
}) => {
  const ITEM_HEIGHT = 42; 
  const scrollY = useRef(new Animated.Value(0)).current;

  if (data.length === 0) {
    return (
      <View style={{ height: ITEM_HEIGHT * 3, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: '#888', fontSize: 14 }}>{noDataText}</Text>
      </View>
    );
  }

  return (
    <View style={{ height: ITEM_HEIGHT * 3, width: '85%', alignSelf: 'center', overflow: 'hidden', marginVertical: 5 }}>
      <View style={{ position: 'absolute', top: ITEM_HEIGHT, height: ITEM_HEIGHT, width: '100%', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#00d4ff', backgroundColor: 'rgba(0, 212, 255, 0.05)', borderRadius: 8 }} pointerEvents="none" />
      
      <Animated.FlatList
        data={data}
        keyExtractor={item => item.name} 
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        bounces={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        contentContainerStyle={{ paddingVertical: ITEM_HEIGHT }}
        renderItem={({ item, index }) => {
          const inputRange = [
            (index - 1) * ITEM_HEIGHT,
            index * ITEM_HEIGHT,
            (index + 1) * ITEM_HEIGHT,
          ];
          const scale = scrollY.interpolate({ inputRange, outputRange: [0.8, 1.15, 0.8], extrapolate: 'clamp' });
          const opacity = scrollY.interpolate({ inputRange, outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' });

          const isMe = item.isMe;
          const isFriend = item.isFriend;
          const textColor = isMe ? '#ccff00' : '#ffffff';
          const shadowColor = isMe ? '#ccff00' : '#00d4ff';

          return (
            <Animated.View style={{ height: ITEM_HEIGHT, flexDirection: 'row', alignItems: 'center', transform: [{ scale }], opacity, paddingHorizontal: 10 }}>
              <Pressable style={{ flex: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }} onPress={() => onSelect(item.name)}>
                {/* YENİ: Dönen Listeye Avatar ve Bayrak Eklendi */}
                <Image 
                  source={item.aiAvatarUrl ? { uri: item.aiAvatarUrl } : item.avatarUrl ? { uri: item.avatarUrl } : (item.gender === 'F' ? require('../../assets/jane.png') : require('../../assets/jhon.png'))} 
                  style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: shadowColor }} 
                />
                <Text style={{ color: textColor, fontSize: 18, fontWeight: '900', textShadowColor: shadowColor, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 }}>{item.name}</Text>
                <Text style={{ fontSize: 14 }}>{COUNTRIES.find(c => c.code === (item.country || 'TR'))?.flag || '🏳️'}</Text>
              </Pressable>
              
              {!isFriend && !isMe && (
                <Pressable style={{ position: 'absolute', right: 45, padding: 8 }} onPress={() => onDelete(item.name)} hitSlop={15}>
                  <Ionicons name="trash-outline" size={20} color="#ff3366" />
                </Pressable>
              )}
            </Animated.View>
          );
        }}
      />
    </View>
  );
};

// ... STANDART OYUN FONKSİYONLARI
function getRandomPhrase(category, language = DEFAULT_FUNNY_LANG) {
  const lang = funnyPhrases[language] ? language : DEFAULT_FUNNY_LANG;
  const byCategory = funnyPhrases[lang];
  if (!byCategory) return '';

  let arr = byCategory[category];
  if (!arr || arr.length === 0) arr = byCategory.random;
  if (!arr || arr.length === 0) {
    arr = [];
    Object.values(byCategory).forEach(val => { if (Array.isArray(val)) arr = arr.concat(val); });
  }
  return arr && arr.length > 0 ? arr[Math.floor(Math.random() * arr.length)] : '';
}

function getFunnyCategory(state, teamName, lastPointRallyCount) {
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

function getPointStatus(state) {
  if (state.matchWinner) return { type: null, team: null };

  if (state.isMiniGameActive) {
    const pointsToWin = state.miniGamePointsToWin ?? 7;
    const gamesToWin = state.miniGameCount ?? 2;
    const l = state.leftPointsIndex;
    const r = state.rightPointsIndex;
    const blueGamePoint = l >= pointsToWin - 1 && l - r >= 1;
    const redGamePoint = r >= pointsToWin - 1 && r - l >= 1;
    const blueMatchPoint = state.leftGames === gamesToWin - 1 && blueGamePoint;
    const redMatchPoint = state.rightGames === gamesToWin - 1 && redGamePoint;
    if (blueMatchPoint) return { type: 'match', team: 'blue' };
    if (redMatchPoint) return { type: 'match', team: 'red' };
    if (blueGamePoint) return { type: 'game', team: 'blue' };
    if (redGamePoint) return { type: 'game', team: 'red' };
    return { type: null, team: null };
  }

  const gamesToWinSet = state.gamesToWinSet ?? DEFAULT_GAMES_TO_WIN_SET;

  let blue1Away = false;
  let red1Away = false;
  const l = state.leftPointsIndex;
  const r = state.rightPointsIndex;

  if (state.isTieBreak) {
    if (l >= 6 && l > r) blue1Away = true;
    if (r >= 6 && r > l) red1Away = true;
  } else {
    if (l === r) return { type: null, team: null };
    if (l === 3 && r < 3) blue1Away = true; 
    if (l === 4) blue1Away = true; 
    if (r === 3 && l < 3) red1Away = true; 
    if (r === 4) red1Away = true; 
  }

  if (!blue1Away && !red1Away) return { type: null, team: null };

  const team = blue1Away ? 'blue' : 'red';
  const testGamesL = state.leftGames + (blue1Away ? 1 : 0);
  const testGamesR = state.rightGames + (red1Away ? 1 : 0);

  let winsSet = false;
  if (testGamesL >= gamesToWinSet && testGamesL - testGamesR >= 2) winsSet = true;
  if (testGamesR >= gamesToWinSet && testGamesR - testGamesL >= 2) winsSet = true;
  if (state.isTieBreak && state.leftGames === gamesToWinSet && state.rightGames === gamesToWinSet && (blue1Away || red1Away)) {
    winsSet = true;
  }

  if (winsSet) {
    const testSetsL = state.leftSets + (blue1Away ? 1 : 0);
    const testSetsR = state.rightSets + (red1Away ? 1 : 0);
    if (testSetsL >= 2 || testSetsR >= 2) return { type: 'match', team };
    return { type: 'set', team };
  }
  return { type: 'game', team };
}

function announceScore(state, eventType, teamName, isMuted, extra = null, isFunnyMode = false, language = 'en', swap = false, getTeamLabel = null, stateBeforePoint = null, onPointStatusAnnounced = null, getPlayerDisplayName = null) {
  if (isMuted) return;
  const t = i18n[language] || i18n.en;
  const blueLabel = getTeamLabel ? getTeamLabel('blue') : t.blue;
  const redLabel = getTeamLabel ? getTeamLabel('red') : t.red;
  let text = '';
  let serverAnnouncement = '';
  let pointStatusForCallback = null;
  let audioKeys = []; // YENİ: Çalınacak MP3'lerin listesi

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
          text = state.scoreMode === 'star' ? `${t.advantage} ${state.deuceCount + 1} ${blueLabel}` : `${t.advantage} ${blueLabel}`;
          audioKeys.push('adv_blue');
        } else if (r === 4) {
          text = state.scoreMode === 'star' ? `${t.advantage} ${state.deuceCount + 1} ${redLabel}` : `${t.advantage} ${redLabel}`;
          audioKeys.push('adv_red');
        }
      } else {
        const getPointLabel = (idx) => {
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

    // Türkçe'de "30." yazımının "otuzuncu" okunmasını engellemek için noktaları virgüle çevir
    if (language === 'tr') {
      fullText = fullText.replace(/(\d+)\./g, '$1,');
    }
    // Eski smartSpeak yerine yeni köprü fonksiyonumuzu çağırıyoruz
    smartAnnounce(audioKeys, fullText, t.speechCode, language, isFunnyMode);

    if (pointStatusForCallback && onPointStatusAnnounced) {
      onPointStatusAnnounced(pointStatusForCallback);
    }
  }
}

function announceUndo(state, isMuted, language = 'en', getTeamLabel = null) {
  if (isMuted) return;
  const t = i18n[language] || i18n.en;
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
  smartAnnounce(audioKeys, finalText, t.speechCode, language, false);
}

function createSnapshot(state) {
  return {
    leftPointsIndex: state.leftPointsIndex, rightPointsIndex: state.rightPointsIndex,
    leftGames: state.leftGames, rightGames: state.rightGames,
    leftSets: state.leftSets, rightSets: state.rightSets,
    isTieBreak: state.isTieBreak, deuceCount: state.deuceCount,
    servingTeam: state.servingTeam, serveCourtPosition: state.serveCourtPosition,
    isCourtSwapped: state.isCourtSwapped,
    totalGamesPlayed: state.totalGamesPlayed || 0,
  };
}

function getInitialState() {
  const now = Date.now();
  return {
    scoreMode: 'classic', 
    leftPointsIndex: 0, rightPointsIndex: 0, leftGames: 0, rightGames: 0, leftSets: 0, rightSets: 0,
    totalGamesPlayed: 0,
    isTieBreak: false, deuceCount: 0, matchWinner: null, 
    players: { blue1: 'Blue P1', blue2: 'Blue P2', red1: 'Red P1', red2: 'Red P2' }, 
    servingTeam: 'blue', startingServingTeam: 'blue', 
    serveCourtPosition: 'right', isCourtSwapped: false, matchSetupComplete: true, isMatchActive: false,
    history: [], startTime: now, setStartTimes: [now], pointLog: [], 
    swapSideGames: DEFAULT_SWAP_SIDE_GAMES, gamesToWinSet: DEFAULT_GAMES_TO_WIN_SET,
    isMiniGameActive: false, miniGameCount: 2, miniGamePointsToWin: 7,
    lastAnnouncement: null, participantUids: [],
    matchId: '', lastUpdatedAt: now, status: 'standby',
  };
}

type MatchGameState = ReturnType<typeof getInitialState>;
type SetupPlayerNames = typeof DEFAULT_PLAYER_NAMES;

function isMatchStatePristineForUserDefaults(s) {
  if (!s) return false;
  if (s.matchWinner) return false;
  if (s.pointLog && s.pointLog.length > 0) return false;
  if (s.leftGames > 0 || s.rightGames > 0 || s.leftSets > 0 || s.rightSets > 0) return false;
  return true;
}

function handleScore(state, side) {
  if (state.matchWinner) return { state, announcement: null };

  const isBlue = side === 'blue';
  const now = Date.now();
  const snapshot = createSnapshot(state); 
  
  let nextServingTeam = state.servingTeam;
  let nextServePos = state.serveCourtPosition === 'right' ? 'left' : 'right';
  let nextIsSwapped = state.isCourtSwapped;
  let swapAnnouncement = null;

  const newStateFunc = (overrides) => {
    const base = {
      ...state,
      history: [...state.history, snapshot],
      pointLog: [...state.pointLog, { ...snapshot, timestamp: now, side }],
      servingTeam: nextServingTeam, serveCourtPosition: nextServePos, isCourtSwapped: nextIsSwapped,
      ...overrides,
    };
    return {
      ...base,
      lastUpdatedAt: Date.now(),
      status: deriveMatchStatus(base),
    };
  };

  if (state.isMiniGameActive) {
    const pointsToWin = state.miniGamePointsToWin ?? 7;
    const gamesToWin = state.miniGameCount ?? 2;
    const newLeft = isBlue ? state.leftPointsIndex + 1 : state.leftPointsIndex;
    const newRight = !isBlue ? state.rightPointsIndex + 1 : state.rightPointsIndex;
    const leftWinsGame = newLeft >= pointsToWin && newLeft - newRight >= 2;
    const rightWinsGame = newRight >= pointsToWin && newRight - newLeft >= 2;
    if (leftWinsGame) {
      const nextLeftGames = state.leftGames + 1;
      const nextRightGames = state.rightGames;
      const totalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
      nextServingTeam = state.startingServingTeam === 'red' ? (totalGamesPlayed % 2 === 0 ? 'red' : 'blue') : (totalGamesPlayed % 2 === 0 ? 'blue' : 'red');
      if (nextLeftGames >= gamesToWin) {
        return {
          state: newStateFunc({
            leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
            leftSets: 0, rightSets: 0, totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right',
            matchWinner: 'blue', isTieBreak: false, deuceCount: 0,
          }),
          announcement: { eventType: 'match', teamName: 'Blue' },
        };
      }
      return {
        state: newStateFunc({
          leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
          totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right', deuceCount: 0,
        }),
        announcement: { eventType: 'game', teamName: 'Blue', leftGames: nextLeftGames, rightGames: nextRightGames },
      };
    }
    if (rightWinsGame) {
      const nextLeftGames = state.leftGames;
      const nextRightGames = state.rightGames + 1;
      const totalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
      nextServingTeam = state.startingServingTeam === 'red' ? (totalGamesPlayed % 2 === 0 ? 'red' : 'blue') : (totalGamesPlayed % 2 === 0 ? 'blue' : 'red');
      if (nextRightGames >= gamesToWin) {
        return {
          state: newStateFunc({
            leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
            leftSets: 0, rightSets: 0, totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right',
            matchWinner: 'red', isTieBreak: false, deuceCount: 0,
          }),
          announcement: { eventType: 'match', teamName: 'Red' },
        };
      }
      return {
        state: newStateFunc({
          leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
          totalGamesPlayed, servingTeam: nextServingTeam, serveCourtPosition: 'right', deuceCount: 0,
        }),
        announcement: { eventType: 'game', teamName: 'Red', leftGames: nextLeftGames, rightGames: nextRightGames },
      };
    }
    return {
      state: newStateFunc({ leftPointsIndex: newLeft, rightPointsIndex: newRight }),
      announcement: { eventType: 'point', teamName: isBlue ? 'Blue' : 'Red' },
    };
  }

  if (state.isTieBreak) {
    const newLeftPoints = isBlue ? state.leftPointsIndex + 1 : state.leftPointsIndex;
    const newRightPoints = !isBlue ? state.rightPointsIndex + 1 : state.rightPointsIndex;
    const totalPoints = newLeftPoints + newRightPoints;

    if (totalPoints % 2 === 1) nextServingTeam = state.servingTeam === 'blue' ? 'red' : 'blue';
    if (totalPoints % 6 === 0) { nextIsSwapped = !state.isCourtSwapped; swapAnnouncement = true; }

    const diff = Math.abs(newLeftPoints - newRightPoints);
    if ((newLeftPoints >= 7 || newRightPoints >= 7) && diff >= 2) {
        const nextTotalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
        const nextServingTeamSet = state.startingServingTeam === 'red' 
            ? (nextTotalGamesPlayed % 2 === 0 ? 'red' : 'blue') 
            : (nextTotalGamesPlayed % 2 === 0 ? 'blue' : 'red');

        const newStateFuncOverride = (overrides) => newStateFunc({
            ...overrides,
            totalGamesPlayed: nextTotalGamesPlayed,
            servingTeam: nextServingTeamSet,
            serveCourtPosition: 'right', 
            isCourtSwapped: !state.isCourtSwapped,
        });
        return handleSetWin(state, side, true, newStateFuncOverride);
    }
    
    return {
      state: newStateFunc({ leftPointsIndex: newLeftPoints, rightPointsIndex: newRightPoints }),
      announcement: { eventType: 'point', teamName: isBlue ? 'Blue' : 'Red', swap: swapAnnouncement },
    };
  }

  let nextLeft = state.leftPointsIndex;
  let nextRight = state.rightPointsIndex;
  let nextDeuceCount = state.deuceCount;
  
  const wasDeuce = (state.leftPointsIndex === 3 && state.rightPointsIndex === 3) || 
                   (state.leftPointsIndex === 5 && state.rightPointsIndex === 5);
  
  if (state.scoreMode === 'golden' && wasDeuce) return handleGameWin(state, side, newStateFunc);
  if (state.scoreMode === 'star' && wasDeuce && state.deuceCount >= 2) return handleGameWin(state, side, newStateFunc);

  if (isBlue) {
    if (state.leftPointsIndex === 3 && state.rightPointsIndex < 3) return handleGameWin(state, side, newStateFunc);
    if (state.leftPointsIndex === 4) return handleGameWin(state, side, newStateFunc); 
    
    if (state.rightPointsIndex === 4) {
      return {
        state: newStateFunc({ leftPointsIndex: 5, rightPointsIndex: 5, deuceCount: state.scoreMode === 'star' ? nextDeuceCount + 1 : nextDeuceCount }),
        announcement: { eventType: 'point', teamName: 'Blue' },
      };
    }
    if (state.leftPointsIndex === 3 && state.rightPointsIndex === 3) {
      return {
        state: newStateFunc({ leftPointsIndex: 4, rightPointsIndex: 3 }),
        announcement: { eventType: 'point', teamName: 'Blue' },
      };
    }
    if (state.leftPointsIndex === 5 && state.rightPointsIndex === 5) {
      return {
        state: newStateFunc({ leftPointsIndex: 4, rightPointsIndex: 5 }),
        announcement: { eventType: 'point', teamName: 'Blue' },
      };
    }
    nextLeft++;
  } else {
    if (state.rightPointsIndex === 3 && state.leftPointsIndex < 3) return handleGameWin(state, side, newStateFunc);
    if (state.rightPointsIndex === 4) return handleGameWin(state, side, newStateFunc); 
    
    if (state.leftPointsIndex === 4) {
      return {
        state: newStateFunc({ leftPointsIndex: 5, rightPointsIndex: 5, deuceCount: state.scoreMode === 'star' ? nextDeuceCount + 1 : nextDeuceCount }),
        announcement: { eventType: 'point', teamName: 'Red' },
      };
    }
    if (state.leftPointsIndex === 3 && state.rightPointsIndex === 3) {
      return {
        state: newStateFunc({ leftPointsIndex: 3, rightPointsIndex: 4 }),
        announcement: { eventType: 'point', teamName: 'Red' },
      };
    }
    if (state.leftPointsIndex === 5 && state.rightPointsIndex === 5) {
      return {
        state: newStateFunc({ leftPointsIndex: 5, rightPointsIndex: 4 }),
        announcement: { eventType: 'point', teamName: 'Red' },
      };
    }
    nextRight++;
  }

  return {
    state: newStateFunc({ leftPointsIndex: nextLeft, rightPointsIndex: nextRight }),
    announcement: { eventType: 'point', teamName: isBlue ? 'Blue' : 'Red' },
  };
}

function handleGameWin(state, side, newStateFunc) {
  const isBlue = side === 'blue';
  const nextLeftGames = isBlue ? state.leftGames + 1 : state.leftGames;
  const nextRightGames = !isBlue ? state.rightGames + 1 : state.rightGames;
  const gamesToWinSet = state.gamesToWinSet ?? DEFAULT_GAMES_TO_WIN_SET;
  const swapSideGames = state.swapSideGames ?? DEFAULT_SWAP_SIDE_GAMES;

  const nextTotalGamesPlayed = (state.totalGamesPlayed || 0) + 1;
  const nextServingTeam = state.startingServingTeam === 'red' 
      ? (nextTotalGamesPlayed % 2 === 0 ? 'red' : 'blue') 
      : (nextTotalGamesPlayed % 2 === 0 ? 'blue' : 'red');
  const nextServePos = 'right';
  
  const totalGamesCurrentSet = nextLeftGames + nextRightGames;

  let setWon = false;
  let triggerTieBreak = false;
  const diff = Math.abs(nextLeftGames - nextRightGames);
  if (nextLeftGames >= gamesToWinSet && nextLeftGames - nextRightGames >= 2) setWon = true;
  if (nextRightGames >= gamesToWinSet && nextRightGames - nextLeftGames >= 2) setWon = true;
  if (nextLeftGames === gamesToWinSet && nextRightGames === gamesToWinSet) triggerTieBreak = true;

  let nextIsSwapped = state.isCourtSwapped;
  let swapAnnouncement = false;

  if (setWon) {
     if (totalGamesCurrentSet % 2 !== 0) {
         nextIsSwapped = !state.isCourtSwapped;
         swapAnnouncement = true;
     }
  } else {
     if (swapSideGames.includes(totalGamesCurrentSet)) {
         nextIsSwapped = !state.isCourtSwapped;
         swapAnnouncement = true;
     }
  }

  const newState = (overrides) => newStateFunc({ 
    servingTeam: nextServingTeam, serveCourtPosition: nextServePos, isCourtSwapped: nextIsSwapped, totalGamesPlayed: nextTotalGamesPlayed, ...overrides 
  });

  if (setWon) return handleSetWin(state, side, false, newState);

  if (triggerTieBreak) {
    return {
      state: newState({
        leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames,
        isTieBreak: true, deuceCount: 0,
      }),
      announcement: { eventType: 'game', teamName: isBlue ? 'Blue' : 'Red', leftGames: nextLeftGames, rightGames: nextRightGames, isTieBreak: true, swap: swapAnnouncement },
    };
  }

  return {
    state: newState({ leftPointsIndex: 0, rightPointsIndex: 0, leftGames: nextLeftGames, rightGames: nextRightGames, deuceCount: 0 }),
    announcement: { eventType: 'game', teamName: isBlue ? 'Blue' : 'Red', leftGames: nextLeftGames, rightGames: nextRightGames, swap: swapAnnouncement },
  };
}

function handleSetWin(state, side, fromTieBreak, newState) {
  const isBlue = side === 'blue';
  const nextLeftSets = isBlue ? state.leftSets + 1 : state.leftSets;
  const nextRightSets = !isBlue ? state.rightSets + 1 : state.rightSets;
  const gamesToWinSet = state.gamesToWinSet ?? DEFAULT_GAMES_TO_WIN_SET;
  
  let finalLeftGames = state.leftGames;
  let finalRightGames = state.rightGames;
  
  if (fromTieBreak) {
    finalLeftGames = isBlue ? gamesToWinSet + 1 : gamesToWinSet;
    finalRightGames = !isBlue ? gamesToWinSet + 1 : gamesToWinSet;
  } else {
    finalLeftGames = isBlue ? state.leftGames + 1 : state.leftGames;
    finalRightGames = !isBlue ? state.rightGames + 1 : state.rightGames;
  }

  const matchWon = nextLeftSets >= 2 || nextRightSets >= 2;

  if (matchWon) {
    return {
      state: newState({
        leftPointsIndex: 0, rightPointsIndex: 0, leftGames: finalLeftGames, rightGames: finalRightGames,
        leftSets: nextLeftSets, rightSets: nextRightSets, matchWinner: isBlue ? 'blue' : 'red', isTieBreak: false, deuceCount: 0,
      }),
      announcement: { eventType: 'match', teamName: isBlue ? 'Blue' : 'Red' },
    };
  }

  return {
    state: newState({
      leftPointsIndex: 0, rightPointsIndex: 0, leftGames: 0, rightGames: 0,
      leftSets: nextLeftSets, rightSets: nextRightSets, setStartTimes: [...state.setStartTimes, Date.now()],
      isTieBreak: false, deuceCount: 0,
    }),
    announcement: { eventType: 'set', teamName: isBlue ? 'Blue' : 'Red', leftSets: nextLeftSets, rightSets: nextRightSets },
  };
}

function undo(state) {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  const newPointLog = state.pointLog.slice(0, -1);
  
  const undoingSet = state.leftSets !== prev.leftSets || state.rightSets !== prev.rightSets;
  const newSetStartTimes = undoingSet ? state.setStartTimes.slice(0, -1) : state.setStartTimes;

  const next = {
    ...state, ...prev, matchWinner: null, history: state.history.slice(0, -1), pointLog: newPointLog,
    setStartTimes: newSetStartTimes, isTieBreak: prev.isTieBreak || false, deuceCount: prev.deuceCount || 0,
    servingTeam: prev.servingTeam || 'blue', serveCourtPosition: prev.serveCourtPosition || 'right', isCourtSwapped: prev.isCourtSwapped || false,
    totalGamesPlayed: prev.totalGamesPlayed || 0,
  };
  return {
    ...next,
    lastUpdatedAt: Date.now(),
    status: deriveMatchStatus(next),
  };
}

function groupMatchLog(pointLog, finalState) {
  const sets = [];
  let currentSetGames = [];
  let currentGamePoints = [];
  let lastMarkerTime = finalState.startTime;

  const getPointStr = (idx, isTie) => {
    if (isTie) return idx.toString();
    if (idx === 0) return '0'; if (idx === 1) return '15'; if (idx === 2) return '30';
    if (idx === 3) return '40'; if (idx === 4) return 'AD'; if (idx === 5) return 'DC';
    return '';
  };

  pointLog.forEach((entry, idx) => {
    const nextEntry = pointLog[idx + 1] || finalState;
    const isGameEnded = (nextEntry.leftGames !== entry.leftGames) || (nextEntry.rightGames !== entry.rightGames) || 
                        (nextEntry.leftSets !== entry.leftSets) || (nextEntry.rightSets !== entry.rightSets);
    const isSetEnded = (nextEntry.leftSets !== entry.leftSets) || (nextEntry.rightSets !== entry.rightSets);

    if (!isGameEnded) {
      currentGamePoints.push({ blue: getPointStr(nextEntry.leftPointsIndex, entry.isTieBreak), red: getPointStr(nextEntry.rightPointsIndex, entry.isTieBreak), side: entry.side });
    } else {
      const gameEndTime = entry.timestamp || Date.now();
      const gameDuration = gameEndTime - lastMarkerTime;
      const winnerSide = entry.side;

      const matchPlayers = finalState.players || {};
      const totalGamesBeforeThis = entry.totalGamesPlayed || (entry.leftGames + entry.rightGames);
      const sequence = finalState.startingServingTeam === 'red' 
        ? [matchPlayers.red1, matchPlayers.blue1, matchPlayers.red2, matchPlayers.blue2]
        : [matchPlayers.blue1, matchPlayers.red1, matchPlayers.blue2, matchPlayers.red2];
      const serverName = sequence[totalGamesBeforeThis % 4];

      currentSetGames.push({
        points: currentGamePoints, winner: winnerSide, duration: gameDuration,
        server: serverName, serverTeam: entry.servingTeam,
        scoreSoFar: `${entry.leftGames + (winnerSide === 'blue' ? 1 : 0)}-${entry.rightGames + (winnerSide === 'red' ? 1 : 0)}`
      });
      
      lastMarkerTime = gameEndTime;
      currentGamePoints = [];

      if (isSetEnded) {
        sets.push({ games: currentSetGames, leftGames: entry.leftGames + (winnerSide === 'blue' ? 1 : 0), rightGames: entry.rightGames + (winnerSide === 'red' ? 1 : 0) });
        currentSetGames = [];
      }
    }
  });

  const totalSetsStarted = finalState.leftSets + finalState.rightSets;
  if (!finalState.matchWinner && sets.length <= totalSetsStarted) {
    sets.push({ games: currentSetGames, leftGames: finalState.leftGames, rightGames: finalState.rightGames, isOngoing: true, currentPoints: currentGamePoints });
  }

  return sets;
}

function formatTime(timestamp) {
  const d = new Date(timestamp);
  return `${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function formatDate(timestamp) {
  const d = new Date(timestamp);
  return d.toLocaleDateString();
}

function formatDuration(ms) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function getSafeDuration(m, isCurrentMatch) {
  if (m.endTime) return m.endTime - m.startTime;
  const lastAction = m.pointLog?.length > 0 ? m.pointLog[m.pointLog.length - 1].timestamp : m.startTime;

  // Geçmiş maçlar listesindeyse süreyi son eylemde dondur
  if (!isCurrentMatch) return lastAction - m.startTime;

  // Aktif maçsa ama 10 dakikadan fazla işlem yapılmadıysa standby say ve dondur
  const idleTime = Date.now() - lastAction;
  if (idleTime > 10 * 60 * 1000) return lastAction - m.startTime;

  return Date.now() - m.startTime;
}

function ScoreBar({ count, color, style, bordered, showNumber, isRightSide }) {
  const boxStyle = [ scoreBarStyles.box, { backgroundColor: color }, bordered && scoreBarStyles.boxBordered ];
  return (
    <View style={[scoreBarStyles.row, style]}>
      {Array.from({ length: count }).map((_, i) => {
        // Merkeze yakın olan topu tespit ediyoruz (Sağdaysa ilk top, soldaysa son top)
        const isTargetCircle = isRightSide ? i === 0 : i === count - 1;
        return (
          <View key={i} style={boxStyle}>
            {showNumber && isTargetCircle && (
              <Text style={{ 
                color: '#ffffff', 
                fontWeight: '900', 
                fontSize: 20, 
                textShadowColor: 'rgba(0, 0, 0, 0.8)', 
                textShadowOffset: { width: 1, height: 1 }, 
                textShadowRadius: 2,
                elevation: 2 
              }}>{count}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const scoreBarStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: SCORE_BAR_BOX_SIZE.width, height: SCORE_BAR_BOX_SIZE.height, borderRadius: SCORE_BAR_BOX_SIZE.width / 2, justifyContent: 'center', alignItems: 'center' },
  boxBordered: { borderWidth: 2, borderColor: '#ffffff' },
});

function getScoreDisplay(index, isTieBreak, scoreMode, isMiniGameActive) {
  if (isMiniGameActive || isTieBreak) return index.toString();
  if (index === 0) return '0'; if (index === 1) return '15'; if (index === 2) return '30';
  if (index === 3) return '40'; if (index === 4) return 'AD'; if (index === 5) return 'DC'; 
  return '';
}

function renderSetScores(m) {
  const sets = [];
  if (!m.pointLog) return null; // Güvenlik kalkanı
  m.pointLog.forEach((entry, idx) => {
    const nextEntry = m.pointLog[idx + 1] || m;
    if (nextEntry.leftSets !== entry.leftSets || nextEntry.rightSets !== entry.rightSets) {
      sets.push({ l: entry.leftGames + (entry.side === 'blue' ? 1 : 0), r: entry.rightGames + (entry.side === 'red' ? 1 : 0) });
    }
  });

  if (sets.length === 0) return null;

  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 4 }}>
      {sets.map((set, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: 'rgba(0, 212, 255, 0.6)', fontWeight: '700', fontSize: 13 }}>{set.l}</Text>
          <Text style={{ color: '#555', fontWeight: '700', fontSize: 13, marginHorizontal: 2 }}>-</Text>
          <Text style={{ color: 'rgba(255, 51, 102, 0.6)', fontWeight: '700', fontSize: 13 }}>{set.r}</Text>
        </View>
      ))}
    </View>
  );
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
  const [setupServingTeam, setSetupServingTeam] = useState<'blue' | 'red'>('blue');
  const [menuVisible, setMenuVisible] = useState<boolean>(mode !== 'viewer'); 
  const [modalTab, setModalTab] = useState<string>('menu');
  const [expandedSets, setExpandedSets] = useState<Record<string, boolean>>({}); 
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
const [pickingPlayerFor, setPickingPlayerFor] = useState<string | null>(null); 
const [newPlayerInput, setNewPlayerInput] = useState<string>('');
const [sentInvites, setSentInvites] = useState<any[]>([]);
const [shareMatchDetailUser, setShareMatchDetailUser] = useState<any>(null);
const [activeViewers, setActiveViewers] = useState<any[]>([]);
const [myUsername, setMyUsername] = useState<string>(auth.currentUser?.displayName || '');
const [myProfile, setMyProfile] = useState<
  Partial<UserProfile> & { age?: string; settings?: any; avatarUrl?: string; gender?: string; aiAvatarUrl?: string | null }
>({ age: '', country: 'TR', aiAvatarUrl: null, padelLevel: undefined, settings: null });
// YENİ: TV Intro Ekranı Stateleri
const [showIntro, setShowIntro] = useState<boolean>(false);
const [setInfoModal, setSetInfoModal] = useState<{ visible: boolean; title: string; leftGames: string | number; rightGames: string | number } | null>(null);
const [detailsExpanded, setDetailsExpanded] = useState<boolean>(false); // YENİ: Banner'a tıklayınca detayları açma

// Menü değiştiğinde detayları geri kapat
useEffect(() => {
  if (modalTab !== 'matchDetails') setDetailsExpanded(false);
}, [modalTab]);

  useEffect(() => {
    Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuck: true,
      playThroughEarpieceAndroid: false,
    }).catch(() => {});
  }, []);

  // --- 2. TÜM REFERANSLAR (Refs) ---
  const hasAnnouncedMatch = useRef<boolean>(false);
  const soundRef = useRef<Audio.Sound | null>(null);
  const tensionSoundRef = useRef<Audio.Sound | null>(null);
  const tensionSoundLimitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blueBlinkAnim = useRef(new Animated.Value(1)).current;
  const redBlinkAnim = useRef(new Animated.Value(1)).current;

  const lastVolume = useRef<number>(0.7);
  const ignoreNextVolumeChange = useRef<boolean>(true);
  const personalizationSnapshotRef = useRef<any>(null);
  const touchStartData = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  const hiddenInputRef = useRef<TextInput | null>(null);
  const silentSoundRef = useRef<Audio.Sound | null>(null);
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

  // --- 3. YARDIMCI SABİTLER ---
  const t = i18n[language] || i18n.en;
  const theme = useTheme();
  const toggleTheme = useThemeToggle();
  const menuColors = themeColors[theme];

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

  const matchDetailsData = React.useMemo(() => {
    if (modalTab !== 'matchDetails') return [];
    return groupMatchLog(state.pointLog || [], state);
  }, [modalTab, state]);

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
      status: deriveMatchStatus({ ...md, isMatchActive: true, matchSetupComplete: true, matchId: resolvedId }),
    });
    setMenuVisible(false);
    navigation.setParams({ matchData: undefined });
  }, [route?.params?.matchData, route?.params?.roomId, navigation]);

  const getCurrentServerName = () => {
    const { startingServingTeam, players, totalGamesPlayed } = state;
    const games = totalGamesPlayed || 0;
    const sequence = startingServingTeam === 'red'
      ? [players.red1, players.blue1, players.red2, players.blue2]
      : [players.blue1, players.red1, players.blue2, players.red2];
    return sequence[games % 4];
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
    if (tensionSoundRef.current) {
      tensionSoundRef.current.stopAsync().catch(() => {});
      tensionSoundRef.current.unloadAsync().catch(() => {});
      tensionSoundRef.current = null;
    }
  }, []);

  const playTensionSound = useCallback(async (type) => {
    if (isMuted) return;
    stopTensionSound();
    const asset = type === 'game' ? require('../../assets/hb.mp3') : type === 'set' ? require('../../assets/settansion.mp3') : require('../../assets/hightension.mp3');
    try {
      const { sound } = await Audio.Sound.createAsync(asset);
      tensionSoundRef.current = sound;
      await sound.setIsLoopingAsync(true);
      await sound.playAsync();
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
      !!shareMatchDetailUser ||
      !!(setInfoModal && setInfoModal.visible)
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
  }, [isFocused, menuVisible, showIntro, state.matchSetupComplete, state.isMatchActive, shareMatchDetailUser, setInfoModal, isMuted, isFunnyMode, language, getDisplayTeamName, stopTensionSound, playTensionSound, mode]);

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
      !!shareMatchDetailUser ||
      !!(setInfoModal && setInfoModal.visible)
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
  }, [isFocused, menuVisible, showIntro, state.matchSetupComplete, state.isMatchActive, shareMatchDetailUser, setInfoModal, isMuted, isFunnyMode, language, getDisplayTeamName, stopTensionSound, playTensionSound, mode]);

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

  const handleSmartTouchStart = useCallback((e) => {
    touchStartData.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, time: Date.now() };
  }, []);

  const handleSmartTouchEnd = useCallback((e) => {
    if (mode === 'viewer') return;
    if (
      !isFocused ||
      menuVisible ||
      showIntro ||
      (!state.matchSetupComplete && mode !== 'viewer') ||
      !!shareMatchDetailUser ||
      !!(setInfoModal && setInfoModal.visible)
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

    // NORMAL TELEFON DOKUNUŞU VE UZUN BASMA
    if (dt < 50 && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;

    const isLeftPhysicalSide = endX < width / 2;
    const isLongPress = dt > 400;

    if (isLeftPhysicalSide) {
      if (isLongPress) isSwapped ? handleRightLongPress() : handleLeftLongPress();
      else isSwapped ? handleRightPress() : handleLeftPress();
    } else {
      if (isLongPress) isSwapped ? handleLeftLongPress() : handleRightLongPress();
      else isSwapped ? handleLeftPress() : handleRightPress();
    }
  }, [mode, width, isFocused, menuVisible, showIntro, state.matchSetupComplete, shareMatchDetailUser, setInfoModal, handleLeftPress, handleRightPress, handleLeftLongPress, isRemoteEnabled, remoteControllerType]);

  const handleHardwareKeyPress = useCallback((e) => {
    if (
      !isFocused ||
      menuVisible ||
      showIntro ||
      (!state.matchSetupComplete && mode !== 'viewer') ||
      !!shareMatchDetailUser ||
      !!(setInfoModal && setInfoModal.visible)
    ) return;
    const isMediaKeyMode = remoteControllerType === 'multiButton';
    if (!isRemoteEnabled || !isMediaKeyMode) return;
    const now = Date.now();
    if (now - lastHardwareKeyTime.current < 200) return;
    lastHardwareKeyTime.current = now;
    const key = e.nativeEvent?.key;
    // Ekrana klavye/tuş verisini yazdır:
    setDebugText(`KLAVYE TUŞU -> ${key}`);

    // Basit ve kesin eşleştirme
// Basit ve kesin eşleştirme
if (key === 'ArrowUp' || key === 'MediaNextTrack' || key === 'PageUp') {
  handleRightPress(); // Yukarı -> Kırmızı
} else if (key === 'ArrowLeft' || key === 'MediaPreviousTrack' || key === 'PageDown') {
  handleLeftPress(); // Sola -> Mavi
} else if (key === 'ArrowRight' || key === 'MediaPlayPause' || key === ' ' || key === 'Enter') {
  handleLeftLongPress(); // Sağa -> Geri Al
}
  }, [isFocused, menuVisible, showIntro, state.matchSetupComplete, mode, shareMatchDetailUser, setInfoModal, isRemoteEnabled, remoteControllerType, handleLeftPress, handleRightPress, handleLeftLongPress]);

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
      setSetupServingTeam(state.servingTeam);
    } else {
      setupFromOngoingMatchRef.current = false;
      hasAnnouncedMatch.current = false;
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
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
          scoreMode: pers.scoreMode,
          swapSideGames: [...pers.swapSideGames],
          gamesToWinSet: pers.gamesToWinSet,
          isMiniGameActive: pers.isMiniGameActive,
          miniGameCount: pers.miniGameCount,
          miniGamePointsToWin: pers.miniGamePointsToWin,
        });
      }
    }
    setMenuVisible(false);
  }, [mode, state]);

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

// Menülerde serbest bırak, maç veya intro başladığında yataya (Landscape) kilitle
useEffect(() => {
  if ((state.isMatchActive || showIntro) && !menuVisible) {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
  } else {
    ScreenOrientation.unlockAsync().catch(() => {});
  }
}, [state.isMatchActive, showIntro, menuVisible]);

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
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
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
      setDoc(doc(db, 'completedMatches', historyDocId), {
        matchId: historyDocId,
        winner,
        blue1: state.players.blue1 || null,
        blue2: state.players.blue2 || null,
        red1: state.players.red1 || null,
        red2: state.players.red2 || null,
        timestamp: Date.now(),
        processed: false,
      }).catch((e) => console.log('Completed match kaydı hatası:', e));
    }

    (async () => {
      try {
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, staysActiveInBackground: false, shouldDuck: true, playThroughEarpieceAndroid: false });
        const { sound } = await Audio.Sound.createAsync(require('../../assets/applouse.wav'));
        soundRef.current = sound;
        let playCount = 0;
        await sound.playAsync();
        sound.setOnPlaybackStatusUpdate((s) => {
          if (s.didJustFinish && soundRef.current) {
            playCount++;
            if (playCount < 3) {
              soundRef.current.replayAsync(); 
            } else {
              soundRef.current.unloadAsync().catch(() => {});
              soundRef.current = null;
            }
          }
        });
      } catch (e) {
        console.warn('Applause sound failed:', e);
      }
    })();

    stopTensionSound();
    if (!isMuted) {
      const t = i18n[language] || i18n.en;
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
          !!shareMatchDetailUser ||
          !!(setInfoModal && setInfoModal.visible)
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
  }, [handleLeftPress, handleRightPress, handleTwoButtonPatternUndo, isRemoteEnabled, remoteControllerType, menuVisible, mode, isFocused, showIntro, state.matchSetupComplete, shareMatchDetailUser, setInfoModal]);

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
        !!shareMatchDetailUser ||
        !!(setInfoModal && setInfoModal.visible)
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
    setInfoModal,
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

  const availablePlayers = combinedPool.filter(p => 
    p.name === setupPlayers[pickingPlayerFor] || !Object.values(setupPlayers).includes(p.name)
  );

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

  // SAV-44: in-game announcements use full name when available
  const getPlayerDisplayName = React.useCallback((playerName) => {
    const p = combinedPool.find(x => x.name === playerName);
    if (p && p.fullName && String(p.fullName).trim()) return String(p.fullName).trim();
    return playerName || '';
  }, [combinedPool]);

  return (
    <View 
      style={[styles.container, { backgroundColor: matchRootBackgroundColor }]}
      onTouchStart={handleSmartTouchStart} 
      onTouchEnd={handleSmartTouchEnd}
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
            teamLeft={[getPlayerDetails(state.players.blue1), getPlayerDetails(state.players.blue2)]}
            teamRight={[getPlayerDetails(state.players.red1), getPlayerDetails(state.players.red2)]}
            teamLeftName={getDisplayTeamName('blue')}
            teamRightName={getDisplayTeamName('red')}
            language={language}
            isFunnyMode={isFunnyMode} // YENİ: Eğlence modu aktifse gaz veren sözler eklenecek
            onIntroFinish={() => {
              setShowIntro(false);
              (async () => {
                try {
                  const { sound } = await Audio.Sound.createAsync(require('../../assets/newgame.wav'));
                  await sound.playAsync();
                  sound.setOnPlaybackStatusUpdate((status) => { if (status.didJustFinish) sound.unloadAsync(); });
                } catch (error) { console.log("New Game sesi çalınamadı:", error); }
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
          <Animated.View style={[styles.recLight, { opacity: recAnim, backgroundColor: mode === 'host' ? '#ff3366' : '#00d4ff' }]} />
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
              <Text style={[styles.scoreText, styles.neonBlueGlow, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{leftPoint}</Text>
              <Text style={[styles.scoreText, styles.neonBlueOuterBorder, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{leftPoint}</Text>
              <Text style={[styles.scoreText, styles.neonBlueBorder, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{leftPoint}</Text>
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
              <Text style={[styles.scoreText, styles.neonRedGlow, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{rightPoint}</Text>
              <Text style={[styles.scoreText, styles.neonRedOuterBorder, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{rightPoint}</Text>
              <Text style={[styles.scoreText, styles.neonRedBorder, { fontSize: scoreFontSize }]} numberOfLines={1} adjustsFontSizeToFit>{rightPoint}</Text>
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
          <ScoreBar count={state.isCourtSwapped ? state.rightGames : state.leftGames} color={state.isCourtSwapped ? GAMES_RED_COLOR : GAMES_BLUE_COLOR} showNumber={true} isRightSide={false} />
        </View>
        <View style={[styles.centralHalf, styles.centralHalfRight]}>
          <ScoreBar count={state.isCourtSwapped ? state.leftGames : state.rightGames} color={state.isCourtSwapped ? GAMES_BLUE_COLOR : GAMES_RED_COLOR} showNumber={true} isRightSide={true} />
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
              <Text style={styles.completedSetChipTextBlue}>{s.leftGames}</Text>
              <Text style={styles.completedSetChipDash}>-</Text>
              <Text style={styles.completedSetChipTextRed}>{s.rightGames}</Text>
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
          <ScoreBar count={state.isCourtSwapped ? state.rightSets : state.leftSets} color={state.isCourtSwapped ? SETS_RED_COLOR : SETS_BLUE_COLOR} bordered />
        </View>
        <View style={[styles.centralHalf, styles.centralHalfRight]}>
          <ScoreBar count={state.isCourtSwapped ? state.leftSets : state.rightSets} color={state.isCourtSwapped ? SETS_BLUE_COLOR : SETS_RED_COLOR} bordered />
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
                <Ionicons name="tennisball" size={48} color="#39FF14" style={styles.serverIndicatorBall} />
              </>
            ) : (
              <>
                <Ionicons name="tennisball" size={48} color="#39FF14" style={styles.serverIndicatorBall} />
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
              colors={FIREWORKS_COLORS}
              autoStart={true}
              autoStartDelay={i * FIREWORKS_INTERVAL_MS}
              explosionSpeed={300}
              fallSpeed={3500}
              fadeOut={false}
            />
          ))}
        </>
      ) : null}

      <Modal visible={!state.matchSetupComplete && mode !== 'viewer'} transparent animationType="slide">
        <KeyboardAvoidingView style={styles.setupModalRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
          <SafeAreaView
            style={[
              styles.setupModalOverlay,
              { backgroundColor: menuColors.modalOverlay || (theme === 'dark' ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.45)') },
            ]}
            edges={['top', 'bottom']}
          >
            <View
              style={[
                styles.setupModalContent,
                isPortrait && { maxWidth: '92%' },
                { backgroundColor: menuColors.card, borderWidth: 1, borderColor: menuColors.border },
              ]}
            >
              
              {pickingPlayerFor ? (
                <View style={{ flex: 1, width: '100%', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, width: '100%' }}>
                    <Pressable
                      style={({ pressed }) => [{ padding: 8, borderRadius: 8, backgroundColor: menuColors.inputBg }, pressed && { opacity: 0.7 }]}
                      onPress={() => setPickingPlayerFor(null)}
                    >
                      <Ionicons name="arrow-back" size={24} color={menuColors.text} />
                    </Pressable>
                    <TextInput
                      style={[styles.setupInput, styles.setupInputAddPlayer, { flex: 1 }]}
                      placeholder={t.addNewPlayer}
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={newPlayerInput}
                      onChangeText={setNewPlayerInput}
                      maxLength={15}
                    />
                    <Pressable
                      style={({ pressed }) => [{ backgroundColor: '#00d4ff', justifyContent: 'center', alignItems: 'center', width: 40, height: 40, borderRadius: 8 }, pressed && { opacity: 0.7 }]}
                      onPress={async () => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        const name = newPlayerInput.trim();
                        if(!name) return;
                        if(savedPlayersList.includes(name) || friendsList.some(f => f.name === name)) return Alert.alert(t.error, t.playerExists);
                        const newList = [...savedPlayersList, name];
                        setSavedPlayersList(newList);
                        await AsyncStorage.setItem('@padel_players', JSON.stringify(newList));
                        setNewPlayerInput('');
                      }}
                    >
                      <Ionicons name="add" size={26} color="#000" />
                    </Pressable>
                  </View>

                  <WheelPicker 
                    data={availablePlayers} 
                    noDataText={t.noPlayers}
                    onSelect={(selectedName) => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSetupPlayers(prev => ({ ...prev, [pickingPlayerFor]: selectedName }));
                      setPickingPlayerFor(null);
                    }}
                    onDelete={(nameToDelete) => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      Alert.alert(t.deletePlayerTitle, (t.deletePlayerConfirm || '%s silinecek?').replace('%s', nameToDelete), [
                        { text: t.cancel, style: 'cancel' },
                        { text: t.delete, style: 'destructive', onPress: async () => {
                          const newList = savedPlayersList.filter(item => item !== nameToDelete);
                          setSavedPlayersList(newList);
                          await AsyncStorage.setItem('@padel_players', JSON.stringify(newList));
                          setSetupPlayers(prev => {
                            const updated = { ...prev };
                            Object.keys(updated).forEach(k => { if(updated[k] === nameToDelete) updated[k] = ''; });
                            return updated;
                          });
                        }}
                      ]);
                    }}
                  />
                </View>
              ) : (
                <>
<ScrollView style={{ flexGrow: 1, flexShrink: 1, width: '100%' }} contentContainerStyle={styles.setupScrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={true} bounces={true}>
                    
                    <Text style={[styles.modalTitle, styles.setupPlayersTitle, { marginBottom: 10, marginTop: 5, color: menuColors.text }]}>{t.teams || 'Takımlar'}</Text>
                    <View style={{ flexDirection: isPortrait ? 'column' : 'row', gap: 15, marginBottom: 25, paddingHorizontal: 15 }}>
                      <TextInput style={[styles.setupInput, styles.setupInputBlue, { flex: 1, textAlign: 'center', color: '#fff', fontWeight: 'bold', minHeight: 44, paddingVertical: 10 }]} value={customTeamNameBlue} onChangeText={setCustomTeamNameBlue} placeholder={t.blue} placeholderTextColor="rgba(255,255,255,0.5)" />
                      <TextInput style={[styles.setupInput, styles.setupInputRed, { flex: 1, textAlign: 'center', color: '#fff', fontWeight: 'bold', minHeight: 44, paddingVertical: 10 }]} value={customTeamNameRed} onChangeText={setCustomTeamNameRed} placeholder={t.red} placeholderTextColor="rgba(255,255,255,0.5)" />
                    </View>

                    <Text style={[styles.modalTitle, styles.setupPlayersTitle, { color: menuColors.text }]}>{t.players}</Text>
                    <View style={styles.setupSection}>
                      <View style={styles.setupPlayersGrid}>
                        <View style={styles.setupPlayersGridRow}>
                          <Pressable style={[styles.setupInput, styles.setupInputBlue, styles.setupPlayerBox, styles.setupPlayersGridCell]} onPress={() => setPickingPlayerFor('blue2')}>
                            <Text style={styles.setupPlayerSideLabel}>{t.leftLabel}</Text>
                            {setupPlayers.blue2 ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                <Image source={getPlayerDetails(setupPlayers.blue2).avatar} style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#0a0a0a' }} />
                                <Text style={[styles.setupPlayerName, { color: '#0a0a0a' }]} numberOfLines={1}>{setupPlayers.blue2}</Text>
                                <Text style={{ fontSize: 12 }}>{getPlayerDetails(setupPlayers.blue2).flag}</Text>
                              </View>
                            ) : (
                              <Text style={[styles.setupPlayerName, { color: 'rgba(0,60,140,0.7)' }]}>P2</Text>
                            )}
                          </Pressable>
                          
                          <Pressable style={[styles.setupInput, styles.setupInputRed, styles.setupPlayerBox, styles.setupPlayersGridCell]} onPress={() => setPickingPlayerFor('red1')}>
                            <Text style={styles.setupPlayerSideLabel}>{t.rightLabel}</Text>
                            {setupPlayers.red1 ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                <Image source={getPlayerDetails(setupPlayers.red1).avatar} style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#0a0a0a' }} />
                                <Text style={[styles.setupPlayerName, { color: '#0a0a0a' }]} numberOfLines={1}>{setupPlayers.red1}</Text>
                                <Text style={{ fontSize: 12 }}>{getPlayerDetails(setupPlayers.red1).flag}</Text>
                              </View>
                            ) : (
                              <Text style={[styles.setupPlayerName, { color: 'rgba(140,20,20,0.7)' }]}>P1</Text>
                            )}
                          </Pressable>
                        </View>

                        <View style={styles.setupPlayersGridBallRow}>
                          <View style={styles.setupPlayersGridRow}>
                            <Pressable
                              style={[styles.setupPlayersGridCell, styles.setupServeBallTarget]}
                              hitSlop={{ left: 20, right: 20, top: 10, bottom: 10 }}
                              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSetupServingTeam('blue'); }}
                            >
                              {setupServingTeam === 'blue' && <Ionicons name="tennisball" size={28} color="#39FF14" />}
                            </Pressable>
                            <Pressable
                              style={[styles.setupPlayersGridCell, styles.setupServeBallTarget]}
                              hitSlop={{ left: 20, right: 20, top: 10, bottom: 10 }}
                              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSetupServingTeam('red'); }}
                            >
                              {setupServingTeam === 'red' && <Ionicons name="tennisball" size={28} color="#39FF14" />}
                            </Pressable>
                          </View>
                        </View>

                        <View style={styles.setupPlayersGridRow}>
                          <Pressable style={[styles.setupInput, styles.setupInputBlue, styles.setupPlayerBox, styles.setupPlayersGridCell]} onPress={() => setPickingPlayerFor('blue1')}>
                            <Text style={styles.setupPlayerSideLabel}>{t.rightLabel}</Text>
                            {setupPlayers.blue1 ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                <Image source={getPlayerDetails(setupPlayers.blue1).avatar} style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#0a0a0a' }} />
                                <Text style={[styles.setupPlayerName, { color: '#0a0a0a' }]} numberOfLines={1}>{setupPlayers.blue1}</Text>
                                <Text style={{ fontSize: 12 }}>{getPlayerDetails(setupPlayers.blue1).flag}</Text>
                              </View>
                            ) : (
                              <Text style={[styles.setupPlayerName, { color: 'rgba(0,60,140,0.7)' }]}>P1</Text>
                            )}
                          </Pressable>
                          
                          <Pressable style={[styles.setupInput, styles.setupInputRed, styles.setupPlayerBox, styles.setupPlayersGridCell]} onPress={() => setPickingPlayerFor('red2')}>
                            <Text style={styles.setupPlayerSideLabel}>{t.leftLabel}</Text>
                            {setupPlayers.red2 ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                <Image source={getPlayerDetails(setupPlayers.red2).avatar} style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#0a0a0a' }} />
                                <Text style={[styles.setupPlayerName, { color: '#0a0a0a' }]} numberOfLines={1}>{setupPlayers.red2}</Text>
                                <Text style={{ fontSize: 12 }}>{getPlayerDetails(setupPlayers.red2).flag}</Text>
                              </View>
                            ) : (
                              <Text style={[styles.setupPlayerName, { color: 'rgba(140,20,20,0.7)' }]}>P2</Text>
                            )}
                          </Pressable>
                        </View>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                      <Pressable style={({ pressed }) => [styles.modalButton, styles.modalButtonResume, { flex: 1, marginBottom: 0 }, pressed && styles.modalButtonPressed]} onPress={() => {
                        if (setupFromOngoingMatchRef.current) {
                          // Eğer oynanan bir maç varken iptal edildiyse, maça geri dön
                          setupFromOngoingMatchRef.current = false;
                          setState(prev => ({ ...prev, matchSetupComplete: true }));
                        } else {
                          // YENİ: Maç kurmaktan vazgeçilirse Lobiye atma, Ana Menüyü geri aç!
                          setState(prev => ({ ...prev, matchSetupComplete: true }));
                          setMenuVisible(true);
                        }
                      }}>
                        <Text style={[styles.modalButtonText, styles.neonWhiteText]}>{t.close}</Text>
                      </Pressable>
                      <Pressable style={({ pressed }) => [ styles.modalButton, styles.modalButtonNewMatch, { flex: 1, marginBottom: 0 }, pressed && styles.modalButtonPressed ]} onPress={async () => {
                        if (!setupPlayers.blue1 || !setupPlayers.blue2 || !setupPlayers.red1 || !setupPlayers.red2) {
                           return Alert.alert(t.missingPlayerTitle, t.missingPlayerMessage);
                        }
                        const startNewMatch = async () => {
                          const hasOngoing = (state.leftGames > 0 || state.rightGames > 0 || state.leftSets > 0 || state.rightSets > 0 || (state.pointLog && state.pointLog.length > 0));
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
                            setCustomTeamNameBlue(pers.customTeamNameBlue || '');
                            setCustomTeamNameRed(pers.customTeamNameRed || '');
                            setState({
                              ...getInitialState(),
                              matchSetupComplete: true,
                              isMatchActive: true,
                              isMiniGameActive: pers.isMiniGameActive,
                              miniGameCount: pers.miniGameCount,
                              miniGamePointsToWin: pers.miniGamePointsToWin,
                              players: setupPlayers,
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
                          
                          // İNTROYU TETİKLE (Müzik şov bitince GO tuşunda çalacak)
                          setShowIntro(true); 
                        };
                        if (setupFromOngoingMatchRef.current) {
                          setupFromOngoingMatchRef.current = false;
                          Alert.alert(
                            t.resetMatchConfirmTitle,
                            t.resetMatchConfirmMessage,
                            [
                              { text: t.cancel, style: 'cancel', onPress: () => { setState(prev => ({ ...prev, matchSetupComplete: true })); setupFromOngoingMatchRef.current = false; } },
                              { text: t.newMatch, onPress: startNewMatch }
                            ]
                          );
                          return;
                        }
                        await startNewMatch();
                      }}>
                        <Text style={[styles.modalButtonText, styles.neonCyanText]}>{t.startMatch}</Text>
                      </Pressable>
                    </View>
                  </ScrollView>
                </>
              )}
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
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
                          <Text style={{ color: '#ccff00', fontSize: 18, fontWeight: '900', fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' }}>{char}</Text>
                        </View>
                      ))}
                    </Pressable>
                    <Pressable onPress={() => setModalTab('shareMatch')} style={{ padding: 6, backgroundColor: 'rgba(0,212,255,0.15)', borderRadius: 8 }}>
                      <Ionicons name="arrow-forward" size={22} color="#00d4ff" />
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

{modalTab === 'matchDetails' && (() => {
              const m = state;
              const blue2 = getPlayerDetails(m.players?.blue2); 
              const blue1 = getPlayerDetails(m.players?.blue1); 
              const red1 = getPlayerDetails(m.players?.red1);   
              const red2 = getPlayerDetails(m.players?.red2);   
              
              // YENİ: Oyuncu isimliklerini çizen küçük yardımcı fonksiyon
              const renderDetailNameTag = (player, color, isInner) => (
                <View style={[styles.dbNameTag, isInner && { marginTop: -45 }]}>
                  <Text style={[styles.dbNameText, { color }]} numberOfLines={1}>{player.name}</Text>
                  <View style={styles.dbTagDetails}>
                    <Text style={{ fontSize: 14 }}>{player.flag}</Text>
                    <Text style={styles.dbAgeText}>{player.age}</Text>
                  </View>
                </View>
              );

              return (
              <View style={{ flex: 1, width: '100%', borderRadius: 20, overflow: 'hidden' }}>
                <ScrollView style={styles.logScrollView} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
                  
                  {/* ÜST KISIM: 3D MAÇ BANNER'I */}
                  <View style={styles.detailBanner}>
                    <View style={styles.detailCourtContainer} pointerEvents="none">
                      <Image source={require('../../assets/splash-parts/field2.png')} style={styles.detailCourtImage} resizeMode="stretch" />
                    </View>

                    {/* Tepe Takım İsimleri */}
                    <View style={styles.dbTeamNamesHeader} pointerEvents="none">
                      <Text style={styles.dbTeamNameLeft}>{getDisplayTeamName('blue').toUpperCase()}</Text>
                      <Text style={styles.dbTeamNameRight}>{getDisplayTeamName('red').toUpperCase()}</Text>
                    </View>

                    {/* Mavi Takım */}
                    <View style={styles.dbLeftBack}>
                      <Image source={blue2.avatar} style={[styles.dbAvatarSmall, isPortrait && { width: 70, height: 95 }]} resizeMode="contain" />
                      {renderDetailNameTag(blue2, '#00d4ff', false)}
                    </View>
                    <View style={styles.dbLeftFront}>
                      <Image source={blue1.avatar} style={[styles.dbAvatarBig, isPortrait && { width: 100, height: 140 }]} resizeMode="contain" />
                      {renderDetailNameTag(blue1, '#00d4ff', true)}
                    </View>
                    
                    {/* Kırmızı Takım */}
                    <View style={styles.dbRightBack}>
                      <Image source={red1.avatar} style={[styles.dbAvatarSmall, isPortrait && { width: 70, height: 95 }]} resizeMode="contain" />
                      {renderDetailNameTag(red1, '#ff3366', false)}
                    </View>
                    <View style={styles.dbRightFront}>
                      <Image source={red2.avatar} style={[styles.dbAvatarBig, isPortrait && { width: 100, height: 140 }]} resizeMode="contain" />
                      {renderDetailNameTag(red2, '#ff3366', true)}
                    </View>

                    {/* Ortadaki Karartma ve Skor */}
                    <View style={styles.dbScoreOverlay}>
                    <Text style={styles.dbDurationText}>V2 - {t.duration}: {formatDuration(getSafeDuration(m, true))}</Text>
                      <Text style={styles.dbSetsText}>{m.leftSets} <Text style={{color:'#666'}}>-</Text> {m.rightSets}</Text>
                      
                      {/* Set Skorları Alt Alta Renkli */}
                      <View style={styles.dbSetScoresRow}>
                        {matchDetailsData.map((set, idx) => (
                          <React.Fragment key={idx}>
                            <Pressable
                              style={{ flexDirection: 'row', alignItems: 'center' }}
                              onPress={() =>
                                setSetInfoModal({
                                  visible: true,
                                  title: `${t.set} ${idx + 1}`,
                                  leftGames: set.leftGames,
                                  rightGames: set.rightGames,
                                })
                              }
                            >
                              <Text style={{ color: '#00d4ff', fontSize: 16, fontWeight: 'bold' }}>{set.leftGames}</Text>
                              <Text style={{ color: '#fff', fontSize: 16, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                              <Text style={{ color: '#ff3366', fontSize: 16, fontWeight: 'bold' }}>{set.rightGames}</Text>
                            </Pressable>
                            {idx < matchDetailsData.length - 1 && <Text style={{ color: '#666', fontSize: 16, marginHorizontal: 8 }}>/</Text>}
                          </React.Fragment>
                        ))}
                      </View>
                    </View>
                  </View>

                  {/* ALT KISIM: ESKİ TİP SET DETAYLARI (Doğrudan Banner'ın Altında Başlar) */}
                  <View style={{ paddingTop: 20 }}>
                    {matchDetailsData.map((set, sIdx) => {
                      const isBlueSetWinner = set.leftGames > set.rightGames;
                      const isRedSetWinner = set.rightGames > set.leftGames;
                      const setWinnerColor = isBlueSetWinner ? '#00d4ff' : isRedSetWinner ? '#ff3366' : '#ffffff';

                      return (
                        <View key={sIdx} style={styles.setCard}>
                          <View style={styles.setCardHeader}>
                            <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }} onPress={() => setExpandedSets(prev => ({ ...prev, [sIdx]: !prev[sIdx] }))}>
                              <Ionicons name={expandedSets[sIdx] ? "chevron-up" : "chevron-down"} size={20} color={setWinnerColor} />
                              <Text style={[styles.setCardTitle, { color: setWinnerColor, fontSize: 16 }]}>{t.set} {sIdx + 1}</Text>
                              {(isBlueSetWinner || isRedSetWinner) && (<Ionicons name="flag" size={16} color={setWinnerColor} />)}
                              <Text style={styles.setDurationText}>({formatDuration((m.setStartTimes[sIdx + 1] || (m.matchWinner ? m.endTime : Date.now())) - m.setStartTimes[sIdx])})</Text>
                            </Pressable>
                            <Pressable
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 }}
                              onPress={() =>
                                setSetInfoModal({
                                  visible: true,
                                  title: `${t.set} ${sIdx + 1}`,
                                  leftGames: set.leftGames,
                                  rightGames: set.rightGames,
                                })
                              }
                            >
                              <Text style={{ color: '#00d4ff', fontSize: 16, fontWeight: '700' }}>{set.leftGames}</Text>
                              <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '700' }}>-</Text>
                              <Text style={{ color: '#ff3366', fontSize: 16, fontWeight: '700' }}>{set.rightGames}</Text>
                            </Pressable>
                          </View>

                          {expandedSets[sIdx] && (
                            <View style={styles.gamesList}>
                              {set.games.map((game, gIdx) => (
                                <View key={gIdx} style={[styles.newGameCard, { flexDirection: isPortrait ? 'column' : 'row', alignItems: isPortrait ? 'stretch' : 'center', justifyContent: 'space-between' }]}>
                                  {isPortrait && (
                                    <View style={{ flexDirection: 'column', gap: 6, marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)' }}>
                                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Text style={{ color: game.winner === 'blue' ? '#00d4ff' : (game.winner === 'red' ? '#ff3366' : '#ffffff'), fontWeight: 'bold', fontSize: 13 }}>{t.game} {gIdx + 1}</Text>
                                        <Text style={{ color: '#aaa', fontSize: 12 }}>({formatDuration(game.duration || 0)})</Text>
                                      </View>
                                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                        {game.server ? (
                                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                            <Ionicons name="tennisball" size={16} color={game.serverTeam === 'blue' ? '#00d4ff' : '#ff3366'} />
                                            <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }}>{game.server}</Text>
                                          </View>
                                        ) : <View />}
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                          <Text style={{ color: '#00d4ff', fontSize: 14, fontWeight: 'bold' }}>{game.scoreSoFar?.split('-')[0]}</Text>
                                          <Text style={{ color: '#666', fontSize: 14, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                          <Text style={{ color: '#ff3366', fontSize: 14, fontWeight: 'bold' }}>{game.scoreSoFar?.split('-')[1]}</Text>
                                        </View>
                                      </View>
                                    </View>
                                  )}

                                  <View style={[styles.scoreTable, isPortrait && { width: '100%' }, !isPortrait && { flex: 1 }, { flexDirection: 'row', overflow: 'hidden' }]}>
                                    <View style={{ width: 65, justifyContent: 'space-around', paddingVertical: 4 }}>
                                      <Text style={[styles.scoreTableTeam, { color: '#ff3366', width: '100%' }]} numberOfLines={1}>{getDisplayTeamName('red')}</Text>
                                      <Text style={[styles.scoreTableTeam, { color: '#00d4ff', width: '100%', marginTop: 8 }]} numberOfLines={1}>{getDisplayTeamName('blue')}</Text>
                                    </View>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
                                      <View style={{ flexDirection: 'column', gap: 8, paddingVertical: 4 }}>
                                        <View style={styles.scoreTablePoints}>
                                          {game.points.map((p, pIdx) => (
                                            <View key={`r-${pIdx}`} style={[styles.pointBadgeLog, { backgroundColor: p.side === 'red' ? '#ff3366' : 'rgba(255, 51, 102, 0.15)' }]}>
                                              <Text style={[styles.pointBadgeLogText, { color: p.side === 'red' ? '#ffffff' : 'rgba(255,255,255,0.4)' }]}>{p.red}</Text>
                                            </View>
                                          ))}
                                          <View style={[styles.pointBadgeLog, { backgroundColor: game.winner === 'red' ? '#ff3366' : 'transparent', transform: [{ scale: game.winner === 'red' ? 1.25 : 1 }] }]}>
                                            <Text style={[styles.pointBadgeLogText, { color: game.winner === 'red' ? '#ffffff' : '#444' }]}>{game.winner === 'red' ? 'W' : '-'}</Text>
                                          </View>
                                        </View>
                                        <View style={styles.scoreTablePoints}>
                                          {game.points.map((p, pIdx) => (
                                            <View key={`b-${pIdx}`} style={[styles.pointBadgeLog, { backgroundColor: p.side === 'blue' ? '#00d4ff' : 'rgba(0, 212, 255, 0.15)' }]}>
                                              <Text style={[styles.pointBadgeLogText, { color: p.side === 'blue' ? '#ffffff' : 'rgba(255,255,255,0.4)' }]}>{p.blue}</Text>
                                            </View>
                                          ))}
                                          <View style={[styles.pointBadgeLog, { backgroundColor: game.winner === 'blue' ? '#00d4ff' : 'transparent', transform: [{ scale: game.winner === 'blue' ? 1.25 : 1 }] }]}>
                                            <Text style={[styles.pointBadgeLogText, { color: game.winner === 'blue' ? '#ffffff' : '#444' }]}>{game.winner === 'blue' ? 'W' : '-'}</Text>
                                          </View>
                                        </View>
                                      </View>
                                    </ScrollView>
                                  </View>

                                  {!isPortrait && (
                                    <View style={{ alignItems: 'flex-end', justifyContent: 'center', marginLeft: 15, minWidth: 120 }}>
                                      {game.server && (
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                          <Ionicons name="tennisball" size={20} color={game.serverTeam === 'blue' ? '#00d4ff' : '#ff3366'} />
                                          <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }} numberOfLines={1}>{game.server}</Text>
                                        </View>
                                      )}
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                        <Text style={{ color: game.winner === 'blue' ? '#00d4ff' : (game.winner === 'red' ? '#ff3366' : '#ffffff'), fontWeight: 'bold', fontSize: 12 }}>{t.game} {gIdx + 1}</Text>
                                        <Text style={{ color: '#666', fontSize: 11 }}>({formatDuration(game.duration || 0)})</Text>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                          <Text style={{ color: '#00d4ff', fontSize: 13, fontWeight: 'bold' }}>{game.scoreSoFar?.split('-')[0]}</Text>
                                          <Text style={{ color: '#666', fontSize: 13, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                          <Text style={{ color: '#ff3366', fontSize: 13, fontWeight: 'bold' }}>{game.scoreSoFar?.split('-')[1]}</Text>
                                        </View>
                                      </View>
                                    </View>
                                  )}
                                </View>
                              ))}
                              
                              {set.isOngoing && set.currentPoints && set.currentPoints.length > 0 && (
                                <View style={[styles.newGameCard, { flexDirection: isPortrait ? 'column' : 'row', alignItems: isPortrait ? 'stretch' : 'center', justifyContent: 'space-between' }]}>
                                  {isPortrait && (
                                    <View style={{ flexDirection: 'column', gap: 6, marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)' }}>
                                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 13 }}>{t.game} {set.games.length + 1}</Text>
                                        <Text style={{ color: '#ccff00', fontSize: 12, fontWeight: 'bold' }}>(Live)</Text>
                                      </View>
                                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                          <Ionicons name="tennisball" size={16} color={state.servingTeam === 'blue' ? '#00d4ff' : '#ff3366'} />
                                          <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }}>{getCurrentServerName()}</Text>
                                        </View>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                          <Text style={{ color: '#00d4ff', fontSize: 14, fontWeight: 'bold' }}>{state.leftGames}</Text>
                                          <Text style={{ color: '#666', fontSize: 14, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                          <Text style={{ color: '#ff3366', fontSize: 14, fontWeight: 'bold' }}>{state.rightGames}</Text>
                                        </View>
                                      </View>
                                    </View>
                                  )}

                                  <View style={[styles.scoreTable, isPortrait && { width: '100%' }, !isPortrait && { flex: 1 }, { flexDirection: 'row', overflow: 'hidden' }]}>
                                    <View style={{ width: 65, justifyContent: 'space-around', paddingVertical: 4 }}>
                                      <Text style={[styles.scoreTableTeam, { color: '#ff3366', width: '100%' }]} numberOfLines={1}>{getDisplayTeamName('red')}</Text>
                                      <Text style={[styles.scoreTableTeam, { color: '#00d4ff', width: '100%', marginTop: 8 }]} numberOfLines={1}>{getDisplayTeamName('blue')}</Text>
                                    </View>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
                                      <View style={{ flexDirection: 'column', gap: 8, paddingVertical: 4 }}>
                                        <View style={styles.scoreTablePoints}>
                                          {set.currentPoints.map((p, pIdx) => (
                                            <View key={`r-${pIdx}`} style={[styles.pointBadgeLog, { backgroundColor: p.side === 'red' ? '#ff3366' : 'rgba(255, 51, 102, 0.15)' }]}>
                                              <Text style={[styles.pointBadgeLogText, { color: p.side === 'red' ? '#ffffff' : 'rgba(255,255,255,0.4)' }]}>{p.red}</Text>
                                            </View>
                                          ))}
                                          <View style={[styles.pointBadgeLog, { backgroundColor: 'transparent' }]}><Text style={[styles.pointBadgeLogText, { color: '#444' }]}>-</Text></View>
                                        </View>
                                        <View style={styles.scoreTablePoints}>
                                          {set.currentPoints.map((p, pIdx) => (
                                            <View key={`b-${pIdx}`} style={[styles.pointBadgeLog, { backgroundColor: p.side === 'blue' ? '#00d4ff' : 'rgba(0, 212, 255, 0.15)' }]}>
                                              <Text style={[styles.pointBadgeLogText, { color: p.side === 'blue' ? '#ffffff' : 'rgba(255,255,255,0.4)' }]}>{p.blue}</Text>
                                            </View>
                                          ))}
                                          <View style={[styles.pointBadgeLog, { backgroundColor: 'transparent' }]}><Text style={[styles.pointBadgeLogText, { color: '#444' }]}>-</Text></View>
                                        </View>
                                      </View>
                                    </ScrollView>
                                  </View>

                                  {!isPortrait && (
                                    <View style={{ alignItems: 'flex-end', justifyContent: 'center', marginLeft: 15, minWidth: 120 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                        <Ionicons name="tennisball" size={20} color={state.servingTeam === 'blue' ? '#00d4ff' : '#ff3366'} />
                                        <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }} numberOfLines={1}>{getCurrentServerName()}</Text>
                                      </View>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                        <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 12 }}>{t.game} {set.games.length + 1}</Text>
                                        <Text style={{ color: '#ccff00', fontSize: 11, fontWeight: 'bold' }}>(Live)</Text>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                          <Text style={{ color: '#00d4ff', fontSize: 13, fontWeight: 'bold' }}>{state.leftGames}</Text>
                                          <Text style={{ color: '#666', fontSize: 13, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                          <Text style={{ color: '#ff3366', fontSize: 13, fontWeight: 'bold' }}>{state.rightGames}</Text>
                                        </View>
                                      </View>
                                    </View>
                                  )}
                                </View>
                              )}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
              );
            })()}

          </View>
        </View>
      </Modal>

      <Modal
        visible={!!setInfoModal?.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setSetInfoModal(null)}
      >
        <Pressable style={styles.setInfoModalOverlay} onPress={() => setSetInfoModal(null)}>
          <Pressable style={styles.setInfoModalCard} onPress={() => {}}>
            <Text style={styles.setInfoModalTitle}>{setInfoModal?.title}</Text>
            <View style={styles.setInfoModalGamesRow}>
              <Text style={[styles.setInfoModalGamesBig, { color: '#00d4ff' }]}>{setInfoModal?.leftGames}</Text>
              <Text style={styles.setInfoModalGamesDash}> - </Text>
              <Text style={[styles.setInfoModalGamesBig, { color: '#ff3366' }]}>{setInfoModal?.rightGames}</Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.setInfoModalCloseBtn, pressed && { opacity: 0.85 }]}
              onPress={() => setSetInfoModal(null)}
            >
              <Text style={styles.setInfoModalCloseText}>{t.close}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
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
  setInfoModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  setInfoModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#111',
    borderRadius: 16,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: '#333',
    alignItems: 'center',
  },
  setInfoModalTitle: { fontSize: 18, fontWeight: '800', color: '#ffffff', marginBottom: 20, letterSpacing: 0.6, textAlign: 'center' },
  setInfoModalGamesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8, flexWrap: 'wrap' },
  setInfoModalGamesBig: { fontSize: 60, fontWeight: '900', lineHeight: 68 },
  setInfoModalGamesDash: { fontSize: 44, fontWeight: '800', color: 'rgba(255,255,255,0.55)' },
  setInfoModalCloseBtn: {
    marginTop: 26,
    paddingVertical: 14,
    paddingHorizontal: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 212, 255, 0.18)',
    borderWidth: 2,
    borderColor: '#00d4ff',
  },
  setInfoModalCloseText: { color: '#00d4ff', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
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
  logScrollView: { width: '100%', flex: 1 },
  logContent: { paddingVertical: 10, paddingBottom: 40 },
  matchInfoCard: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, marginBottom: 12 },
  matchInfoText: { color: '#aaa', fontSize: 12, flexShrink: 0 },
  setCard: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 12, marginBottom: 16 },
  setCardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)', paddingBottom: 8 },
  setCardTitle: { color: '#00d4ff', fontWeight: '700' },
  setDurationText: { color: '#666', fontSize: 10, marginTop: 2 },
  setCardScore: { color: '#ffffff', fontWeight: '700' },
  gamesList: { gap: 12 },
  gameLabel: { color: '#888', fontSize: 13, marginRight: 8 },
  newGameCard: { backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 8, padding: 10, marginBottom: 8, borderLeftWidth: 2, borderLeftColor: 'rgba(255,255,255,0.1)' },
  newGameHeader: { marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreTable: { flexDirection: 'column', gap: 6 },
  scoreTableRow: { flexDirection: 'row', alignItems: 'center' },
  scoreTableTeam: { width: 60, fontSize: 13, fontWeight: '700' },
  scoreTablePoints: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointBadgeLog: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  pointBadgeLogText: { fontSize: 11, fontWeight: '800' },
  historyCard: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 16, marginBottom: 12 },
  historyCardTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  historyCardDate: { color: '#aaa', fontSize: 12 },
  historyCardDuration: { color: '#aaa', fontSize: 12, fontWeight: '600' },
  historyCardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, alignItems: 'center' },
  historyCardTime: { color: '#aaa', fontSize: 12 },
  historyCardResult: { fontSize: 14, fontWeight: '700' },
  historyCardScore: { alignItems: 'center', marginTop: 4 },
  historyScoreText: { color: '#ffffff', fontSize: 24, fontWeight: '800' },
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
// YENİ: MAÇ DETAYLARI (BANNER) STİLLERİ
detailBanner: { width: '100%', height: 320, backgroundColor: '#000', position: 'relative', overflow: 'hidden', justifyContent: 'center', alignItems: 'center', borderBottomWidth: 3, borderBottomColor: '#222', borderRadius: 20 },
detailCourtContainer: { position: 'absolute', width: '200%', height: '300%', top: '-100%', left: '-50%', transform: [{ perspective: 600 }, { rotateX: '70deg' }], opacity: 0.6, zIndex: 0, justifyContent: 'center', alignItems: 'center' },
detailCourtImage: { width: '100%', height: '100%' },

dbTeamNamesHeader: { position: 'absolute', top: 15, width: '100%', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, zIndex: 100 },
dbTeamNameLeft: { color: '#00d4ff', fontSize: 22, fontWeight: '900', fontStyle: 'italic', textShadowColor: '#000', textShadowRadius: 6 },
dbTeamNameRight: { color: '#ff3366', fontSize: 22, fontWeight: '900', fontStyle: 'italic', textShadowColor: '#000', textShadowRadius: 6 },

dbAvatarBig: { width: 140, height: 190 }, 
dbAvatarSmall: { width: 93, height: 123, opacity: 0.9 }, 

dbLeftFront: { position: 'absolute', bottom: 20, right: '60%', zIndex: 10, alignItems: 'center' },
dbLeftBack: { position: 'absolute', bottom: 100, left: 5, zIndex: 5, alignItems: 'center' }, // 70px yukarı taşındı
dbRightFront: { position: 'absolute', bottom: 20, left: '60%', zIndex: 10, alignItems: 'center' },
dbRightBack: { position: 'absolute', bottom: 100, right: 5, zIndex: 5, alignItems: 'center' }, // 70px yukarı taşındı

dbNameTag: { backgroundColor: '#111', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: '#333', marginTop: -15, alignItems: 'center', maxWidth: 110, shadowColor: '#000', shadowOpacity: 1, shadowRadius: 5 },
dbNameText: { fontSize: 12, fontWeight: '900', textTransform: 'uppercase' },
dbTagDetails: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
dbAgeText: { color: '#aaa', fontSize: 10, fontWeight: 'bold' },

dbScoreOverlay: { position: 'absolute', top: 15, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.75)', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 16, alignItems: 'center', justifyContent: 'center', zIndex: 50, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
dbDurationText: { color: '#bbb', fontSize: 11, fontWeight: 'bold', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 },
dbSetsText: { color: '#ccff00', fontSize: 40, fontWeight: '900', fontStyle: 'italic', textShadowColor: '#000', textShadowRadius: 10 },
dbSetScoresRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' },
});