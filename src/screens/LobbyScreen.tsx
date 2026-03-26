// src/screens/LobbyScreen.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  View, Text, StyleSheet, Pressable, TextInput, Alert, KeyboardAvoidingView, 
  Platform, Modal, ScrollView, ActivityIndicator, StatusBar, useWindowDimensions, 
  FlatList, Image, Animated 
} from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
// @ts-ignore
import { Ionicons } from '@expo/vector-icons';
import { signOut, updateProfile } from 'firebase/auth'; 
import { collection, query, where, getDocs, addDoc, onSnapshot, doc, setDoc, arrayUnion, arrayRemove, getDoc, deleteDoc, updateDoc, orderBy, limit } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { getFunctions, httpsCallable } from 'firebase/functions';
import * as ImagePicker from 'expo-image-picker';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Device from 'expo-device';
import Constants from 'expo-constants';

import { auth, db, storage, app } from '../services/firebase'; 
import LanguageFlagPicker, { LanguageCode } from '../components/LanguageFlagPicker';
// @ts-ignore
import { useTheme, useThemeSetter, themeColors } from '../context/ThemeContext';
import UserDetailModal, { getLevelBadgeTheme } from '../components/UserDetailModal';
import LevelAssessmentModal from '../components/LevelAssessmentModal';
// @ts-ignore
import { LEVEL_ASSESSMENT_I18N } from '../i18n/levelAssessment';
// @ts-ignore
import { mergeAllUserMatchSettings } from '../utils/matchUserSettings';
import { findAchievementDefById, celebrationAchievementTitle } from '../utils/achievements';
import { LobbyPersonalizationDefaultsModal, LobbyRemoteDefaultsModal } from '../components/LobbyMatchDefaultsModals';

const PAST_MATCHES_STORAGE_KEY = '@padel_pastMatches';
const LEADERBOARD_DEFAULT_AVATAR = 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png';

const EXPO_EXECUTION_ENV = Constants.executionEnvironment ?? Constants.default?.executionEnvironment;
const EXPO_APP_OWNERSHIP = Constants.appOwnership ?? Constants.default?.appOwnership;
const IS_EXPO_GO = EXPO_EXECUTION_ENV === 'storeClient' || EXPO_APP_OWNERSHIP === 'expo';

let NotificationsModule: any = null;
if (!IS_EXPO_GO) {
  try {
    NotificationsModule = require('expo-notifications');
  } catch (e) {
    NotificationsModule = null;
  }
}

