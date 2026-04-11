// @ts-nocheck — Navigation param list not fully typed; Ionicons from expo-vector.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import MatchDetailsPanel, { type MatchDetailsPlayerInfo } from '../components/MatchDetailsPanel';
import { normalizeMatchStateForDetails, type MatchGameState } from '../utils/matchLogic';
import { COUNTRIES } from '../constants/countries';
import { matchScreenI18n, type MatchScreenLang } from '../i18n/matchScreen';

type RouteParams = { match?: Partial<MatchGameState> };

export default function PastMatchDetailsScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const { height } = useWindowDimensions();
  const rawMatch = (route.params as RouteParams | undefined)?.match;

  const [language, setLanguage] = useState<MatchScreenLang>('tr');
  const [myUsername, setMyUsername] = useState<string>(auth.currentUser?.displayName || '');
  const [myProfile, setMyProfile] = useState<{
    fullName?: string;
    age?: string;
    country?: string;
    gender?: string;
    aiAvatarUrl?: string | null;
    avatarUrl?: string | null;
    padelLevel?: number;
  }>({});
  const [friendsList, setFriendsList] = useState<any[]>([]);
  const [savedPlayersList, setSavedPlayersList] = useState<string[]>([]);

  const normalized = useMemo(() => normalizeMatchStateForDetails(rawMatch), [rawMatch]);
  const t = matchScreenI18n[language];

  useEffect(() => {
    if (!rawMatch) {
      navigation.goBack();
    }
  }, [rawMatch, navigation]);

  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => {});
    return () => {
      ScreenOrientation.unlockAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem('@padel_language');
        if (stored && ['en', 'es', 'tr'].includes(stored)) setLanguage(stored as MatchScreenLang);
      } catch (_) {}
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem('@padel_players');
        if (stored) setSavedPlayersList(JSON.parse(stored));
      } catch (_) {}
    })();
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), async (document) => {
      if (!document.exists()) return;
      const data = document.data();
      if (data.username) setMyUsername(data.username);
      setMyProfile({
        fullName: data.fullName || '',
        age: data.age || '',
        country: data.country || 'TR',
        gender: data.gender || 'M',
        aiAvatarUrl: data.aiAvatarUrl || null,
        avatarUrl: data.avatarUrl || null,
        padelLevel: data.padelLevel,
      });

      const friendUids = data.friends || [];
      if (friendUids.length > 0) {
        const fList: any[] = [];
        for (const uid of friendUids) {
          try {
            const fDoc = await getDoc(doc(db, 'users', uid));
            if (fDoc.exists()) {
              const fData = fDoc.data();
              fList.push({
                name: fData.username,
                fullName: fData.fullName || '',
                age: fData.age,
                country: fData.country,
                gender: fData.gender || 'M',
                aiAvatarUrl: fData.aiAvatarUrl || null,
                avatarUrl: fData.avatarUrl || null,
                padelLevel: fData.padelLevel,
              });
            }
          } catch (_) {}
        }
        setFriendsList(fList);
      } else {
        setFriendsList([]);
      }
    });
    return () => unsub();
  }, [auth.currentUser?.uid]);

  const getCountryFlag = (code: string) => COUNTRIES.find((c) => c.code === code)?.flag || '🏳️';

  const getPlayerDetails = useCallback(
    (playerName: string | undefined): MatchDetailsPlayerInfo => {
      const name = playerName || '';
      const currentUserName = myUsername.trim() || auth.currentUser?.displayName?.trim();
      let p: any = {};

      if (currentUserName && name === currentUserName) {
        p = {
          name: currentUserName,
          fullName: myProfile.fullName || '',
          age: myProfile.age,
          country: myProfile.country || 'TR',
          gender: myProfile.gender || 'M',
          aiAvatarUrl: myProfile.aiAvatarUrl,
          avatarUrl: myProfile.avatarUrl,
          padelLevel: myProfile.padelLevel,
        };
      } else {
        const f = friendsList.find((x) => x.name === name);
        if (f) p = f;
        else if (savedPlayersList.includes(name)) {
          p = {
            name,
            fullName: '',
            age: '--',
            country: 'TR',
            gender: 'M',
            aiAvatarUrl: null,
            avatarUrl: null,
            padelLevel: undefined,
          };
        } else {
          p = {
            name,
            fullName: '',
            age: '--',
            country: 'TR',
            gender: 'M',
            aiAvatarUrl: null,
            avatarUrl: null,
            padelLevel: undefined,
          };
        }
      }

      const displayName =
        p.fullName && String(p.fullName).trim() ? String(p.fullName).trim() : name || p.name || '';
      const country = p.country || 'TR';
      const avatar =
        p.aiAvatarUrl != null && String(p.aiAvatarUrl).trim() !== ''
          ? { uri: p.aiAvatarUrl }
          : p.avatarUrl != null && String(p.avatarUrl).trim() !== ''
            ? { uri: p.avatarUrl }
            : p.gender === 'F'
              ? require('../../assets/jane.png')
              : require('../../assets/jhon.png');

      return {
        name,
        displayName,
        flag: getCountryFlag(country),
        age: p.age || '--',
        avatar,
      };
    },
    [myUsername, myProfile, friendsList, savedPlayersList]
  );

  const getCurrentServerName = useCallback(() => {
    const { startingServingTeam, players, totalGamesPlayed } = normalized;
    const games = totalGamesPlayed || 0;
    const sequence =
      startingServingTeam === 'red'
        ? [players.red1, players.blue1, players.red2, players.blue2]
        : [players.blue1, players.red1, players.blue2, players.red2];
    return sequence[games % 4] || '';
  }, [normalized]);

  const customBlue = (rawMatch as { customTeamNameBlue?: string } | undefined)?.customTeamNameBlue ?? '';
  const customRed = (rawMatch as { customTeamNameRed?: string } | undefined)?.customTeamNameRed ?? '';

  if (!rawMatch) {
    return null;
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.goBack();
          }}
          hitSlop={12}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {t.matchDetails}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={{ flex: 1, minHeight: 0 }}>
        <MatchDetailsPanel
          matchState={normalized}
          language={language}
          customTeamNameBlue={customBlue}
          customTeamNameRed={customRed}
          getPlayerDetails={getPlayerDetails}
          getCurrentServerName={getCurrentServerName}
          treatAsLive={false}
        />
      </View>

      {!normalized.matchWinner ? (
        <View style={[styles.footer, { paddingBottom: Math.max(12, height * 0.02) }]}>
          <Pressable
            style={({ pressed }) => [styles.continueBtn, pressed && { opacity: 0.88 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              navigation.navigate('MatchScreen', { mode: 'offline', matchData: rawMatch });
            }}
          >
            <Text style={styles.continueBtnText}>{t.continueMatch}</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0a0a0a' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', color: '#fff', fontSize: 17, fontWeight: '800' },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0a0a0a',
  },
  continueBtn: {
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    borderWidth: 2,
    borderColor: '#00d4ff',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  continueBtnText: { color: '#00d4ff', fontSize: 16, fontWeight: '800' },
});