if (!IS_EXPO_GO && NotificationsModule) {
  NotificationsModule.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function mergeMatchesByStartTime(firebaseList: any[], otherList: any[]) {
  const map = new Map();
  const add = (m: any) => {
    if (m && m.startTime != null) map.set(String(m.startTime), m);
  };
  (Array.isArray(otherList) ? otherList : []).forEach(add);
  (Array.isArray(firebaseList) ? firebaseList : []).forEach(add);
  return Array.from(map.values()).sort((a: any, b: any) => (b.startTime || 0) - (a.startTime || 0));
}

function formatHistoryTime(timestamp: number) {
  const d = new Date(timestamp);
  return `${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function formatHistoryDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString();
}

function formatHistoryDuration(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function getHistorySafeDuration(m: any) {
  if (m.endTime) return m.endTime - m.startTime;
  const lastAction = m.pointLog?.length > 0 ? m.pointLog[m.pointLog.length - 1].timestamp : m.startTime;
  return lastAction - m.startTime;
}

function renderHistorySetScores(m: any) {
  const sets: any[] = [];
  if (!m.pointLog) return null;
  m.pointLog.forEach((entry: any, idx: number) => {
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

const LOBBY_I18N: Record<string, any> = {
  en: {
    welcome: 'Welcome,', startLiveStream: 'Start Live Stream', startLiveStreamDesc: 'Create a room and broadcast the match score to other devices in real time. (You have control)', createRoom: 'Create Room (Host)', createShort: 'Create',
    watchLive: 'Watch Live Match', watchLiveDesc: 'Enter the 8-digit code of your friend\'s match to follow the score live.', join: 'Join', codePlaceholder: 'CODE',
    playOffline: 'Play Offline (Classic)', logout: 'Log out', socialNetwork: 'Social',
    logoutConfirmTitle: 'Log out?', logoutConfirmMessage: 'Are you sure you want to log out? You will be taken to the login screen.', cancel: 'Cancel', confirm: 'Log out', logoutError: 'Could not log out.',
    padelNetwork: 'Padel Network', myFriends: 'My Friends', requests: 'Requests', searchPlayer: 'Search Player',
    noFriends: 'No friends yet.', noRequests: 'No pending requests.', requestHistory: 'Request History', sentRequests: 'Sent Requests',
    accepted: 'Accepted', rejected: 'Rejected', sendRequest: 'Send Request', searchPlaceholder: 'Name (min 4 chars) or Email',
    noResults: 'No results found.', warning: 'Warning', error: 'Error', info: 'Info', success: 'Success', roomCodeInvalid: 'Please enter a valid 8-digit room code.',
    searchMinChars: 'Please enter at least 4 characters to search.', searchError: 'Something went wrong while searching.',
    alreadyFriend: 'This user is already your friend.', alreadyAction: 'You have already taken action on this user (Sent or Rejected).', pendingFromThem: 'This user has already sent you a request. You can accept from the Requests tab.',
    requestSent: 'Friend request sent!', requestAcceptError: 'Could not accept request. Please try again.',
    friendsNowFormat: 'You are now friends with %s!',
    updateProfileTitle: 'Update Profile', updateProfileDesc: 'Edit your player card details', save: 'Save', usernameTaken: 'This username is already taken.', profileUpdated: 'Profile updated successfully.',
    fullName: 'Full Name', age: 'Age', gender: 'Gender', country: 'Country', male: 'Male', female: 'Female', username: 'Username', activeMatches: 'Active Matches', watch: 'Watch',
    tabLobby: 'Lobby', tabLeaderboard: 'Rankings', tabHistory: 'History', tabSettings: 'Settings',
    noRecentMatches: 'No recent matches', incompleteMatch: 'Incomplete', continueMatch: 'Continue match', deleteMatch: 'Delete match',
    wins: 'WINS!', blue: 'Blue', red: 'Red', delete: 'Delete', recentMatchesTitle: 'Recent matches',
    settingsTitle: 'Settings', personalizationDefaults: 'Personalization defaults', remoteDefaults: 'Remote defaults',
    settingsSignInToSync: 'Sign in to save match defaults to the cloud.',
    filterGlobal: 'Global', filterCountry: 'Country', filterCity: 'City',
    locationPermission: 'We need your location to show local rankings.',
    leaderboardEmpty: 'No ranked players in this list yet.',
    leaderboardSignIn: 'Sign in to view rankings.',
    leaderboardEmptyArea: 'No players found in this area yet.',
    leaderboardEmptyCta: 'Be the first to play a match!',
    leaderboardGlobalPlayer: 'Global Player',
    leaderboardPlayer: 'Player',
  },
  es: {
    welcome: 'Bienvenido,', startLiveStream: 'Iniciar transmisión', startLiveStreamDesc: 'Crea una sala y transmite el marcador en tiempo real. (Tú controlas)', createRoom: 'Crear sala (Host)', createShort: 'Crear',
    watchLive: 'Ver partido en vivo', watchLiveDesc: 'Introduce el código de 8 dígitos del partido para seguir el marcador en vivo.', join: 'Unirse', codePlaceholder: 'CÓDIGO',
    playOffline: 'Jugar sin conexión (Clásico)', logout: 'Cerrar', socialNetwork: 'Social',
    logoutConfirmTitle: '¿Cerrar sesión?', logoutConfirmMessage: '¿Seguro que quieres cerrar sesión? Volverás a la pantalla de inicio.', cancel: 'Cancelar', confirm: 'Cerrar sesión', logoutError: 'No se pudo cerrar sesión.',
    padelNetwork: 'Red Padel', myFriends: 'Mis amigos', requests: 'Solicitudes', searchPlayer: 'Buscar jugador',
    noFriends: 'Aún no tienes amigos.', noRequests: 'No hay solicitudes pendientes.', requestHistory: 'Historial', sentRequests: 'Enviadas',
    accepted: 'Aceptado', rejected: 'Rechazado', sendRequest: 'Enviar solicitud', searchPlaceholder: 'Nombre (mín. 4 caracteres) o correo',
    noResults: 'No se encontraron resultados.', warning: 'Aviso', error: 'Error', info: 'Info', success: 'Éxito', roomCodeInvalid: 'Introduce un código de sala de 8 dígitos.',
    searchMinChars: 'Introduce al menos 4 caracteres para buscar.', searchError: 'Error al buscar.',
    alreadyFriend: 'Este usuario ya es tu amigo.', alreadyAction: 'Ya has actuado con este usuario.', pendingFromThem: 'Este usuario ya te envió una solicitud. Acéptala en Solicitudes.',
    requestSent: '¡Solicitud enviada!', requestAcceptError: 'No se pudo aceptar. Intenta de nuevo.',
    friendsNowFormat: '¡Ya sois amigos con %s!',
    updateProfileTitle: 'Actualizar Perfil', updateProfileDesc: 'Edita los detalles de tu tarjeta', save: 'Guardar', usernameTaken: 'Este nombre ya está en uso.', profileUpdated: 'Perfil actualizado con éxito.',
    fullName: 'Nombre completo', age: 'Edad', gender: 'Género', country: 'País', male: 'Hombre', female: 'Mujer', username: 'Usuario', activeMatches: 'Partidos Activos', watch: 'Ver',
    tabLobby: 'Lobby', tabLeaderboard: 'Ranking', tabHistory: 'Historial', tabSettings: 'Ajustes',
    noRecentMatches: 'No hay partidos recientes', incompleteMatch: 'Incompleto', continueMatch: 'Continuar partido', deleteMatch: 'Eliminar partido',
    wins: '¡GANA!', blue: 'Azul', red: 'Rojo', delete: 'Eliminar', recentMatchesTitle: 'Partidos recientes',
    settingsTitle: 'Ajustes', personalizationDefaults: 'Valores de personalización', remoteDefaults: 'Valores del mando',
    settingsSignInToSync: 'Inicia sesión para guardar los valores por defecto.',
    filterGlobal: 'Mundial', filterCountry: 'País', filterCity: 'Ciudad',
    locationPermission: 'Necesitamos tu ubicación para los rankings locales.',
    leaderboardEmpty: 'Aún no hay jugadores clasificados en esta lista.',
    leaderboardSignIn: 'Inicia sesión para ver el ranking.',
    leaderboardEmptyArea: 'Aún no hay jugadores en esta zona.',
    leaderboardEmptyCta: '¡Sé el primero en jugar un partido!',
    leaderboardGlobalPlayer: 'Jugador global',
    leaderboardPlayer: 'Jugador',
  },
  tr: {
    welcome: 'Hoş Geldin,', startLiveStream: 'Canlı Yayın Başlat', startLiveStreamDesc: 'Bir oda kur ve maçın skorunu diğer cihazlara anlık olarak yayınla. (Kumanda sende olur)', createRoom: 'Oda Kur (Host)', createShort: 'Oda Kur',
    watchLive: 'Canlı Maç İzle', watchLiveDesc: 'Arkadaşının kurduğu maçın 8 haneli kodunu girerek skoru canlı takip et.', join: 'Katıl', codePlaceholder: 'KOD',
    playOffline: 'Çevrimdışı Oyna (Klasik)', logout: 'Çıkış', socialNetwork: 'Sosyal',
    logoutConfirmTitle: 'Çıkış yapılsın mı?', logoutConfirmMessage: 'Çıkış yapmak istediğinize emin misiniz? Giriş ekranına yönlendirileceksiniz.', cancel: 'İptal', confirm: 'Çıkış Yap', logoutError: 'Çıkış yapılamadı.',
    padelNetwork: 'Padel Ağı', myFriends: 'Arkadaşlarım', requests: 'İstekler', searchPlayer: 'Oyuncu Ara',
    noFriends: 'Henüz arkadaşınız yok.', noRequests: 'Bekleyen istek yok.', requestHistory: 'Geçmiş İstekler', sentRequests: 'Son Gönderilen İstekler',
    accepted: 'Kabul Edildi', rejected: 'Reddedildi', sendRequest: 'İstek Gönder', searchPlaceholder: 'Ad (En az 4 harf) veya E-posta',
    noResults: 'Sonuç bulunamadı.', warning: 'Uyarı', error: 'Hata', info: 'Bilgi', success: 'Başarılı', roomCodeInvalid: 'Lütfen 8 haneli geçerli bir oda kodu girin.',
    searchMinChars: 'Lütfen arama yapmak için en az 4 karakter girin.', searchError: 'Arama sırasında bir sorun oluştu.',
    alreadyFriend: 'Bu kullanıcı zaten arkadaşınız.', alreadyAction: 'Bu kullanıcıya daha önce bir işlem yaptınız (Gönderildi veya Reddedildi).', pendingFromThem: 'Bu kullanıcı size zaten istek göndermiş. İstekler sekmesinden kabul edebilirsiniz.',
    requestSent: 'Arkadaşlık isteği gönderildi!', requestAcceptError: 'İstek kabul edilemedi. Lütfen tekrar deneyin.',
    friendsNowFormat: '%s ile artık arkadaşsınız!',
    updateProfileTitle: 'Profili Güncelle', updateProfileDesc: 'Oyuncu kartı detaylarını düzenle', save: 'Kaydet', usernameTaken: 'Bu kullanıcı adı zaten alınmış.', profileUpdated: 'Profil başarıyla güncellendi.',
    fullName: 'Ad Soyad', age: 'Yaş', gender: 'Cinsiyet', country: 'Ülke', male: 'Erkek', female: 'Kadın', username: 'Kullanıcı Adı', activeMatches: 'Aktif Maçlarım', watch: 'İzle',
    tabLobby: 'Lobi', tabLeaderboard: 'Sıralama', tabHistory: 'Geçmiş', tabSettings: 'Ayarlar',
    noRecentMatches: 'Henüz kayıtlı maç yok', incompleteMatch: 'Yarım kalan', continueMatch: 'Maça devam', deleteMatch: 'Maçı sil',
    wins: 'KAZANDI!', blue: 'Mavi', red: 'Kırmızı', delete: 'Sil', recentMatchesTitle: 'Geçmiş maçlar',
    settingsTitle: 'Ayarlar', personalizationDefaults: 'Kişiselleştirme varsayılanları', remoteDefaults: 'Kumanda varsayılanları',
    settingsSignInToSync: 'Varsayılanları kaydetmek için giriş yap.',
    filterGlobal: 'Küresel', filterCountry: 'Ülke', filterCity: 'Şehir',
    locationPermission: 'Yerel sıralamalar için konum iznine ihtiyacımız var.',
    leaderboardEmpty: 'Bu listede henüz sıralanmış oyuncu yok.',
    leaderboardSignIn: 'Sıralamayı görmek için giriş yapın.',
    leaderboardEmptyArea: 'Bu bölgede henüz oyuncu yok.',
    leaderboardEmptyCta: 'İlk maçı sen oyna!',
    leaderboardGlobalPlayer: 'Küresel oyuncu',
    leaderboardPlayer: 'Oyuncu',
  },
};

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

interface CountryWheelPickerProps {
  data: typeof COUNTRIES;
  onSelect: (code: string) => void;
  language: string;
}
const CountryWheelPicker = ({ data, onSelect, language }: CountryWheelPickerProps) => {
  const ITEM_HEIGHT = 42; 
  const scrollY = React.useRef(new Animated.Value(0)).current;

  return (
    <View style={{ height: 210, width: '100%', alignSelf: 'center', overflow: 'hidden', marginVertical: 5 }}>
      <View style={{ position: 'absolute', top: 84, height: 42, width: '100%', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#00d4ff', backgroundColor: 'rgba(0, 212, 255, 0.05)', borderRadius: 8 }} pointerEvents="none" />
      <Animated.FlatList
        data={data}
        keyExtractor={item => item.code}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        bounces={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingVertical: 84 }}
        renderItem={({ item, index }: any) => {
          const inputRange = [(index - 2) * ITEM_HEIGHT, (index - 1) * ITEM_HEIGHT, index * ITEM_HEIGHT, (index + 1) * ITEM_HEIGHT, (index + 2) * ITEM_HEIGHT];
          const scale = scrollY.interpolate({ inputRange, outputRange: [0.8, 0.9, 1.1, 0.9, 0.8], extrapolate: 'clamp' });
          const opacity = scrollY.interpolate({ inputRange, outputRange: [0.3, 0.6, 1, 0.6, 0.3], extrapolate: 'clamp' });
          
          const displayName = (item.name as any)[language] || item.name.en;

          return (
            <Animated.View style={{ height: ITEM_HEIGHT, flexDirection: 'row', alignItems: 'center', transform: [{ scale }], opacity, paddingHorizontal: 10 }}>
              <Pressable style={{ flex: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }} onPress={() => onSelect(item.code)}>
                <Text style={{ fontSize: 24 }}>{item.flag}</Text>
                <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '700' }}>{displayName}</Text>
              </Pressable>
            </Animated.View>
          );
        }}
      />
    </View>
  );
};

export interface LobbyScreenProps {
  navigation: any;
  route: any;
}
  
export default function LobbyScreen({ navigation, route }: LobbyScreenProps) {
  const { height, width } = useWindowDimensions();
  const isPortrait = height > width;

  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;

    const registerForPushNotificationsAsync = async () => {
      if (Platform.OS === 'web') return; 
      
      const isExpoGo = IS_EXPO_GO;
      if (isExpoGo) {
        console.log('Expo Go ortamında Push Notification alınamaz. Gerçek bildirim testi için APK gereklidir.');
        return;
      }

      if (Device.isDevice) {
        if (!NotificationsModule) return;

        const { status: existingStatus } = await NotificationsModule.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
          const { status } = await NotificationsModule.requestPermissionsAsync();
          finalStatus = status;
        }
        if (finalStatus !== 'granted') {
          console.log('Bildirim izni alınamadı!');
          return;
        }

        if (Platform.OS === 'android') {
          try {
            await NotificationsModule.setNotificationChannelAsync('default', {
              name: 'PadeLTEA',
              description: 'Maç davetleri ve arkadaşlık bildirimleri',
              importance: NotificationsModule.AndroidImportance.HIGH,
              sound: 'default',
              vibrationPattern: [0, 250, 250, 250],
            });
          } catch (chErr) {
            console.log('Bildirim kanalı ayarı:', chErr);
          }
        }
        
        try {
          const tokenData = await NotificationsModule.getExpoPushTokenAsync();
          const token = tokenData.data;
          
          await setDoc(doc(db, 'users', auth.currentUser!.uid), { 
            expoPushToken: token 
          }, { merge: true });
          
        } catch (error) {
          console.log("Token alınırken hata (EAS Project ID ayarlı olmayabilir):", error);
        }
      } else {
        console.log('Push bildirimleri fiziksel bir cihaz gerektirir (Simülatörde çalışmaz)');
      }
    };

    registerForPushNotificationsAsync();
  }, []);

  const [roomCode, setRoomCode] = useState<string>('');
  const [language, setLanguage] = useState<string>('tr');

  const [socialModalVisible, setSocialModalVisible] = useState<boolean>(false);
  const [socialTab, setSocialTab] = useState<string>('friends'); 
  const [searchText, setSearchText] = useState<string>('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [incomingHistory, setIncomingHistory] = useState<any[]>([]);
  const [outgoingHistory, setOutgoingHistory] = useState<any[]>([]);
  const [myFriends, setMyFriends] = useState<any[]>([]);

  const [sentRequestsInSession, setSentRequestsInSession] = useState<string[]>([]); 
  const [activeMatchesList, setActiveMatchesList] = useState<any[]>([]); 
  const [liveGamesModalVisible, setLiveGamesModalVisible] = useState<boolean>(false); 
  /** Kendi profil kartı veya arkadaş detayı (UserDetailModal) */
  const [profileDetailUser, setProfileDetailUser] = useState<any | null>(null);

  const [profileModalVisible, setProfileModalVisible] = useState<boolean>(false);
  const [editUsername, setEditUsername] = useState<string>('');
  const [editFullName, setEditFullName] = useState<string>('');
  const [editAge, setEditAge] = useState<string>('');
  const [editGender, setEditGender] = useState<string>('M'); 
  const [editCountry, setEditCountry] = useState<string>('TR'); 
  const [updatingProfile, setUpdatingProfile] = useState<boolean>(false);
  const [pickingCountry, setPickingCountry] = useState<boolean>(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null); 
  const [uploadingAvatar, setUploadingAvatar] = useState<boolean>(false); 
  const [hideStatusBar, setHideStatusBar] = useState<boolean>(true); 

  const [aiAvatarUrl, setAiAvatarUrl] = useState<string | null>(null);
  
  const [aiAvatarsList, setAiAvatarsList] = useState<string[]>([]);
  const [selectedAiAvatar, setSelectedAiAvatar] = useState<string | null>(null);
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  const [generatingAvatar, setGeneratingAvatar] = useState<boolean>(false);
  const [myPadelLevel, setMyPadelLevel] = useState<number | string | null>(null);

  const [levelAssessmentCompleted, setLevelAssessmentCompleted] = useState<boolean | null>(null);
  const [levelAssessmentModalVisible, setLevelAssessmentModalVisible] = useState<boolean>(false);
  const assessmentAutoShownRef = useRef<boolean>(false);

  const [activeTab, setActiveTab] = useState<string>('lobby');
  const [pastMatches, setPastMatches] = useState<any[]>([]);
  const [lobbyMatchDefaults, setLobbyMatchDefaults] = useState<any>(() => mergeAllUserMatchSettings(null));
  const [personalizationModalVisible, setPersonalizationModalVisible] = useState<boolean>(false);
  const [remoteModalVisible, setRemoteModalVisible] = useState<boolean>(false);
  const [savingPersonalizationDefaults, setSavingPersonalizationDefaults] = useState<boolean>(false);
  const [savingRemoteDefaults, setSavingRemoteDefaults] = useState<boolean>(false);

  const [leaderboardFilter, setLeaderboardFilter] = useState<string>('global');
  const [leaderboardData, setLeaderboardData] = useState<any[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [profileCity, setProfileCity] = useState<string>('');
  const [profileCountry, setProfileCountry] = useState<string>('');

  /** Ana ekran / detay modal için Firestore kullanıcı alanları */
  const [lobbyGamification, setLobbyGamification] = useState<{
    xp?: number | null;
    level?: number | null;
    stats?: Record<string, unknown>;
    achievements?: unknown[];
    unseenAchievements?: { id: string; tier: number }[];
    totalMatches?: number | null;
    wins?: number | null;
    losses?: number | null;
  }>({});
  const [celebrationDismissBusy, setCelebrationDismissBusy] = useState(false);
  
  const profileModalOpenRef = useRef<boolean>(false); 
  useEffect(() => {
    profileModalOpenRef.current = profileModalVisible;
  }, [profileModalVisible]);

  const fadeAnim = useRef(new Animated.Value(0)).current; 
  const realPhotoOpacity = fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  useEffect(() => {
    if (aiAvatarUrl) {
      Animated.loop(
        Animated.sequence([
          Animated.delay(4000), 
          Animated.timing(fadeAnim, { toValue: 1, duration: 800, useNativeDriver: true }), 
          Animated.delay(4000), 
          Animated.timing(fadeAnim, { toValue: 0, duration: 800, useNativeDriver: true })  
        ])
      ).start();
    } else {
      fadeAnim.setValue(0); 
    }
  }, [aiAvatarUrl]);

  const t = LOBBY_I18N[language] || LOBBY_I18N.tr;
  const assessmentT = LEVEL_ASSESSMENT_I18N[language] || LEVEL_ASSESSMENT_I18N.en;
  const theme = useTheme();
  const setTheme = useThemeSetter() as any;
  const colors = themeColors[theme];

  const lobbyProfileBadgeTheme = React.useMemo(() => {
    if (myPadelLevel === undefined || myPadelLevel === null) return null;
    return getLevelBadgeTheme(myPadelLevel, assessmentT);
  }, [myPadelLevel, assessmentT]);

  const miniXpSafe = React.useMemo(() => {
    const rawXp = lobbyGamification.xp;
    const rawLevel = lobbyGamification.level;
    const xp = rawXp === undefined || rawXp === null ? 0 : Number(rawXp) || 0;
    const level = rawLevel === undefined || rawLevel === null ? 1 : Number(rawLevel) || 1;
    const pct = Math.min(100, Math.max(0, ((xp % 500) / 500) * 100));
    return { xp, level, pct };
  }, [lobbyGamification.xp, lobbyGamification.level]);

  const openSelfProfileDetail = useCallback(() => {
    if (!auth.currentUser) return;
    const { xp: safeXp, level: safeLevel } = miniXpSafe;
    setProfileDetailUser({
      uid: auth.currentUser.uid,
      username: editUsername || auth.currentUser.displayName || '',
      displayName: auth.currentUser.displayName || editUsername || 'Player',
      email: auth.currentUser.email || '',
      country: editCountry,
      photoURL: avatarUrl || undefined,
      aiAvatarUrl: aiAvatarUrl || undefined,
      padelLevel: myPadelLevel ?? undefined,
      totalMatches: lobbyGamification.totalMatches ?? 0,
      wins: lobbyGamification.wins ?? 0,
      losses: lobbyGamification.losses ?? 0,
      xp: safeXp,
      level: safeLevel,
      stats: lobbyGamification.stats,
      achievements: lobbyGamification.achievements,
    });
  }, [
    miniXpSafe,
    editUsername,
    editCountry,
    avatarUrl,
    aiAvatarUrl,
    myPadelLevel,
    lobbyGamification.totalMatches,
    lobbyGamification.wins,
    lobbyGamification.losses,
    lobbyGamification.stats,
    lobbyGamification.achievements,
  ]);

  const openProfileEditModal = useCallback(() => {
    if (!auth.currentUser) return;
    setProfileModalVisible(true);
  }, []);

  const lobbyDisplayName = editUsername || auth.currentUser?.displayName || 'Player';

  const renderLobbyMiniXpBar = () => (
    <View style={{ marginTop: 8, width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 }} pointerEvents="none">
      <Text style={{ color: '#ccff00', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>Lvl {miniXpSafe.level}</Text>
      <View
        style={{
          flex: 1,
          minWidth: 0,
          height: 4,
          borderRadius: 2,
          backgroundColor: 'rgba(255,255,255,0.1)',
          overflow: 'hidden',
        }}
      >
        <View style={{ width: `${miniXpSafe.pct}%`, height: '100%', backgroundColor: '#00d4ff', borderRadius: 2 }} />
      </View>
    </View>
  );

  const getFlag = (code: string) => COUNTRIES.find(c => c.code === code)?.flag || '🏳️';

  const sortedCountries = React.useMemo(() => {
    const regularCountries = COUNTRIES.filter(c => c.code !== 'OTHER');
    const otherCountry = COUNTRIES.find(c => c.code === 'OTHER');
    
    regularCountries.sort((a, b) => {
      const nameA = (a.name as any)[language] || a.name.en;
      const nameB = (b.name as any)[language] || b.name.en;
      return nameA.localeCompare(nameB, language);
    });
    
    return [...regularCountries, otherCountry];
  }, [language]);

  const DASHBOARD_TAB_BAR_HEIGHT = 64;

  const getHistoryDisplayTeamName = useCallback(
    (m: any, side: string) =>
      side === 'blue'
        ? (m.customTeamNameBlue && String(m.customTeamNameBlue).trim()) || t.blue
        : (m.customTeamNameRed && String(m.customTeamNameRed).trim()) || t.red,
    [t]
  );

  const renderLeaderboardItem = useCallback(
    ({ item, index }: any) => {
      const isFirst = index === 0;
      const isSecond = index === 1;
      const isThird = index === 2;

      let rankColor = theme === 'dark' ? '#888888' : '#666666';
      let rankSize = 16;
      if (isFirst) {
        rankColor = '#FFD700';
        rankSize = 22;
      } else if (isSecond) {
        rankColor = '#C0C0C0';
        rankSize = 20;
      } else if (isThird) {
        rankColor = '#CD7F32';
        rankSize = 18;
      }

      const locationText =
        item.city && item.country
          ? `${item.city}, ${item.country}`
          : item.city
            ? String(item.city)
            : item.country
              ? String(item.country)
              : t.leaderboardGlobalPlayer;

      const cardBg = theme === 'dark' ? '#1a1a1a' : colors.card || '#ffffff';
      const avatarBorder = theme === 'dark' ? '#333333' : colors.border;
      const avatarUri = item.aiAvatarUrl || item.avatarUrl || item.photoURL || LEADERBOARD_DEFAULT_AVATAR;
      const displayName = item.username || item.displayName || item.fullName || item.name || t.leaderboardPlayer;

      const lvl = parseFloat(item.padelLevel);
      const hasLevel = !Number.isNaN(lvl);
      const badgeTheme = hasLevel ? getLevelBadgeTheme(item.padelLevel, assessmentT) : { color: '#888888' };

      return (
        <Pressable
          onPress={() =>
            setProfileDetailUser({
              uid: item.id,
              username: item.username || item.displayName || item.fullName || '',
              displayName: item.displayName || item.username || item.fullName || '',
              email: item.email || '',
              country: item.country,
              city: item.city,
              photoURL: item.avatarUrl || item.photoURL,
              aiAvatarUrl: item.aiAvatarUrl,
              padelLevel: item.padelLevel,
              totalMatches: item.totalMatches,
              wins: item.wins,
              losses: item.losses,
              xp: item.xp,
              level: item.level,
              stats: item.stats,
              achievements: item.achievements,
              fullName: item.fullName,
            })
          }
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: cardBg,
            marginVertical: 6,
            marginHorizontal: 15,
            padding: 12,
            borderRadius: 15,
            borderWidth: isFirst ? 1 : 0,
            borderColor: isFirst ? '#FFD700' : 'transparent',
            shadowColor: isFirst ? '#FFD700' : '#000',
            shadowOffset: { width: 0, height: isFirst ? 0 : 2 },
            shadowOpacity: isFirst ? 0.35 : theme === 'dark' ? 0 : 0.06,
            shadowRadius: isFirst ? 10 : 4,
            elevation: isFirst ? 6 : 2,
            opacity: pressed ? 0.92 : 1,
          })}
        >
          <View style={{ width: 44, alignItems: 'center', justifyContent: 'center' }}>
            {isFirst ? <Ionicons name="trophy" size={20} color="#FFD700" style={{ marginBottom: 2 }} /> : null}
            {isSecond ? <Ionicons name="medal-outline" size={18} color="#C0C0C0" style={{ marginBottom: 2 }} /> : null}
            {isThird ? <Ionicons name="medal-outline" size={16} color="#CD7F32" style={{ marginBottom: 2 }} /> : null}
            <Text style={{ color: rankColor, fontSize: rankSize, fontWeight: 'bold' }}>#{index + 1}</Text>
          </View>

          <Image
            source={{ uri: avatarUri }}
            style={[{ width: 45, height: 45, borderRadius: 25, borderWidth: 1, borderColor: avatarBorder, backgroundColor: colors.inputBg }] as any}
          />

          <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: 'bold' }} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
              📍 {locationText}
            </Text>
          </View>

          <View
            style={{
              backgroundColor: theme === 'dark' ? '#000000' : '#0a0a0a',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: hasLevel ? badgeTheme.color : '#00ffff',
              minWidth: 50,
              alignItems: 'center',
              shadowColor: hasLevel ? badgeTheme.color : '#00ffff',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.35,
              shadowRadius: 6,
              elevation: 4,
            }}
          >
            <Text style={{ color: hasLevel ? badgeTheme.color : '#00ffff', fontWeight: '900', fontSize: 16 }}>
              {hasLevel ? lvl.toFixed(1) : 'NR'}
            </Text>
          </View>
        </Pressable>
      );
    },
    [theme, colors, assessmentT, t, setProfileDetailUser]
  );

  useEffect(() => {
    let unsub: any = null;
    let cancelled = false;

    (async () => {
      try {
        const stored = await AsyncStorage.getItem(PAST_MATCHES_STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) : [];
        if (!cancelled && Array.isArray(parsed) && parsed.length > 0) {
          setPastMatches(parsed.slice(0, 20));
        }
      } catch (e) {}

      if (!auth.currentUser || cancelled) return;
      try {
        unsub = onSnapshot(
          collection(db, 'users', auth.currentUser.uid, 'matchHistory'),
          (snap) => {
            const fb: any[] = [];
            snap.forEach((d) => fb.push(d.data()));
            setPastMatches((prev) => mergeMatchesByStartTime(fb, prev).slice(0, 20));
          },
          () => {}
        );
      } catch (e) {
        console.log('matchHistory listener', e);
      }
    })();

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [auth.currentUser?.uid]);

  const skipFirstPastMatchesPersist = useRef(true);
  useEffect(() => {
    if (skipFirstPastMatchesPersist.current) {
      skipFirstPastMatchesPersist.current = false;
      return;
    }
    AsyncStorage.setItem(PAST_MATCHES_STORAGE_KEY, JSON.stringify(pastMatches)).catch(() => {});
  }, [pastMatches]);

  const savePersonalizationDefaults = useCallback(
    async (payload: any) => {
      if (!auth.currentUser) {
        Alert.alert(t.warning, t.settingsSignInToSync);
        return;
      }
      setSavingPersonalizationDefaults(true);
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), { 'settings.personalization': payload });
        setPersonalizationModalVisible(false);
      } catch (e: any) {
        Alert.alert(t.error, e?.message || String(e));
      } finally {
        setSavingPersonalizationDefaults(false);
      }
    },
    [auth.currentUser, t]
  );

  const saveRemoteDefaults = useCallback(
    async (payload: any) => {
      if (!auth.currentUser) {
        Alert.alert(t.warning, t.settingsSignInToSync);
        return;
      }
      setSavingRemoteDefaults(true);
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), { 'settings.remote': payload });
        setRemoteModalVisible(false);
      } catch (e: any) {
        Alert.alert(t.error, e?.message || String(e));
      } finally {
        setSavingRemoteDefaults(false);
      }
    },
    [auth.currentUser, t]
  );

  const removeMatchFromHistory = useCallback(
    async (m: any) => {
      const st = m.startTime;
      setPastMatches((prev) => prev.filter((p) => p.startTime !== st));
      try {
        const stored = await AsyncStorage.getItem(PAST_MATCHES_STORAGE_KEY);
        const arr = stored ? JSON.parse(stored) : [];
        const next = (Array.isArray(arr) ? arr : []).filter((p: any) => p.startTime !== st);
        await AsyncStorage.setItem(PAST_MATCHES_STORAGE_KEY, JSON.stringify(next));
      } catch (e) {}
      if (auth.currentUser) {
        deleteDoc(doc(db, 'users', auth.currentUser.uid, 'matchHistory', String(st))).catch(() => {});
      }
    },
    []
  );

  useEffect(() => {
    const loadLanguage = async () => {
      const paramLang = route?.params?.language;
      if (paramLang && ['en', 'es', 'tr'].includes(paramLang)) {
        setLanguage(paramLang);
        try { await AsyncStorage.setItem('@padel_language', paramLang); } catch (e) {}
        return;
      }
      try {
        const stored = await AsyncStorage.getItem('@padel_language');
        if (stored && ['en', 'es', 'tr'].includes(stored)) setLanguage(stored);
      } catch (e) {}
    };
    loadLanguage();
  }, [route?.params?.language]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'friendRequests'), where('receiverId', '==', auth.currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reqs: any[] = [];
      snapshot.forEach(d => reqs.push({ id: d.id, ...d.data() }));
      reqs.sort((a, b) => b.timestamp - a.timestamp);
      setPendingRequests(reqs.filter(r => r.status === 'pending'));
      setIncomingHistory(reqs.filter(r => r.status !== 'pending').slice(0, 20)); 
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'friendRequests'), where('senderId', '==', auth.currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reqs: any[] = [];
      snapshot.forEach(d => reqs.push({ id: d.id, ...d.data() }));
      reqs.sort((a, b) => b.timestamp - a.timestamp);
      setOutgoingHistory(reqs.slice(0, 20)); 
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), async (document) => {
        if (document.exists()) {
            const data = document.data();

            setLevelAssessmentCompleted(data.levelAssessmentCompleted === true);
            setMyPadelLevel(data.padelLevel !== undefined && data.padelLevel !== null ? data.padelLevel : null);

            const merged = mergeAllUserMatchSettings(data.settings);
            setLobbyMatchDefaults(merged);

            if (!profileModalOpenRef.current) {
              setEditUsername(data.username || auth.currentUser?.displayName || '');
              setEditFullName(data.fullName || '');
              setEditAge(data.age || '');
              setEditGender(data.gender || 'M');
              setEditCountry(data.country || 'TR');
            }

            setProfileCity(typeof data.city === 'string' ? data.city.trim() : '');
            setProfileCountry(data.country ? String(data.country).trim().toUpperCase() : '');

            const unseenRaw = data.unseenAchievements;
            const unseenAchievements = Array.isArray(unseenRaw)
              ? unseenRaw
                  .map((x: any) => ({ id: String(x?.id ?? ''), tier: Number(x?.tier) }))
                  .filter((x: { id: string; tier: number }) => x.id && Number.isFinite(x.tier))
              : [];

            setLobbyGamification({
              xp: data.xp,
              level: data.level,
              stats: data.stats,
              achievements: data.achievements,
              unseenAchievements,
              totalMatches: data.totalMatches,
              wins: data.wins,
              losses: data.losses,
            });
            
            if (data.avatarUrl) setAvatarUrl(data.avatarUrl); 
            if (data.aiAvatarUrl) setAiAvatarUrl(data.aiAvatarUrl);

            let fetchedAvatars = data.aiAvatars || [];
            if (data.aiAvatarUrl && !fetchedAvatars.includes(data.aiAvatarUrl)) {
                fetchedAvatars = [...fetchedAvatars, data.aiAvatarUrl].slice(-3);
            }
            if (!profileModalOpenRef.current) {
                setAiAvatarsList(fetchedAvatars);
                setSelectedAiAvatar(data.aiAvatarUrl || null);
            } else {
                setAiAvatarsList(prev => {
                    if (data.aiAvatarUrl && !prev.includes(data.aiAvatarUrl)) {
                        const newList = [...prev, data.aiAvatarUrl].slice(-3);
                        setSelectedAiAvatar(data.aiAvatarUrl); 
                        return newList;
                    }
                    return prev;
                });
            }

        const friendUids = data.friends || [];
        if (friendUids.length > 0) {
          const fList: any[] = [];
          for (let uid of friendUids) {
            try {
              const fDoc = await getDoc(doc(db, 'users', uid));
              if (fDoc.exists()) {
                const fData = fDoc.data();
                fList.push({
                  ...(fData || {}),
                  uid: fDoc.id,
                  padelLevel: fData?.padelLevel,
                });
              }
            } catch (e) {}
          }
          setMyFriends(fList);
        } else {
          setMyFriends([]);
        }
      } else {
        setLevelAssessmentCompleted(false);
        setMyPadelLevel(null);
        setLobbyMatchDefaults(mergeAllUserMatchSettings(null));
        setProfileCity('');
        setProfileCountry('');
        setLobbyGamification({});
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!auth.currentUser) {
      setLevelAssessmentCompleted(null);
      setMyPadelLevel(null);
      assessmentAutoShownRef.current = false;
      setLevelAssessmentModalVisible(false);
      setLobbyMatchDefaults(mergeAllUserMatchSettings(null));
      setProfileCity('');
      setProfileCountry('');
      setLobbyGamification({});
      setProfileDetailUser(null);
    }
  }, [auth.currentUser?.uid]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!auth.currentUser) return;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelled || status !== 'granted') return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        const places = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        const geo = places && places[0];
        if (!geo || cancelled) return;
        const city = (geo.city || geo.subregion || geo.region || '').trim();
        const country = (geo.isoCountryCode || '').trim().toUpperCase();
        const userRef = doc(db, 'users', auth.currentUser.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists() || cancelled) return;
        const d = snap.data();
        const prevCity = typeof d.city === 'string' ? d.city.trim() : '';
        const prevCountry = d.country ? String(d.country).trim().toUpperCase() : '';
        const updates: any = {};
        if (city && (!prevCity || prevCity.toLowerCase() !== city.toLowerCase())) updates.city = city;
        if (country && (!prevCountry || prevCountry !== country)) updates.country = country;
        if (Object.keys(updates).length > 0) {
          await updateDoc(userRef, updates);
        }
      } catch (e) {
        console.log('LobbyScreen location sync', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.currentUser?.uid]);

  useEffect(() => {
    if (activeTab !== 'leaderboard') return;
    if (!auth.currentUser) {
      setLeaderboardData([]);
      setLeaderboardLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLeaderboardLoading(true);
      setLeaderboardError(null);
      try {
        const usersCol = collection(db, 'users');
        let q;
        if (leaderboardFilter === 'global') {
          q = query(usersCol, orderBy('padelLevel', 'desc'), limit(100));
        } else if (leaderboardFilter === 'country') {
          if (!profileCountry) {
            setLeaderboardData([]);
            setLeaderboardLoading(false);
            return;
          }
          q = query(usersCol, where('country', '==', profileCountry), orderBy('padelLevel', 'desc'), limit(100));
        } else if (leaderboardFilter === 'city') {
          if (!profileCity) {
            setLeaderboardData([]);
            setLeaderboardLoading(false);
            return;
          }
          q = query(usersCol, where('city', '==', profileCity), orderBy('padelLevel', 'desc'), limit(100));
        } else {
          setLeaderboardData([]);
          setLeaderboardLoading(false);
          return;
        }
        const snap = await getDocs(q);
        if (cancelled) return;
        const rows: any[] = [];
        snap.forEach((d) => {
          const u = { id: d.id, ...((d.data() || {}) as any) };
          if (u.padelLevel !== undefined && u.padelLevel !== null && !Number.isNaN(parseFloat(u.padelLevel as string))) {
            rows.push(u);
          }
        });
        rows.sort((a, b) => parseFloat(b.padelLevel) - parseFloat(a.padelLevel));
        setLeaderboardData(rows.slice(0, 100));
      } catch (e: any) {
        if (!cancelled) {
          setLeaderboardError(e?.message || String(e));
          setLeaderboardData([]);
        }
      } finally {
        if (!cancelled) setLeaderboardLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, leaderboardFilter, profileCity, profileCountry, auth.currentUser?.uid]);

  useEffect(() => {
    if (!auth.currentUser) return;
    if (levelAssessmentCompleted !== false) return;
    if (assessmentAutoShownRef.current) return;
    assessmentAutoShownRef.current = true;
    setLevelAssessmentModalVisible(true);
  }, [auth.currentUser, levelAssessmentCompleted]);

  useEffect(() => {
    const currentUserName = auth.currentUser?.displayName;
    if (!currentUserName) return;

    const matchesRef = collection(db, 'matches');
    const unsubscribes: any[] = [];
    const matchesMap = new Map(); 

    const updateState = () => {
      setActiveMatchesList(Array.from(matchesMap.values()).sort((a, b) => b.startTime - a.startTime));
    };

    const positions = ['blue1', 'blue2', 'red1', 'red2'];
    positions.forEach(pos => {
      const q = query(matchesRef, where(`players.${pos}`, '==', currentUserName));
      const unsub = onSnapshot(q, (snap) => {
        snap.docChanges().forEach(change => {
          const docData = change.doc.data();
          const docId = change.doc.id;

          const lastUpdatedMs = (() => {
            const v = docData.lastUpdatedAt;
            if (v == null) return null;
            if (typeof v === 'number' && !Number.isNaN(v)) return v;
            if (typeof v?.toMillis === 'function') return v.toMillis();
            if (typeof v?.seconds === 'number') return v.seconds * 1000;
            return null;
          })();

          const isCompleted =
            docData.status === 'completed' ||
            !!docData.matchWinner;

          if (change.type === 'removed' || isCompleted) {
            matchesMap.delete(docId);
          } else {
            const isStandby =
              lastUpdatedMs != null &&
              Date.now() - lastUpdatedMs > 15 * 60 * 1000;
            if (isStandby || docData.status === 'standby') {
              matchesMap.delete(docId);
            } else {
              matchesMap.set(docId, { id: docId, ...docData });
            }
          }
        });
        updateState();
      });
      unsubscribes.push(unsub);
    });

    return () => unsubscribes.forEach(fn => fn());
  }, [auth.currentUser?.displayName]);

  const handleSearchUser = async () => {
    const term = searchText.trim();
    if (term.length < 4) return Alert.alert(t.warning, t.searchMinChars);

    setSearching(true);
    try {
      const usersRef = collection(db, 'users');
      const termLower = term.toLowerCase();
      const termCapitalized = term.charAt(0).toUpperCase() + term.slice(1);

      const qUser = query(usersRef, where('username', '>=', term), where('username', '<=', term + '\uf8ff'));
      const userSnap = await getDocs(qUser);
      
      const qEmail = query(usersRef, where('email', '>=', termLower), where('email', '<=', termLower + '\uf8ff'));
      const emailSnap = await getDocs(qEmail);

      const qFullName = query(usersRef, where('fullName', '>=', term), where('fullName', '<=', term + '\uf8ff'));
      const fullNameSnap = await getDocs(qFullName);
      
      const qFullNameCap = query(usersRef, where('fullName', '>=', termCapitalized), where('fullName', '<=', termCapitalized + '\uf8ff'));
      const fullNameCapSnap = await getDocs(qFullNameCap);
      
      const found: any[] = [];
      const addToList = (docSnap: any) => {
        const isMe = docSnap.id === auth.currentUser?.uid;
        const isAlreadyFound = found.find(x => x.uid === docSnap.id);
        const isAlreadyFriend = myFriends.find(f => f.uid === docSnap.id);
        
        if (!isMe && !isAlreadyFound && !isAlreadyFriend) {
          found.push({ uid: docSnap.id, ...docSnap.data() }); 
        }
      };
      
      userSnap.forEach(addToList);
      emailSnap.forEach(addToList);
      fullNameSnap.forEach(addToList);
      fullNameCapSnap.forEach(addToList);
      
      setSearchResults(found);
    } catch (error) {
      console.log("Search error:", error);
      Alert.alert(t.error, t.searchError);
    }
    setSearching(false);
  };

  const sendFriendRequest = async (targetUser: any) => {
    if (!auth.currentUser) return;
    if (myFriends.find(f => f.uid === targetUser.uid)) return Alert.alert(t.info, t.alreadyFriend);
    const reqRef = collection(db, 'friendRequests');
    const q1 = query(reqRef, where('senderId', '==', auth.currentUser.uid), where('receiverId', '==', targetUser.uid));
    const snap1 = await getDocs(q1);
    if (!snap1.empty) return Alert.alert(t.info, t.alreadyAction);
    
    const q2 = query(reqRef, where('senderId', '==', targetUser.uid), where('receiverId', '==', auth.currentUser.uid), where('status', '==', 'pending'));
    const snap2 = await getDocs(q2);
    if (!snap2.empty) return Alert.alert(t.info, t.pendingFromThem);

    await addDoc(reqRef, {
        senderId: auth.currentUser.uid,
        senderName: auth.currentUser.displayName || 'Oyuncu', 
        receiverId: targetUser.uid,
        receiverName: targetUser.username,
        status: 'pending',
        timestamp: Date.now()
      });
      setSentRequestsInSession(prev => [...prev, targetUser.uid]); 
      Alert.alert(t.success, t.requestSent);
  };

  const acceptRequest = async (req: any) => {
    if (!auth.currentUser) return;
    try {
      const myRef = doc(db, 'users', auth.currentUser.uid);
      const senderRef = doc(db, 'users', req.senderId);
      await setDoc(myRef, { friends: arrayUnion(req.senderId) }, { merge: true });
      await setDoc(senderRef, { friends: arrayUnion(auth.currentUser.uid) }, { merge: true });
      await setDoc(doc(db, 'friendRequests', req.id), { status: 'accepted' }, { merge: true });
      Alert.alert(t.success, (t.friendsNowFormat || '%s ile artık arkadaşsınız!').replace('%s', req.senderName));
    } catch(e) {
      Alert.alert(t.error, t.requestAcceptError);
    }
  };

  const rejectRequest = async (req: any) => {
    try { await setDoc(doc(db, 'friendRequests', req.id), { status: 'rejected' }, { merge: true }); } catch(e) {}
  };

  const handleLevelAssessmentComplete = async (totalMu: number, calculatedLevel: number) => {
    if (!auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        padelLevel: calculatedLevel,
        trueSkill: { mu: totalMu, sigma: 6.0 },
        levelAssessmentCompleted: true,
      });
      setLevelAssessmentCompleted(true);
      setLevelAssessmentModalVisible(false);
    } catch (err: any) {
      console.error(err);
      Alert.alert(t.error, err?.message || String(err));
    }
  };

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      if (window.confirm(t.logoutConfirmMessage)) {
        setSocialModalVisible(false);
        signOut(auth).catch(() => Alert.alert(t.error, t.logoutError));
      }
    } else {
      Alert.alert(t.logoutConfirmTitle, t.logoutConfirmMessage, [
          { text: t.cancel, style: 'cancel' },
          { text: t.confirm, style: 'destructive', onPress: async () => {
            try {
              setSocialModalVisible(false);
              await signOut(auth);
            } catch (error) { Alert.alert(t.error, t.logoutError); }
          }}
      ]);
    }
  };

  const startOfflineMatch = () => { navigation.navigate('MatchScreen', { mode: 'offline' }); };

  const hostMatch = () => {
    const code = Math.floor(10000000 + Math.random() * 90000000).toString();
    navigation.navigate('MatchScreen', { mode: 'host', roomId: code });
  };

  const joinMatch = () => {
    if (roomCode.length !== 8) return Alert.alert(t.error, t.roomCodeInvalid);
    navigation.navigate('MatchScreen', { mode: 'viewer', roomId: roomCode });
  };

  const handleUpdateProfile = async () => {
    const newName = editUsername.trim();
    if (!newName || newName.length < 3 || !auth.currentUser) return;
    
    setUpdatingProfile(true);
    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('username', '==', newName));
      const snap = await getDocs(q);
      
      const isTakenByOther = snap.docs.some(d => d.id !== auth.currentUser!.uid);
      if (isTakenByOther) {
        setUpdatingProfile(false);
        return Alert.alert(t.error, t.usernameTaken);
      }

      await updateProfile(auth.currentUser, { displayName: newName });
      
      await setDoc(doc(db, 'users', auth.currentUser.uid), { 
          username: newName,
          fullName: editFullName.trim(),
          age: editAge.trim(),
          gender: editGender,
          country: editCountry,
          avatarUrl: avatarUrl,
          aiAvatarUrl: selectedAiAvatar, 
          aiAvatars: aiAvatarsList
        }, { merge: true });
            
      setProfileModalVisible(false);
      Alert.alert(t.success, t.profileUpdated);
    } catch (e) {
      Alert.alert(t.error, "Profil güncellenemedi.");
    }
    setUpdatingProfile(false);
  };

  const handleGenerateAvatar = async () => {
    if (!auth.currentUser) return;
    if (!avatarUrl) return Alert.alert(t.warning || "Uyarı", "Lütfen önce bir profil fotoğrafı (gerçek fotoğraf) yükleyin.");
    if (aiAvatarsList.length >= 3) return Alert.alert(t.info || "Bilgi", "Maksimum 3 adet avatar oluşturabilirsiniz.");
    
    setGeneratingAvatar(true);
    try {
      const functions = getFunctions(app);
      const generateAvatar = httpsCallable(functions, 'generatePlayerAvatar');
      const res: any = await generateAvatar({ selfieUrl: avatarUrl, uid: auth.currentUser.uid });
      
      if (res.data && res.data.avatarUrl) {
          const newUrl = res.data.avatarUrl;
          const newList = [...aiAvatarsList, newUrl].slice(-3);
          setAiAvatarsList(newList);
          setSelectedAiAvatar(newUrl);
          await setDoc(doc(db, 'users', auth.currentUser.uid), { aiAvatarUrl: newUrl, aiAvatars: newList }, { merge: true });
      }
      Alert.alert(t.success || "Başarılı", "Yeni avatar oluşturma talebi alındı. Arka planda işleniyor...");
    } catch (error) {
      console.log("Generate Avatar Error:", error);
      Alert.alert(t.error || "Hata", "Avatar oluşturulamadı.");
    }
    setGeneratingAvatar(false);
  };

  const handlePickImage = async () => {
    if (Platform.OS === 'web') {
      openPicker(false);
    } else {
      Alert.alert(
        "Fotoğraf Ekle",
        "Lütfen bir kaynak seçin",
        [
          { text: t.cancel || "İptal", style: "cancel" },
          { text: "Kamera", onPress: () => openPicker(true) },
          { text: "Galeri", onPress: () => openPicker(false) }
        ],
        { cancelable: true }
      );
    }
  };

  const openPicker = async (useCamera: boolean) => {
    try {
      if (useCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') throw new Error("Kamera izni reddedildi.");
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') throw new Error("Galeri izni reddedildi.");
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.3,
      };

      let result = useCamera 
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await uploadImage(result.assets[0].uri);
      }
    } catch (error: any) {
      if (error.message.includes("izni")) {
        Alert.alert("İzin Hatası", error.message);
      }
    }
  };

  const uploadImage = async (uri: string) => {
    if (!auth.currentUser) return;
    setUploadingAvatar(true);
    try {
      const blob: any = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = function() { resolve(xhr.response); };
        xhr.onerror = function(e) { reject(new TypeError('Network request failed')); };
        xhr.responseType = 'blob';
        xhr.open('GET', uri, true);
        xhr.send(null);
      });

      const fileRef = ref(storage, `avatars/${auth.currentUser.uid}`);
      await uploadBytes(fileRef, blob);
      const url = await getDownloadURL(fileRef);
      
      setAvatarUrl(url); 
      blob.close(); 

      await setDoc(doc(db, 'users', auth.currentUser.uid), { avatarUrl: url }, { merge: true });

      try {
        const functions = getFunctions(app); 
        const generateAvatar = httpsCallable(functions, 'generatePlayerAvatar');
        await generateAvatar({ selfieUrl: url, uid: auth.currentUser.uid });
        Alert.alert(t.success, "Yapay Zeka avatarın oluşturuldu ve profiline eklendi!");
      } catch (funcError: any) {
        Alert.alert("Bağlantı Hatası", "Hata detayı: " + funcError.message);
        console.log("AI Avatar oluşturulamadı:", funcError);
      }

    } catch (error) {
      console.log("Upload Error:", error);
      Alert.alert(t.error, "Fotoğraf yüklenemedi. Firebase Storage kurallarınızı kontrol edin.");
    }
    setUploadingAvatar(false);
  };

const renderCreateCard = () => (
  <View style={[styles.headerCenterCard, { backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)', borderColor: colors.border }, isPortrait && { width: '100%', marginBottom: 0 }]}>
    <View style={[styles.createRow, { alignItems: 'center' }]}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <Ionicons name="wifi" size={28} color="#00d4ff" />
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: isPortrait ? 15 : 14 }} numberOfLines={1}>
          {t.createShort}
        </Text>
      </View>
      <Pressable style={styles.createVerticalButton} onPress={hostMatch}>
        <Ionicons name="add" size={28} color="#000" />
      </Pressable>
    </View>
  </View>
);

const renderJoinCard = () => (
  <View style={[styles.card, { backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)', borderColor: colors.border }, isPortrait && { padding: 16 }]}>
    <View style={[styles.joinRow, isPortrait && { gap: 8 }]}>
      <View style={styles.otpContainer}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((_, index) => (
          <View key={index} style={[styles.otpBox, { backgroundColor: theme === 'dark' ? 'rgba(0,0,0,0.5)' : '#fff', borderColor: colors.border }, roomCode.length === index && styles.otpBoxActive]}>
            <Text style={[styles.otpText, { color: theme === 'dark' ? '#ccff00' : '#88aa00' }, isPortrait && { fontSize: 18 }]} adjustsFontSizeToFit numberOfLines={1}>{roomCode[index] || ''}</Text>
          </View>
        ))}
        <TextInput 
          style={styles.hiddenInput}
          keyboardType="number-pad"
          maxLength={8}
          value={roomCode}
          onChangeText={(text) => setRoomCode(text.replace(/[^0-9]/g, ''))}
          caretHidden={true}
        />
      </View>
      <Pressable style={[styles.primaryButton, { flex: 0, width: isPortrait ? 60 : 80, marginTop: 0, backgroundColor: '#ccff00', height: 48, justifyContent: 'center' }]} onPress={joinMatch}>
        <Text style={[styles.primaryButtonText, { color: '#000' }]}>{t.join}</Text>
      </Pressable>
      
      {activeMatchesList.length > 0 && (
          <Pressable 
            style={{ width: 48, height: 48, backgroundColor: theme === 'dark' ? 'rgba(204, 255, 0, 0.15)' : 'rgba(136, 170, 0, 0.1)', borderRadius: 12, borderWidth: 2, borderColor: theme === 'dark' ? '#ccff00' : '#88aa00', justifyContent: 'center', alignItems: 'center', position: 'relative' }} 
            onPress={() => setLiveGamesModalVisible(true)}
          >
            <Ionicons name="arrow-forward" size={28} color={theme === 'dark' ? '#ccff00' : '#88aa00'} />
            {activeMatchesList.length > 1 && (
              <View style={{ position: 'absolute', top: -8, right: -8, backgroundColor: colors.danger, width: 22, height: 22, borderRadius: 11, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: colors.card }}>
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>{activeMatchesList.length}</Text>
              </View>
            )}
          </Pressable>
        )}
    </View>
  </View>
);

const renderOfflineButton = () => (
  <Pressable style={[styles.offlineButton, { borderColor: colors.border }, isPortrait && { paddingVertical: 12 }]} onPress={startOfflineMatch}>
    <Ionicons name="tennisball-outline" size={20} color={colors.text} />
    <Text style={[styles.offlineButtonText, { color: colors.text }]}>{t.playOffline}</Text>
  </Pressable>
);

  const achievementCelebrationUserData = React.useMemo(() => {
    if (!auth.currentUser) return null;
    const list = lobbyGamification.unseenAchievements;
    if (!Array.isArray(list) || list.length === 0) return null;
    return { uid: auth.currentUser.uid, unseenAchievements: list };
  }, [auth.currentUser?.uid, lobbyGamification.unseenAchievements]);

  const achievementCelebrationUi = React.useMemo(() => {
    if (!achievementCelebrationUserData?.unseenAchievements?.length) return null;
    const first = achievementCelebrationUserData.unseenAchievements[0];
    const def = findAchievementDefById(first.id);
    const iconName = (def?.iconName ?? 'ribbon') as keyof typeof Ionicons.glyphMap;
    const activeColor = def?.activeColor ?? '#ccff00';
    const titleText = def
      ? celebrationAchievementTitle(def, first.tier, language)
      : language === 'tr'
        ? 'Yeni başarım!'
        : language === 'es'
          ? '¡Nuevo logro!'
          : 'New achievement!';
    return { first, iconName, activeColor, titleText };
  }, [achievementCelebrationUserData, language]);

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar hidden={hideStatusBar} />
      
      {isPortrait ? (
        <>
          {activeTab === 'lobby' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 10, gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, flex: 1, overflow: 'hidden' }}>
                  <Pressable onPress={openSelfProfileDetail} style={{ width: 56, height: 56, flexShrink: 0 }}>
                    <View style={{ width: 56, height: 56, position: 'relative' }}>
                      <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: '#00d4ff', overflow: 'hidden' }}>
                        <Animated.Image source={{ uri: avatarUrl || 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png' }} style={[{ width: '100%', height: '100%', opacity: realPhotoOpacity }] as any} />
                        {aiAvatarUrl && <Animated.Image source={{ uri: aiAvatarUrl }} style={[{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: fadeAnim }] as any} />}
                      </View>
                      {lobbyProfileBadgeTheme && (
                        <View
                          style={{
                            position: 'absolute',
                            bottom: -4,
                            right: -6,
                            backgroundColor: '#111',
                            borderRadius: 10,
                            borderWidth: 2,
                            borderColor: lobbyProfileBadgeTheme.color,
                            paddingHorizontal: 5,
                            paddingVertical: 2,
                            shadowColor: lobbyProfileBadgeTheme.color,
                            shadowOffset: { width: 0, height: 0 },
                            shadowOpacity: 1,
                            shadowRadius: 5,
                            elevation: 5,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ color: lobbyProfileBadgeTheme.color, fontWeight: '900', fontSize: 10 }}>
                            {parseFloat(myPadelLevel as string).toFixed(1)}
                          </Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                  <View style={{ flex: 1, justifyContent: 'center', minWidth: 0 }}>
                    <Pressable onPress={openSelfProfileDetail}>
                      <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 2 }}>{t.welcome}</Text>
                    </Pressable>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Pressable onPress={openSelfProfileDetail} style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: 'bold' }} numberOfLines={1}>
                          {lobbyDisplayName}
                        </Text>
                      </Pressable>
                      <Pressable onPress={openProfileEditModal} hitSlop={10} accessibilityLabel="Edit profile">
                        <Ionicons name="pencil" size={14} color={colors.textMuted} />
                      </Pressable>
                    </View>
                    {renderLobbyMiniXpBar()}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                  <Pressable onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')} style={{ width: 42, height: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(255,255,255,0.05)' }}>
                    <Ionicons name={theme === 'dark' ? 'sunny' : 'moon'} size={20} color={theme === 'dark' ? '#ffd700' : '#888'} />
                  </Pressable>
                  <LanguageFlagPicker value={language as LanguageCode} currentLang={language as LanguageCode} onSelect={(lang) => { setLanguage(lang); AsyncStorage.setItem('@padel_language', lang); }} compact style={{ borderColor: colors.border, borderWidth: 1, height: 42, justifyContent: 'center', margin: 0, padding: 0 }} />
                  <Pressable style={{ width: 42, height: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: theme === 'dark' ? 'rgba(0,212,255,0.3)' : 'rgba(0,136,170,0.4)', backgroundColor: theme === 'dark' ? 'rgba(0,212,255,0.1)' : 'rgba(0,136,170,0.1)' }} onPress={() => setSocialModalVisible(true)}>
                    <Ionicons name="people-outline" size={20} color={theme === 'dark' ? '#00d4ff' : '#0088aa'} />
                    {pendingRequests.length > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{pendingRequests.length}</Text></View>}
                  </Pressable>
                </View>
              </View>
              <View style={[styles.logoutFabOuter, { bottom: 24 + DASHBOARD_TAB_BAR_HEIGHT }]}>
                <Pressable onPress={handleLogout} style={styles.logoutFabInner}>
                  <Ionicons name="log-out-outline" size={24} color="#ffffff" style={{ marginLeft: 4 }} />
                </Pressable>
              </View>
            </>
          )}
          {activeTab !== 'lobby' && (
            <View style={[styles.logoutFabOuter, { bottom: 24 + DASHBOARD_TAB_BAR_HEIGHT }]}>
              <Pressable onPress={handleLogout} style={styles.logoutFabInner}>
                <Ionicons name="log-out-outline" size={24} color="#ffffff" style={{ marginLeft: 4 }} />
              </Pressable>
            </View>
          )}
        </>
      ) : (
        <>
          {activeTab === 'lobby' && (
            <>
              <Pressable style={styles.topLeftAvatarContainer} onPress={openSelfProfileDetail}>
                <View style={{ width: '100%', height: '100%', position: 'relative' }}>
                  <View style={{ width: '100%', height: '100%', borderRadius: 59, overflow: 'hidden', borderWidth: 2, borderColor: '#00d4ff', backgroundColor: 'rgba(255,255,255,0.1)' }}>
                    <Animated.Image source={{ uri: avatarUrl || 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png' }} style={[styles.topLeftAvatar, { opacity: realPhotoOpacity }] as any} />
                    {aiAvatarUrl && <Animated.Image source={{ uri: aiAvatarUrl }} style={[styles.topLeftAvatar, { position: 'absolute', top: 0, left: 0, opacity: fadeAnim }] as any} />}
                  </View>
                  {lobbyProfileBadgeTheme && (
                    <View
                      style={{
                        position: 'absolute',
                        bottom: -4,
                        right: -8,
                        backgroundColor: '#111',
                        borderRadius: 12,
                        borderWidth: 2,
                        borderColor: lobbyProfileBadgeTheme.color,
                        paddingHorizontal: 7,
                        paddingVertical: 3,
                        shadowColor: lobbyProfileBadgeTheme.color,
                        shadowOffset: { width: 0, height: 0 },
                        shadowOpacity: 1,
                        shadowRadius: 6,
                        elevation: 5,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ color: lobbyProfileBadgeTheme.color, fontWeight: '900', fontSize: 12 }}>
                        {parseFloat(myPadelLevel as string).toFixed(1)}
                      </Text>
                    </View>
                  )}
                </View>
              </Pressable>
              <View style={styles.welcomeBottomLeftAbsolute}>
                <View style={styles.welcomeRotated}>
                  <Pressable onPress={openSelfProfileDetail}>
                    <Text style={[styles.welcomeText, { color: colors.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>
                      {t.welcome}
                    </Text>
                  </Pressable>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Pressable onPress={openSelfProfileDetail} style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.username, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
                        {lobbyDisplayName}
                      </Text>
                    </Pressable>
                    <Pressable onPress={openProfileEditModal} hitSlop={10} accessibilityLabel="Edit profile">
                      <Ionicons name="pencil" size={14} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  {renderLobbyMiniXpBar()}
                </View>
              </View>
            </>
          )}
          {activeTab !== 'lobby' && (
            <View style={[styles.logoutFabOuter, { bottom: 24 + DASHBOARD_TAB_BAR_HEIGHT }]}>
              <Pressable onPress={handleLogout} style={styles.logoutFabInner}>
                <Ionicons name="log-out-outline" size={26} color="#ffffff" style={{ marginLeft: 4 }} />
              </Pressable>
            </View>
          )}
        </>
      )}

      <View style={{ flex: 1, minHeight: 0 }}>
        {activeTab === 'lobby' && (
          isPortrait ? (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 + DASHBOARD_TAB_BAR_HEIGHT, gap: 16 }}>
              {auth.currentUser && levelAssessmentCompleted === false && (
                <Pressable
                  onPress={() => setLevelAssessmentModalVisible(true)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    borderRadius: 16,
                    borderWidth: 2,
                    borderColor: theme === 'dark' ? 'rgba(204, 255, 0, 0.45)' : 'rgba(136, 170, 0, 0.5)',
                    backgroundColor: theme === 'dark' ? 'rgba(204, 255, 0, 0.08)' : 'rgba(136, 170, 0, 0.12)',
                  }}
                >
                  <Ionicons name="ribbon-outline" size={28} color={theme === 'dark' ? '#ccff00' : '#668800'} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>{assessmentT.assessmentTitle}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4, lineHeight: 16 }} numberOfLines={2}>
                      {assessmentT.assessmentDesc}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
                </Pressable>
              )}
              {renderCreateCard()}
              {renderJoinCard()}
              {renderOfflineButton()}
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>
              <View style={styles.topRow}>
                <View style={styles.headerLeftSpacer} />
                {renderCreateCard()}

                <View style={[styles.headerButtons, { flexDirection: 'row', width: 'auto', gap: 12, alignItems: 'center', marginLeft: 16 }]}>
                  {auth.currentUser && levelAssessmentCompleted === false && (
                    <Pressable
                      onPress={() => setLevelAssessmentModalVisible(true)}
                      style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 2, borderColor: theme === 'dark' ? 'rgba(204,255,0,0.5)' : 'rgba(136,170,0,0.6)', backgroundColor: theme === 'dark' ? 'rgba(204,255,0,0.12)' : 'rgba(136,170,0,0.15)' }}
                    >
                      <Ionicons name="ribbon-outline" size={22} color={theme === 'dark' ? '#ccff00' : '#668800'} />
                    </Pressable>
                  )}
                  <Pressable onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')} style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(255,255,255,0.05)' }}>
                    <Ionicons name={theme === 'dark' ? 'sunny' : 'moon'} size={22} color={theme === 'dark' ? '#ffd700' : '#888'} />
                  </Pressable>
                  <LanguageFlagPicker value={language as LanguageCode} currentLang={language as LanguageCode} onSelect={(lang) => { setLanguage(lang); AsyncStorage.setItem('@padel_language', lang); }} compact={true} style={{ borderColor: colors.border, borderWidth: 1, height: 44 }} />
                  <Pressable style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: theme === 'dark' ? 'rgba(0,212,255,0.3)' : 'rgba(0,136,170,0.4)', backgroundColor: theme === 'dark' ? 'rgba(0,212,255,0.1)' : 'rgba(0,136,170,0.1)' }} onPress={() => setSocialModalVisible(true)}>
                    <Ionicons name="people-outline" size={22} color={theme === 'dark' ? '#00d4ff' : '#0088aa'} />
                    {pendingRequests.length > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{pendingRequests.length}</Text></View>}
                  </Pressable>
                </View>
              </View>

              <View style={[styles.logoutFabOuter, { bottom: 24 + DASHBOARD_TAB_BAR_HEIGHT }]}>
                <Pressable onPress={handleLogout} style={styles.logoutFabInner}>
                  <Ionicons name="log-out-outline" size={26} color="#ffffff" style={{ marginLeft: 4 }} />
                </Pressable>
              </View>

              <View style={styles.contentRow}>
                <View style={styles.contentSpacer} />
                <View style={styles.contentCenter}>
                  {renderJoinCard()}
                  <View style={{ height: 16 }} />
                  {renderOfflineButton()}
                </View>
                <View style={styles.contentSpacerRight} />
              </View>
            </View>
          )
        )}

        {activeTab === 'leaderboard' && (
          <View style={{ flex: 1, minHeight: 0, paddingTop: 8, paddingBottom: DASHBOARD_TAB_BAR_HEIGHT }}>
            {!auth.currentUser ? (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 }}>
                <Ionicons name="trophy-outline" size={48} color={theme === 'dark' ? '#00d4ff' : colors.primary} style={{ marginBottom: 12 }} />
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' }}>{t.leaderboardSignIn}</Text>
              </View>
            ) : (
              <>
                <View
                  style={{
                    flexDirection: 'row',
                    marginHorizontal: 16,
                    marginBottom: 12,
                    padding: 4,
                    borderRadius: 14,
                    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                    borderWidth: 1,
                    borderColor: colors.border,
                    gap: 4,
                  }}
                >
                  {[
                    { id: 'global', label: t.filterGlobal },
                    { id: 'country', label: t.filterCountry },
                    { id: 'city', label: t.filterCity },
                  ].map((f) => {
                    const active = leaderboardFilter === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => setLeaderboardFilter(f.id)}
                        style={({ pressed }) => [
                          {
                            flex: 1,
                            paddingVertical: 10,
                            borderRadius: 10,
                            alignItems: 'center',
                            justifyContent: 'center',
                          },
                          active && {
                            backgroundColor: theme === 'dark' ? 'rgba(0,212,255,0.22)' : 'rgba(0,136,170,0.2)',
                            borderWidth: 1,
                            borderColor: theme === 'dark' ? '#00d4ff' : colors.primary,
                            shadowColor: theme === 'dark' ? '#00d4ff' : colors.primary,
                            shadowOffset: { width: 0, height: 0 },
                            shadowOpacity: active ? 0.45 : 0,
                            shadowRadius: 8,
                            elevation: active ? 4 : 0,
                          },
                          pressed && !active && { opacity: 0.85 },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: active ? '800' : '600',
                            color: active ? (theme === 'dark' ? '#00ffff' : colors.primary) : colors.textMuted,
                          }}
                          numberOfLines={1}
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {(() => {
                  const localFilterBlocked =
                    (leaderboardFilter === 'country' && !profileCountry) || (leaderboardFilter === 'city' && !profileCity);
                  return (
                    <>
                      {localFilterBlocked ? (
                        <View style={{ paddingHorizontal: 20, paddingVertical: 12, marginHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inputBg }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Ionicons name="location-outline" size={22} color={colors.primary} />
                            <Text style={{ flex: 1, color: colors.textMuted, fontSize: 14, lineHeight: 20 }}>{t.locationPermission}</Text>
                          </View>
                        </View>
                      ) : null}

                      {!localFilterBlocked && leaderboardError ? (
                        <View style={{ paddingHorizontal: 20, paddingVertical: 16 }}>
                          <Text style={{ color: colors.danger, fontSize: 13 }}>{leaderboardError}</Text>
                        </View>
                      ) : null}

                      {!localFilterBlocked && leaderboardLoading ? (
                        <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                          <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                      ) : null}

                      {!localFilterBlocked && !leaderboardLoading ? (
                        <FlatList
                          style={{ flex: 1 }}
                          data={leaderboardData}
                          keyExtractor={(item) => item.id}
                          contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
                          ListEmptyComponent={
                            <View style={{ alignItems: 'center', marginTop: 50, paddingHorizontal: 24 }}>
                              <Text style={{ color: colors.textMuted, fontSize: 16, textAlign: 'center' }}>{t.leaderboardEmptyArea}</Text>
                              <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 10, textAlign: 'center', opacity: 0.85 }}>
                                {t.leaderboardEmptyCta}
                              </Text>
                            </View>
                          }
                          renderItem={renderLeaderboardItem}
                        />
                      ) : null}
                    </>
                  );
                })()}
              </>
            )}
          </View>
        )}

        {activeTab === 'history' && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 + DASHBOARD_TAB_BAR_HEIGHT }}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 12 }}>{t.recentMatchesTitle}</Text>
            {pastMatches.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 24, fontSize: 15 }}>{t.noRecentMatches}</Text>
            ) : (
              pastMatches.map((m, idx) => {
                const isIncomplete = !m.matchWinner;
                return (
                  <View
                    key={m.startTime != null ? String(m.startTime) : idx}
                    style={[
                      styles.historyCard,
                      theme === 'light'
                        ? { backgroundColor: colors.historyCardBg || '#f8f4ed', borderColor: colors.historyCardBorder || 'rgba(0,0,0,0.08)', borderWidth: 1 }
                        : { backgroundColor: colors.inputBg, borderColor: colors.border, borderWidth: 1 },
                    ]}
                  >
                    <Pressable onPress={() => navigation.navigate('MatchScreen', { mode: 'offline', matchData: m })} style={{ flex: 1 }}>
                      <View style={{ flexDirection: isPortrait ? 'column' : 'row', alignItems: isPortrait ? 'stretch' : 'center', justifyContent: 'space-between', gap: isPortrait ? 12 : 0 }}>
                        <View style={[{ flex: isPortrait ? 0 : 1, alignItems: 'flex-start' }, isPortrait && { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 8 }]}>
                          <View>
                            {isIncomplete && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                                <Ionicons name="time-outline" size={14} color="#ffa500" />
                                <Text style={{ color: '#ffa500', fontSize: 11, marginLeft: 4, fontWeight: '600' }}>{t.incompleteMatch}</Text>
                              </View>
                            )}
                            <Text style={{ color: colors.textMuted, fontSize: 11, marginBottom: 2 }}>{formatHistoryDate(m.startTime)}</Text>
                            {!isPortrait && <Text style={{ color: colors.textMuted, fontSize: 11 }}>{formatHistoryTime(m.startTime)}</Text>}
                          </View>

                          {isPortrait && (
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 2 }}>{formatHistoryDuration(getHistorySafeDuration(m))}</Text>
                              {isIncomplete ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <Text style={{ color: colors.primary, fontSize: 16, fontWeight: 'bold' }}>{m.leftGames}</Text>
                                  <Text style={{ color: colors.text, fontSize: 16, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                  <Text style={{ color: colors.danger, fontSize: 16, fontWeight: 'bold' }}>{m.rightGames}</Text>
                                </View>
                              ) : (
                                <Text style={[styles.historyCardResult, { color: m.matchWinner === 'blue' ? colors.primary : colors.danger, fontSize: 12 }]}>
                                  {getHistoryDisplayTeamName(m, m.matchWinner).toUpperCase()} {t.wins}
                                </Text>
                              )}
                            </View>
                          )}
                        </View>

                        <View style={{ flex: 2, alignItems: 'center', paddingVertical: isPortrait ? 8 : 0 }}>
                          {renderHistorySetScores(m)}
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
                            <View style={{ flex: 1, alignItems: isPortrait ? 'center' : 'flex-end', paddingRight: isPortrait ? 0 : 10 }}>
                              <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 12 }} numberOfLines={1}>{m.players?.blue1}</Text>
                              <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 12 }} numberOfLines={1}>{m.players?.blue2}</Text>
                            </View>
                            <Text style={[styles.historyScoreText, { color: colors.text }, isPortrait && { marginHorizontal: 15 }]}>{m.leftSets} - {m.rightSets}</Text>
                            <View style={{ flex: 1, alignItems: isPortrait ? 'center' : 'flex-start', paddingLeft: isPortrait ? 0 : 10 }}>
                              <Text style={{ color: colors.danger, fontWeight: 'bold', fontSize: 12 }} numberOfLines={1}>{m.players?.red1}</Text>
                              <Text style={{ color: colors.danger, fontWeight: 'bold', fontSize: 12 }} numberOfLines={1}>{m.players?.red2}</Text>
                            </View>
                          </View>
                        </View>

                        {!isPortrait && (
                          <View style={{ flex: 1, alignItems: 'flex-end', justifyContent: 'center' }}>
                            <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 4 }}>{formatHistoryDuration(getHistorySafeDuration(m))}</Text>
                            {isIncomplete ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Text style={{ color: colors.primary, fontSize: 18, fontWeight: 'bold' }}>{m.leftGames}</Text>
                                <Text style={{ color: colors.text, fontSize: 18, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                <Text style={{ color: colors.danger, fontSize: 18, fontWeight: 'bold' }}>{m.rightGames}</Text>
                              </View>
                            ) : (
                              <Text style={[styles.historyCardResult, { color: m.matchWinner === 'blue' ? colors.primary : colors.danger, fontSize: 13 }]}>
                                {getHistoryDisplayTeamName(m, m.matchWinner).toUpperCase()} {t.wins}
                              </Text>
                            )}
                          </View>
                        )}
                      </View>
                    </Pressable>
                    {isIncomplete && (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
                        <Pressable
                          style={[styles.historyActionBtn, { flex: 1, borderColor: colors.primary, backgroundColor: `${colors.primary}26` }]}
                          onPress={() => navigation.navigate('MatchScreen', { mode: 'offline', matchData: m })}
                        >
                          <Text style={[styles.historyActionBtnText, { color: colors.primary, fontSize: 13 }]}>{t.continueMatch}</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.historyActionBtn, { flex: 1, borderColor: colors.danger, backgroundColor: `${colors.danger}26` }]}
                          onPress={() => {
                            Alert.alert(t.deleteMatch, '', [
                              { text: t.cancel, style: 'cancel' },
                              { text: t.delete, style: 'destructive', onPress: () => removeMatchFromHistory(m) },
                            ]);
                          }}
                        >
                          <Text style={[styles.historyActionBtnText, { color: colors.danger, fontSize: 13 }]}>{t.deleteMatch}</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        )}

        {activeTab === 'settings' && (
          <View style={{ flex: 1, padding: 20, paddingBottom: 24 + DASHBOARD_TAB_BAR_HEIGHT, justifyContent: 'center', gap: 20 }}>
            <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800', marginBottom: -8 }}>{t.settingsTitle}</Text>
            {!auth.currentUser && (
              <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: -8 }}>{t.settingsSignInToSync}</Text>
            )}
            <Pressable
              style={{ backgroundColor: '#1a1a1a', padding: 20, borderRadius: 15, borderWidth: 1, borderColor: '#00ffff', alignItems: 'center' }}
              onPress={() => setPersonalizationModalVisible(true)}
            >
              <Text style={{ color: '#00ffff', fontSize: 18, fontWeight: 'bold' }}>{t.personalizationDefaults}</Text>
            </Pressable>
            <Pressable
              style={{ backgroundColor: '#1a1a1a', padding: 20, borderRadius: 15, borderWidth: 1, borderColor: '#ff0055', alignItems: 'center' }}
              onPress={() => setRemoteModalVisible(true)}
            >
              <Text style={{ color: '#ff0055', fontSize: 18, fontWeight: 'bold' }}>{t.remoteDefaults}</Text>
            </Pressable>
          </View>
        )}

        <View
          style={[
            styles.dashboardTabBar,
            {
              borderTopColor: colors.border,
              backgroundColor: theme === 'dark' ? 'rgba(12, 12, 18, 0.98)' : colors.card,
            },
          ]}
        >
          {[
            { id: 'lobby', label: t.tabLobby, icon: 'home-outline' },
            { id: 'leaderboard', label: t.tabLeaderboard, icon: 'trophy-outline' },
            { id: 'history', label: t.tabHistory, icon: 'time-outline' },
            { id: 'settings', label: t.tabSettings, icon: 'settings-outline' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            const tint = active ? (theme === 'dark' ? '#00d4ff' : colors.primary) : colors.textMuted;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={({ pressed }) => [
                  styles.dashboardTabItem,
                  pressed && { opacity: 0.85 },
                  active && theme === 'dark' && styles.dashboardTabItemActiveDark,
                  active && theme !== 'dark' && styles.dashboardTabItemActiveLight,
                ]}
              >
                <Ionicons name={tab.icon as any} size={22} color={tint} />
                <Text style={{ fontSize: 10, fontWeight: active ? '800' : '600', color: tint, marginTop: 4 }} numberOfLines={1}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <LobbyPersonalizationDefaultsModal
        visible={personalizationModalVisible}
        onClose={() => setPersonalizationModalVisible(false)}
        language={language}
        themeKey={theme}
        colors={colors}
        initialPersonalization={lobbyMatchDefaults.personalization}
        onSave={savePersonalizationDefaults}
        saving={savingPersonalizationDefaults}
      />
      <LobbyRemoteDefaultsModal
        visible={remoteModalVisible}
        onClose={() => setRemoteModalVisible(false)}
        language={language}
        themeKey={theme}
        colors={colors}
        initialRemote={lobbyMatchDefaults.remote}
        onSave={saveRemoteDefaults}
        saving={savingRemoteDefaults}
      />

      {/* PROFİL DÜZENLEME MODALI */}
      <Modal visible={profileModalVisible} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setProfileModalVisible(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay || (theme === 'dark' ? 'rgba(0,0,0,0.94)' : 'rgba(0,0,0,0.5)') }]}>
          <View style={[styles.modalContent, isPortrait && { maxWidth: '100%', maxHeight: '95%' }, { height: 'auto', maxHeight: '85%', padding: 0, backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.modalHeader, { padding: 20, paddingBottom: 10 }]}>
          <Text style={[styles.modalTitle, { color: colors.text }]}>{t.updateProfileTitle}</Text>
          <Pressable onPress={() => setProfileModalVisible(false)} hitSlop={15}>
            <Ionicons name="close" size={28} color={colors.text} />
          </Pressable>
        </View>
        
        {pickingCountry ? (
                <View style={{ paddingHorizontal: 20, paddingBottom: 20, minHeight: 280, justifyContent: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                    <Pressable style={{ padding: 8, backgroundColor: colors.inputBg, borderRadius: 8, marginRight: 10 }} onPress={() => setPickingCountry(false)}>
                      <Ionicons name="arrow-back" size={24} color={colors.text} />
                    </Pressable>
                    <Text style={{ color: colors.text, fontSize: 16, fontWeight: 'bold' }}>
                      {language === 'tr' ? 'Ülke Seçin' : language === 'es' ? 'Seleccionar país' : 'Select Country'}
                    </Text>
                  </View>
                  <CountryWheelPicker data={sortedCountries} language={language} onSelect={(code) => { setEditCountry(code); setPickingCountry(false); }} />
                </View>
              ) : (
<ScrollView style={{ paddingHorizontal: 20 }} contentContainerStyle={{ paddingBottom: 40 }} bounces={false}>
                  
<View style={{ alignItems: 'center', marginBottom: 20, marginTop: 10 }}>
                    <Text style={{ color: '#aaa', fontSize: 12, fontWeight: 'bold', marginBottom: 8 }}>{language === 'tr' ? 'Gerçek Fotoğrafınız' : 'Your Real Photo'}</Text>
                    <Pressable onPress={() => handlePickImage()} style={{ position: 'relative', width: 90, height: 90 }}>
                      <Image 
                        source={{ uri: avatarUrl || "https://cdn-icons-png.flaticon.com/512/4128/4128176.png" }} 
                        style={[{ width: 90, height: 90, borderRadius: 45, borderWidth: 2, borderColor: '#00d4ff', backgroundColor: 'rgba(255,255,255,0.1)' }] as any} 
                      />
                      <View style={{ position: 'absolute', bottom: 0, right: 0, backgroundColor: '#ff3366', width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#111' }}>
                        {uploadingAvatar ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="camera" size={14} color="#fff" />}
                      </View>
                    </Pressable>

                    <Text style={{ color: '#aaa', fontSize: 12, fontWeight: 'bold', marginTop: 25, marginBottom: 10 }}>{language === 'tr' ? 'Oyun Avatarlarınız (Max 3)' : 'Game Avatars (Max 3)'}</Text>
<View style={{ flexDirection: 'row', gap: 15, justifyContent: 'center', alignItems: 'flex-start' }}>
                        {[0, 1, 2].map((index) => {
                            const avatar = aiAvatarsList[index];
                            const isSelected = selectedAiAvatar === avatar;

                            return (
                                <View key={index} style={{ alignItems: 'center', gap: 8 }}>
                                    {avatar ? (
                                        <Pressable onPress={() => setFullScreenImage(avatar)}>
                                            <Image 
                                                source={{ uri: avatar }} 
                                                style={[{ width: 75, height: 75, borderRadius: 37.5, borderWidth: 3, borderColor: isSelected ? (theme === 'dark' ? '#ccff00' : '#88aa00') : colors.border }] as any} 
                                            />
                                        </Pressable>
                                    ) : (
                                        <Pressable 
                                            onPress={handleGenerateAvatar}
                                            disabled={generatingAvatar}
                                            style={{ width: 75, height: 75, borderRadius: 37.5, borderWidth: 2, borderColor: theme === 'dark' ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)', borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', backgroundColor: colors.inputBg }}
                                        >
                                            {generatingAvatar && index === aiAvatarsList.length ? (
                                                <ActivityIndicator size="small" color={colors.primary} />
                                            ) : (
                                                <Ionicons name="add" size={28} color={theme === 'dark' ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.3)'} />
                                            )}
                                        </Pressable>
                                    )}
                                    
                                    {avatar ? (
                                        <Pressable 
                                            onPress={() => setSelectedAiAvatar(avatar)}
                                            style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: isSelected ? (theme === 'dark' ? '#ccff00' : '#88aa00') : (theme === 'dark' ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.3)'), justifyContent: 'center', alignItems: 'center', backgroundColor: isSelected ? (theme === 'dark' ? 'rgba(204,255,0,0.2)' : 'rgba(136,170,0,0.15)') : 'transparent' }}
                                        >
                                            {isSelected && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: theme === 'dark' ? '#ccff00' : '#88aa00' }} />}
                                        </Pressable>
                                    ) : (
                                        <View style={{ width: 24, height: 24 }} /> 
                                    )}
                                </View>
                            );
                        })}
                    </View>
                    <Text style={{ color: '#888', fontSize: 11, marginTop: 12, textAlign: 'center', paddingHorizontal: 10 }}>
                      {language === 'tr' ? 'Büyütmek için avatara tıklayın. Oyunda kullanmak istediğiniz avatarı alttaki kutucuktan seçip KAYDET butonuna basın.' : 'Tap an avatar to view full screen. Select your default avatar using the box below and press SAVE.'}
                    </Text>

                    <View style={{ alignItems: 'center', marginTop: 16, marginBottom: 4 }}>
                      <Text style={[styles.inputLabel, { color: colors.textMuted, marginTop: 0, marginBottom: 6 }]}>
                        {language === 'tr' ? 'Padel seviyesi' : language === 'es' ? 'Nivel de pádel' : 'Padel level'}
                      </Text>
                      {lobbyProfileBadgeTheme && myPadelLevel !== undefined && myPadelLevel !== null ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                          <View
                            style={{
                              backgroundColor: theme === 'dark' ? '#111' : '#eee',
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: lobbyProfileBadgeTheme.color,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                            }}
                          >
                            <Text style={{ color: lobbyProfileBadgeTheme.color, fontWeight: '900', fontSize: 16 }}>
                              {parseFloat(myPadelLevel as string).toFixed(1)}
                            </Text>
                          </View>
                          <Text
                            style={{
                              color: lobbyProfileBadgeTheme.color,
                              fontSize: 14,
                              fontWeight: '700',
                              textTransform: 'uppercase',
                              letterSpacing: 1,
                            }}
                          >
                            {lobbyProfileBadgeTheme.title}
                          </Text>
                        </View>
                      ) : (
                        <Text style={{ color: colors.textMuted, fontSize: 14 }}>—</Text>
                      )}
                    </View>
                  </View>
                  
                  <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{t.username}</Text>
                <TextInput style={[styles.profileInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]} value={editUsername} onChangeText={setEditUsername} autoCapitalize="none" maxLength={15} placeholderTextColor={colors.textMuted} />

                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{t.fullName}</Text>
                <TextInput style={[styles.profileInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]} value={editFullName} onChangeText={setEditFullName} placeholder="John Doe" placeholderTextColor={colors.textMuted} maxLength={30} />

                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{t.age}</Text>
                <TextInput style={[styles.profileInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]} value={editAge} onChangeText={setEditAge} keyboardType="number-pad" placeholder="25" placeholderTextColor={colors.textMuted} maxLength={2} />

                <View style={{ flexDirection: 'row', gap: 15 }}>
                <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{t.country}</Text>
                    <Pressable onPress={() => setPickingCountry(true)} style={[styles.profileInput, { justifyContent: 'center', minHeight: 48, marginBottom: 0, backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <Text style={{ color: colors.text, fontSize: 15, textAlign: 'center', fontWeight: 'bold' }}>
                        {COUNTRIES.find(c => c.code === editCountry)?.flag} {(COUNTRIES.find(c => c.code === editCountry)?.name as any)[language] || editCountry}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{t.gender}</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
                  <Pressable onPress={() => setEditGender('M')} style={[styles.choiceBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.inputBg }, editGender === 'M' && { borderColor: colors.primary, backgroundColor: theme === 'dark' ? 'rgba(0,212,255,0.15)' : 'rgba(0,136,187,0.15)' }]}>
                     <Text style={[styles.choiceBtnText, { color: colors.textMuted }, editGender === 'M' && { color: colors.primary }]}>{t.male}</Text>
                  </Pressable>
                  <Pressable onPress={() => setEditGender('F')} style={[styles.choiceBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.inputBg }, editGender === 'F' && { borderColor: colors.primary, backgroundColor: theme === 'dark' ? 'rgba(0,212,255,0.15)' : 'rgba(0,136,187,0.15)' }]}>
                     <Text style={[styles.choiceBtnText, { color: colors.textMuted }, editGender === 'F' && { color: colors.primary }]}>{t.female}</Text>
                  </Pressable>
                </View>

                {auth.currentUser && levelAssessmentCompleted === false && (
                  <Pressable
                    onPress={() => { setProfileModalVisible(false); setLevelAssessmentModalVisible(true); }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 10,
                      paddingVertical: 12,
                      marginBottom: 16,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: theme === 'dark' ? 'rgba(204, 255, 0, 0.45)' : 'rgba(136, 170, 0, 0.5)',
                      backgroundColor: theme === 'dark' ? 'rgba(204, 255, 0, 0.08)' : 'rgba(136, 170, 0, 0.12)',
                    }}
                  >
                    <Ionicons name="ribbon-outline" size={22} color={theme === 'dark' ? '#ccff00' : '#668800'} />
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{assessmentT.assessmentTitle}</Text>
                  </Pressable>
                )}

                <Pressable style={[styles.primaryButton, { backgroundColor: colors.primary }]} onPress={handleUpdateProfile} disabled={updatingProfile}>
                    {updatingProfile ? <ActivityIndicator color={theme === 'dark' ? '#000' : '#fff'} /> : <Text style={styles.primaryButtonText}>{t.save}</Text>}
                  </Pressable>
                </ScrollView>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* SOSYAL AĞ MODALI */}
      <Modal visible={socialModalVisible} transparent animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setSocialModalVisible(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay || (theme === 'dark' ? 'rgba(0,0,0,0.94)' : 'rgba(0,0,0,0.5)') }]}>
            <View style={[styles.modalContent, isPortrait && { maxWidth: '100%', maxHeight: '95%', flex: 1 }, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{t.padelNetwork}</Text>
                <Pressable onPress={() => setSocialModalVisible(false)} hitSlop={15}>
                  <Ionicons name="close" size={28} color={colors.text} />
                </Pressable>
              </View>

              <View style={[styles.tabRow, { borderBottomColor: colors.border }]}>
                <Pressable style={[styles.tabButton, socialTab === 'friends' && { borderBottomColor: colors.primary }]} onPress={() => setSocialTab('friends')}>
                  <Text style={[styles.tabText, { color: colors.textMuted }, socialTab === 'friends' && { color: colors.primary, fontWeight: 'bold' }]}>{t.myFriends}</Text>
                </Pressable>
                <Pressable style={[styles.tabButton, socialTab === 'requests' && { borderBottomColor: colors.primary }]} onPress={() => setSocialTab('requests')}>
                  <Text style={[styles.tabText, { color: colors.textMuted }, socialTab === 'requests' && { color: colors.primary, fontWeight: 'bold' }]}>{t.requests} {pendingRequests.length > 0 && `(${pendingRequests.length})`}</Text>
                </Pressable>
                <Pressable style={[styles.tabButton, socialTab === 'add' && { borderBottomColor: colors.primary }]} onPress={() => setSocialTab('add')}>
                  <Text style={[styles.tabText, { color: colors.textMuted }, socialTab === 'add' && { color: colors.primary, fontWeight: 'bold' }]}>{t.searchPlayer}</Text>
                </Pressable>
              </View>

              <ScrollView style={{ flex: 1, width: '100%' }} contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
                
                {socialTab === 'friends' && (
                  <View style={{ marginTop: 10 }}>
                    {myFriends.length === 0 ? (
                      <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t.noFriends}</Text>
                    ) : (
                      myFriends.map((f, i) => (
                        <Pressable
                          key={f.uid ?? i}
                          onPress={() => setProfileDetailUser(f)}
                          style={[styles.userListItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Image
                              source={{ uri: f.aiAvatarUrl || f.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png' }}
                              style={[{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.primary }] as any}
                            />
                            <View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Text style={{ color: colors.text, fontSize: 16, fontWeight: 'bold' }}>{f.username}</Text>
                                <Text style={{ fontSize: 14 }}>{getFlag(f.country)}</Text>
                              </View>
                              {f.fullName ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{f.fullName}</Text> : null}
                            </View>
                          </View>
                        </Pressable>
                      ))
                    )}
                  </View>
                )}

                {socialTab === 'requests' && (
                  <View style={{ marginTop: 10 }}>
                    {pendingRequests.length === 0 ? (
                      <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t.noRequests}</Text>
                    ) : (
                      pendingRequests.map((req) => (
                        <View key={req.id} style={[styles.userListItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                            <Ionicons name={req.type === 'match_invite' ? "play-circle" : "person-add"} size={28} color={req.type === 'match_invite' ? colors.primary : colors.success} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: colors.text, fontSize: 15, fontWeight: 'bold' }}>{req.senderName}</Text>
                              {req.type === 'match_invite' && <Text style={{ color: colors.primary, fontSize: 11, marginTop: 2 }}>Maç Daveti: {req.roomId}</Text>}
                            </View>
                          </View>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable onPress={() => rejectRequest(req)} style={{ padding: 8, backgroundColor: theme === 'dark' ? 'rgba(255,51,102,0.2)' : 'rgba(204,34,85,0.15)', borderRadius: 8 }}>
                              <Ionicons name="close" size={20} color={colors.danger} />
                            </Pressable>
                            {req.type === 'match_invite' ? (
                              <Pressable onPress={async () => {
                                await deleteDoc(doc(db, 'friendRequests', req.id));
                                setSocialModalVisible(false);
                                navigation.navigate('MatchScreen', { mode: 'viewer', roomId: req.roomId });
                              }} style={{ padding: 8, paddingHorizontal: 12, backgroundColor: theme === 'dark' ? 'rgba(0,212,255,0.2)' : 'rgba(0,136,187,0.15)', borderRadius: 8 }}>
                                <Text style={{ color: colors.primary, fontWeight: 'bold' }}>Katıl</Text>
                              </Pressable>
                            ) : (
                              <Pressable onPress={() => acceptRequest(req)} style={{ padding: 8, backgroundColor: theme === 'dark' ? 'rgba(204,255,0,0.2)' : 'rgba(34,170,68,0.2)', borderRadius: 8 }}>
                                <Ionicons name="checkmark" size={20} color={colors.success} />
                              </Pressable>
                            )}
                          </View>
                        </View>
                      ))
                    )}

                    {incomingHistory.length > 0 && (
                      <View style={[styles.historySection, { borderTopColor: colors.border }]}>
                        <Text style={[styles.historyTitle, { color: colors.textMuted }]}>{t.requestHistory}</Text>
                        {incomingHistory.map(req => (
                          <View key={req.id} style={[styles.userListItem, { opacity: 0.4, paddingVertical: 10, backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                             <View>
                               <Text style={{ color: colors.text, fontSize: 15, fontWeight: 'bold' }}>{req.senderName} {req.type === 'match_invite' ? '(Maç)' : ''}</Text>
                               <Text style={{ color: colors.textMuted, fontSize: 11 }}>{new Date(req.timestamp).toLocaleDateString()}</Text>
                             </View>
                             <View>
                               {req.status === 'accepted' ? <Text style={{ color: colors.success, fontWeight: 'bold', fontSize: 12 }}>{t.accepted}</Text> :
                                <Text style={{ color: colors.danger, fontWeight: 'bold', fontSize: 12 }}>{t.rejected}</Text>}
                             </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                )}

                {socialTab === 'add' && (
                  <View style={{ marginTop: 10 }}>
                    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
                      <TextInput 
                        style={[styles.searchInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]} 
                        placeholder={t.searchPlaceholder} 
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="none"
                        value={searchText}
                        onChangeText={setSearchText}
                        onSubmitEditing={handleSearchUser}
                        onFocus={() => { setSearchText(''); setSearchResults([]); }} 
                      />
                      <Pressable style={[styles.searchButton, { backgroundColor: colors.primary }]} onPress={handleSearchUser} disabled={searching}>
                        {searching ? <ActivityIndicator color={theme === 'dark' ? '#000' : '#fff'} /> : <Ionicons name="search" size={20} color={theme === 'dark' ? '#000' : '#fff'} />}
                      </Pressable>
                    </View>

                    {searchResults.length === 0 && searchText !== '' && !searching ? (
                      <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t.noResults}</Text>
                    ) : (
                      searchResults.map((usr) => {
                        const isSent = sentRequestsInSession.includes(usr.uid);
                        return (
                          <View key={usr.uid} style={[styles.userListItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                            <Pressable
                              onPress={() => setProfileDetailUser(usr)}
                              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 8, minWidth: 0 }}
                            >
                              <Image
                                source={{ uri: usr.aiAvatarUrl || usr.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png' }}
                                style={[{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.success }] as any}
                              />
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <Text style={{ color: colors.text, fontSize: 16, fontWeight: 'bold' }} numberOfLines={1}>
                                    {usr.username}
                                  </Text>
                                  <Text style={{ fontSize: 14 }}>{getFlag(usr.country)}</Text>
                                </View>
                                <Text style={{ color: colors.textMuted, fontSize: 11 }} numberOfLines={1}>
                                  {usr.email}
                                </Text>
                              </View>
                            </Pressable>
                            <Pressable 
                              style={[styles.addFriendButton, { backgroundColor: colors.success }, isSent && { backgroundColor: colors.inputBg }]} 
                              onPress={() => !isSent && sendFriendRequest(usr)}
                              disabled={isSent}
                            >
                              <Text style={{ color: isSent ? colors.textMuted : '#000', fontWeight: 'bold', fontSize: 13 }}>
                                {isSent ? 'Gönderildi' : t.sendRequest}
                              </Text>
                            </Pressable>
                          </View>
                        );
                      })
                    )}

                    {outgoingHistory.length > 0 && (
                      <View style={[styles.historySection, { borderTopColor: colors.border }]}>
                        <Text style={[styles.historyTitle, { color: colors.textMuted }]}>{t.sentRequests}</Text>
                        {outgoingHistory.map(req => (
                          <View key={req.id} style={[styles.userListItem, { opacity: 0.4, paddingVertical: 10, backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                             <View>
                               <Text style={{ color: colors.text, fontSize: 15, fontWeight: 'bold' }}>{req.receiverName} {req.type === 'match_invite' ? '(Maç)' : ''}</Text>
                               <Text style={{ color: colors.textMuted, fontSize: 11 }}>{new Date(req.timestamp).toLocaleDateString()}</Text>
                             </View>
                             <View>
                               {req.status === 'accepted' ? <Ionicons name="checkmark-circle" size={24} color={colors.success} /> :
                                req.status === 'rejected' ? <Ionicons name="close-circle" size={24} color={colors.danger} /> :
                                <Ionicons name="time" size={24} color={colors.primary} />}
                             </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </ScrollView>
            </View>
            </View>
        </KeyboardAvoidingView>
      </Modal>

      <UserDetailModal visible={!!profileDetailUser} onClose={() => setProfileDetailUser(null)} user={profileDetailUser} language={language} getFlag={getFlag} />

      {/* YENİ: AKTİF CANLI MAÇLAR MODALI */}
      <Modal visible={liveGamesModalVisible} transparent animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setLiveGamesModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay || (theme === 'dark' ? 'rgba(0,0,0,0.94)' : 'rgba(0,0,0,0.5)') }]}>
          <View style={[styles.modalContent, isPortrait && { maxWidth: '100%', maxHeight: '85%' }, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t.activeMatches || 'Aktif Maçlarım'}</Text>
              <Pressable onPress={() => setLiveGamesModalVisible(false)} hitSlop={15}>
                <Ionicons name="close" size={28} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView style={{ flex: 1, width: '100%' }} contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
              {activeMatchesList.map(m => (
                <View key={m.id} style={{ backgroundColor: colors.inputBg, padding: 16, borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.border }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: 'bold' }}>ID: {m.id}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>{new Date(m.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                  </View>
                  
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 15 }} numberOfLines={1}>{m.players?.blue1} & {m.players?.blue2}</Text>
                      <Text style={{ color: colors.text, marginVertical: 4, fontSize: 12, fontStyle: 'italic' }}>VS</Text>
                      <Text style={{ color: colors.danger, fontWeight: 'bold', fontSize: 15 }} numberOfLines={1}>{m.players?.red1} & {m.players?.red2}</Text>
                    </View>
                    <Pressable 
                      style={{ backgroundColor: colors.success, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }} 
                      onPress={() => { 
                        setLiveGamesModalVisible(false); 
                        navigation.navigate('MatchScreen', { mode: 'viewer', roomId: m.id }); 
                      }}
                    >
                      <Text style={{ color: '#000', fontWeight: '800', fontSize: 14 }}>{t.watch || 'İzle'}</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* FULL SCREEN IMAGE MODAL */}
      <Modal visible={!!fullScreenImage} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setFullScreenImage(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' }}>
          <Pressable style={{ position: 'absolute', top: 50, right: 30, zIndex: 10, padding: 10, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 25 }} onPress={() => setFullScreenImage(null)}>
             <Ionicons name="close" size={32} color="#fff" />
          </Pressable>
          <Image source={{ uri: fullScreenImage as string }} style={[{ width: '90%', height: '80%', resizeMode: 'contain' }] as any} />
        </View>
      </Modal>

      <LevelAssessmentModal
        visible={!!auth.currentUser && levelAssessmentModalVisible}
        onClose={() => setLevelAssessmentModalVisible(false)}
        onComplete={handleLevelAssessmentComplete}
        language={language}
        themeColors={colors}
        isDark={theme === 'dark'}
      />

      <Modal
        visible={!!achievementCelebrationUserData?.unseenAchievements?.length}
        transparent
        animationType="slide"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => {}}
      >
        <View style={styles.achievementCelebrationOverlay}>
          {achievementCelebrationUi ? (
            <View style={styles.achievementCelebrationContent}>
              <View
                style={[
                  styles.achievementCelebrationIconGlow,
                  {
                    shadowColor: achievementCelebrationUi.activeColor,
                  },
                ]}
              >
                <Ionicons name={achievementCelebrationUi.iconName} size={120} color={achievementCelebrationUi.activeColor} />
              </View>
              <Text style={styles.achievementCelebrationHeadline}>
                {language === 'tr'
                  ? 'YENİ BAŞARIM KİLİDİ AÇILDI!'
                  : language === 'es'
                    ? '¡NUEVO LOGRO DESBLOQUEADO!'
                    : 'NEW ACHIEVEMENT UNLOCKED!'}
              </Text>
              <Text style={[styles.achievementCelebrationTitle, { color: achievementCelebrationUi.activeColor }]} numberOfLines={3}>
                {achievementCelebrationUi.titleText}
              </Text>
              <Pressable
                disabled={celebrationDismissBusy || !auth.currentUser}
                onPress={async () => {
                  if (!auth.currentUser || celebrationDismissBusy) return;
                  const list = lobbyGamification.unseenAchievements;
                  if (!Array.isArray(list) || list.length === 0) return;
                  const first = list[0];
                  setCelebrationDismissBusy(true);
                  try {
                    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
                      unseenAchievements: arrayRemove(first),
                    });
                  } catch (e) {
                    console.error('achievement celebration dismiss', e);
                    Alert.alert(t.error, language === 'tr' ? 'Başarım güncellenemedi.' : 'Could not update achievement.');
                  } finally {
                    setCelebrationDismissBusy(false);
                  }
                }}
                style={({ pressed }) => [
                  styles.achievementCelebrationButton,
                  pressed && { opacity: 0.88 },
                  (celebrationDismissBusy || !auth.currentUser) && { opacity: 0.5 },
                ]}
              >
                <Text style={styles.achievementCelebrationButtonText}>
                  {language === 'tr' ? 'HARİKA!' : language === 'es' ? '¡GENIAL!' : 'AWESOME!'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, gap: 10 },
  
  topLeftAvatarContainer: { position: 'absolute', left: 32, top: 20, width: 118, height: 118, borderRadius: 59, zIndex: 10, overflow: 'visible', backgroundColor: 'transparent' },
  topLeftAvatar: { width: '100%', height: '100%', borderRadius: 59 },
  welcomeBottomLeftAbsolute: { position: 'absolute', left: 16, top: 145, bottom: 0, width: 153, justifyContent: 'center', alignItems: 'center', zIndex: 1 },
  welcomeRotated: { transform: [{ rotate: '-90deg' }], flexDirection: 'column', alignItems: 'center', width: 350 },
  welcomeText: { color: '#888', fontSize: 18, lineHeight: 24 }, 
  username: { color: '#fff', fontSize: 26, fontWeight: 'bold', lineHeight: 32 }, 
  headerLeftSpacer: { width: 153 },

  headerCenterCard: { flex: 1, minWidth: 0, backgroundColor: 'rgba(255,255,255,0.05)', padding: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  createRow: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  createVerticalButton: { backgroundColor: '#00d4ff', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 16, borderRadius: 12, minWidth: 48 },
  contentRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, gap: 10 },
  contentSpacer: { width: 153 },
  contentSpacerRight: { width: 125 },
  contentCenter: { flex: 1, minWidth: 0, marginTop: 5, gap: 5, paddingBottom: 24 },
  
  headerButtons: { width: 125, flexDirection: 'column', gap: 10, alignItems: 'flex-end' },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 14, backgroundColor: 'rgba(255,51,102,0.1)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,51,102,0.3)', width: 125 },
  /** Dış kutu şeffaf: Android’de elevation dikdörtgen gölgeyi dışarı taşırmaz */
  logoutFabOuter: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    zIndex: 100,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  logoutFabInner: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ff3366',
    borderRadius: 28,
    shadowColor: '#ff3366',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 5,
  },
  logoutText: { display: 'none' }, 
  socialButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 14, backgroundColor: 'rgba(0,212,255,0.1)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)', position: 'relative', width: 125 },
  badge: { position: 'absolute', top: -5, left: -5, backgroundColor: '#ff3366', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  card: { backgroundColor: 'rgba(255,255,255,0.05)', padding: 24, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  cardDescRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  cardDescSmall: { color: '#aaa', fontSize: 13, lineHeight: 19, flex: 1 },
  primaryButton: { backgroundColor: '#00d4ff', paddingVertical: 8, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  primaryButtonText: { color: '#000', fontSize: 14, fontWeight: 'bold' },
  
  joinRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  otpContainer: { flex: 1, flexDirection: 'row', gap: 4, height: 48, position: 'relative' },
  otpBox: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  otpBoxActive: { borderColor: '#ccff00', borderWidth: 2 },
  otpText: { color: '#ccff00', fontSize: 22, fontWeight: '900', fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' },
  hiddenInput: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0, color: 'transparent', fontSize: 1 },
  
  offlineButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 16, borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 12 },
  offlineButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16 },
  modalContent: { width: '100%', maxWidth: 500, height: '85%', backgroundColor: '#111', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  modalTitle: { fontSize: 22, fontWeight: '900', color: '#fff' },
  
  inputLabel: { color: '#aaa', fontSize: 12, marginBottom: 4, fontWeight: 'bold' },
  profileInput: { backgroundColor: 'rgba(255,255,255,0.05)', color: '#fff', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', marginBottom: 12, fontSize: 15 },
  choiceBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.05)' },
  choiceBtnActive: { borderColor: '#00d4ff', backgroundColor: 'rgba(0,212,255,0.15)' },
  choiceBtnText: { color: '#888', fontWeight: 'bold', fontSize: 13 },
  choiceBtnTextActive: { color: '#00d4ff' },

  tabRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)', marginBottom: 15 },
  tabButton: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabButtonActive: { borderBottomWidth: 3, borderBottomColor: '#00d4ff' },
  tabText: { color: '#888', fontWeight: '600', fontSize: 14 },
  tabTextActive: { color: '#00d4ff', fontWeight: 'bold' },
  searchInput: { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', color: '#fff', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  searchButton: { backgroundColor: '#00d4ff', width: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  userListItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', padding: 16, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  addFriendButton: { backgroundColor: '#ccff00', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8 },
  emptyText: { color: '#666', textAlign: 'center', marginTop: 30, fontSize: 15 },
  historySection: { marginTop: 30, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)', paddingTop: 15 },
  historyTitle: { color: '#666', fontWeight: 'bold', marginBottom: 10, fontSize: 12, textTransform: 'uppercase' },

  dashboardTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
    paddingBottom: Platform.OS === 'ios' ? 6 : 4,
  },
  dashboardTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    borderRadius: 12,
    marginHorizontal: 2,
    minWidth: 0,
  },
  dashboardTabItemActiveDark: {
    shadowColor: '#00d4ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 10,
    elevation: 8,
    backgroundColor: 'rgba(0, 212, 255, 0.14)',
  },
  dashboardTabItemActiveLight: {
    backgroundColor: 'rgba(0, 136, 170, 0.14)',
  },
  historyCard: { borderRadius: 12, padding: 16, marginBottom: 12 },
  historyCardResult: { fontSize: 14, fontWeight: '700' },
  historyScoreText: { fontSize: 24, fontWeight: '800' },
  historyActionBtn: { paddingVertical: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  historyActionBtnText: { fontWeight: '700', letterSpacing: 0.5 },

  achievementCelebrationOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  achievementCelebrationContent: { alignItems: 'center', justifyContent: 'center', maxWidth: 400, width: '100%' },
  achievementCelebrationIconGlow: {
    marginBottom: 28,
    padding: 16,
    borderRadius: 80,
    backgroundColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 36,
    elevation: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievementCelebrationHeadline: {
    color: '#ffd700',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
    marginBottom: 16,
  },
  achievementCelebrationTitle: {
    fontSize: 32,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 40,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  achievementCelebrationButton: {
    marginTop: 44,
    paddingVertical: 18,
    paddingHorizontal: 52,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#ccff00',
    backgroundColor: 'rgba(204, 255, 0, 0.12)',
  },
  achievementCelebrationButtonText: {
    color: '#ccff00',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
});