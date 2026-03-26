// Full-screen avatar + scrollable user info (MatchIntro style). Used in Share Match and Lobby Social.
import React, { useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  Image,
  Dimensions,
  FlatList,
  Platform,
} from 'react-native';
// @ts-ignore
import { Ionicons } from '@expo/vector-icons';
// @ts-ignore
import { LEVEL_ASSESSMENT_I18N } from '../i18n/levelAssessment';
import { UserProfile } from '../types';
import {
  ACHIEVEMENT_DEF,
  type AchievementDef,
  achievementTitleLang,
  achievementDescLang,
  isAchievementUnlocked,
} from '../utils/achievements';

interface DetailLabel {
  fullName: string;
  username: string;
  ranking: string;
  matchesPlayed: string;
  wins: string;
  winPct: string;
}

const DETAIL_LABELS: Record<string, DetailLabel> = {
  tr: { fullName: 'Ad Soyad', username: 'Kullanıcı Adı', ranking: 'Sıralama', matchesPlayed: 'Oynanan Maç', wins: 'Galibiyet', winPct: 'Kazanma %' },
  en: { fullName: 'Full Name', username: 'Username', ranking: 'Ranking', matchesPlayed: 'Matches Played', wins: 'Wins', winPct: 'Win %' },
  es: { fullName: 'Nombre completo', username: 'Usuario', ranking: 'Ranking', matchesPlayed: 'Partidos jugados', wins: 'Victorias', winPct: '% victorias' },
};

const UI_I18N: Record<string, { achievements: string; level: string; close: string }> = {
  tr: { achievements: 'Başarımlar', level: 'Seviye', close: 'Kapat' },
  en: { achievements: 'Achievements', level: 'Level', close: 'Close' },
  es: { achievements: 'Logros', level: 'Nivel', close: 'Cerrar' },
};

const DEFAULT_AVATAR = 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png';

/** types.UserProfile alanlarıyla uyumlu profil verisi (Firestore / sosyal kart; alanlar çoğunlukla opsiyonel) */
export type UserData = Partial<UserProfile> & {
  totalMatches?: number;
  wins?: number;
  losses?: number;
};

export type { AchievementDef };

interface BadgeTheme {
  color: string;
  title: string;
  glow: string;
}

export function getLevelBadgeTheme(level: number | string, t: any): BadgeTheme {
  const numLvl = typeof level === 'string' ? parseFloat(level) : level;
  const validNum = isNaN(numLvl) ? 0 : numLvl;

  if (validNum >= 6.0) return { color: '#00ffff', title: t.rankMaster, glow: 'rgba(0, 255, 255, 0.8)' };
  if (validNum >= 5.0) return { color: '#ffd700', title: t.rankAdvanced, glow: 'rgba(255, 215, 0, 0.8)' };
  if (validNum >= 3.5) return { color: '#c0c0c0', title: t.rankIntermediate, glow: 'rgba(192, 192, 192, 0.8)' };
  if (validNum >= 2.0) return { color: '#cd7f32', title: t.rankBeginner, glow: 'rgba(205, 127, 50, 0.8)' };
  return { color: '#a9a9a9', title: t.rankAmateur, glow: 'rgba(169, 169, 169, 0.8)' };
}

function hasPadelLevel(user: UserProfile | null | undefined): boolean {
  return user != null && user.padelLevel !== undefined && user.padelLevel !== null;
}

export interface UserDetailModalProps {
  visible: boolean;
  onClose: () => void;
  user: UserData | UserProfile | any;
  language?: string;
  getFlag?: (countryCode: string) => string;
}

export default function UserDetailModal({
  visible,
  onClose,
  user,
  language = 'tr',
  getFlag,
}: UserDetailModalProps) {
  const [selectedBadge, setSelectedBadge] = useState<AchievementDef | null>(null);

  const d = DETAIL_LABELS[language] || DETAIL_LABELS.en;
  const ui = UI_I18N[language] || UI_I18N.en;
  const t = LEVEL_ASSESSMENT_I18N[language] || LEVEL_ASSESSMENT_I18N.en;

  const handleClose = useCallback(() => {
    setSelectedBadge(null);
    onClose();
  }, [onClose]);

  const avatarUri = user?.aiAvatarUrl || user?.photoURL || DEFAULT_AVATAR;
  const displayName = user?.displayName || user?.username || '--';
  const username = user?.username || '--';
  const flag = getFlag && user?.country ? getFlag(user.country) : '🏳️';

  const totalMatchesNum = Number(user?.stats?.totalMatches ?? user?.totalMatches) || 0;
  const winsNum = Number(user?.wins) || 0;
  const winPct = totalMatchesNum === 0 ? '--' : `${Math.round((winsNum / totalMatchesNum) * 100)}%`;

  const xp = Number(user?.xp) || 0;
  const gamificationLevel = user?.level != null ? Number(user.level) : Math.floor(xp / 500) + 1;
  const xpBarPct = ((xp % 500) / 500) * 100;

  const badgeTheme = useMemo(() => {
    if (!hasPadelLevel(user)) return null;
    return getLevelBadgeTheme(user.padelLevel, t);
  }, [user, t]);

  const renderAchievement = useCallback(
    ({ item }: { item: AchievementDef }) => {
      const unlocked = isAchievementUnlocked(item, user);
      const titleText = achievementTitleLang(item, language);

      return (
        <View style={styles.achievementCell}>
          <Pressable
            onPress={() => setSelectedBadge(item)}
            style={({ pressed }) => [
              styles.achievementIconPress,
              unlocked
                ? {
                    shadowColor: item.activeColor,
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.85,
                    shadowRadius: 10,
                    elevation: Platform.OS === 'android' ? 8 : 0,
                  }
                : { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View style={[styles.achievementIconInner, !unlocked && styles.achievementIconLockedBg]}>
              <Ionicons name={item.iconName as keyof typeof Ionicons.glyphMap} size={36} color={unlocked ? item.activeColor : '#333'} />
              {!unlocked && (
                <View style={styles.lockCorner}>
                  <Ionicons name="lock-closed" size={12} color="#888" />
                </View>
              )}
            </View>
          </Pressable>
          <Text style={styles.achievementTitle} numberOfLines={2}>
            {titleText}
          </Text>
        </View>
      );
    },
    [user, language],
  );

  if (!visible) return null;

  return (
    <>
      <Modal visible transparent animationType="fade" onRequestClose={handleClose}>
        <View style={styles.detailOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
          <View style={[styles.detailCard, { height: '95%' }]}>
            <Pressable style={styles.detailCloseBtn} onPress={handleClose}>
              <Ionicons name="close" size={28} color="#fff" />
            </Pressable>
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingBottom: 20 }}
              showsVerticalScrollIndicator
              nestedScrollEnabled
            >
              <View style={[styles.detailAvatarWrap, { height: Dimensions.get('window').height * 0.45 }]}>
                <View style={styles.detailAvatarRelative}>
                  <Image source={{ uri: avatarUri }} style={styles.detailAvatarFull} resizeMode="contain" />
                  {badgeTheme && user?.padelLevel && (
                    <View
                      style={[
                        styles.levelBadge,
                        {
                          borderColor: badgeTheme.color,
                          shadowColor: badgeTheme.color,
                        },
                      ]}
                    >
                      <Text style={[styles.levelBadgeText, { color: badgeTheme.color }]}>
                        {Number(user.padelLevel).toFixed(1)}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.xpSection}>
                <View style={styles.xpRow}>
                  <Text style={styles.xpLevelLabel}>
                    {ui.level} {gamificationLevel}
                  </Text>
                  <Text style={styles.xpValueLabel}>{xp} XP</Text>
                </View>
                <View style={styles.xpTrack}>
                  <View style={[styles.xpFill, { width: `${Math.min(100, Math.max(0, xpBarPct))}%` }]} />
                </View>
              </View>

              <View style={styles.detailScrollContent}>
                <Text style={styles.detailRowLabel}>{d.fullName}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.detailRowValue}>{displayName}</Text>
                  <Text style={{ fontSize: 18 }}>{flag}</Text>
                </View>
                {badgeTheme && (
                  <Text style={[styles.rankTitle, { color: badgeTheme.color }]}>{badgeTheme.title}</Text>
                )}
                <Text style={styles.detailRowLabel}>{d.username}</Text>
                <Text style={styles.detailRowValue}>{username}</Text>
                <Text style={styles.detailRowLabel}>{d.ranking}</Text>
                <Text style={styles.detailRowValue}>—</Text>
                <Text style={styles.detailRowLabel}>{d.matchesPlayed}</Text>
                <Text style={styles.detailRowValue}>{String(totalMatchesNum)}</Text>
                <Text style={styles.detailRowLabel}>{d.wins}</Text>
                <Text style={styles.detailRowValue}>{String(winsNum)}</Text>
                <Text style={styles.detailRowLabel}>{d.winPct}</Text>
                <Text style={styles.detailRowValue}>{winPct}</Text>

                <Text style={styles.achievementsHeading}>{ui.achievements}</Text>
                <FlatList
                  data={ACHIEVEMENT_DEF}
                  numColumns={3}
                  keyExtractor={(item) => item.id}
                  renderItem={renderAchievement}
                  scrollEnabled={false}
                  style={styles.achievementList}
                  columnWrapperStyle={styles.achievementColumnWrapper}
                />

                <View style={styles.friendButtons} />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={!!selectedBadge} transparent animationType="fade" onRequestClose={() => setSelectedBadge(null)}>
        <View style={styles.badgeDetailOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedBadge(null)} />
          <Pressable style={styles.badgeDetailCard} onPress={() => undefined}>
            {selectedBadge && (
              <>
                <View
                  style={[
                    styles.badgeDetailIconWrap,
                    {
                      borderColor: selectedBadge.activeColor,
                      shadowColor: selectedBadge.activeColor,
                    },
                  ]}
                >
                  <Ionicons name={selectedBadge.iconName as keyof typeof Ionicons.glyphMap} size={72} color={selectedBadge.activeColor} />
                </View>
                <Text style={styles.badgeDetailTitle}>{achievementTitleLang(selectedBadge, language)}</Text>
                <Text style={styles.badgeDetailDesc}>{achievementDescLang(selectedBadge, language)}</Text>
                <Pressable style={styles.badgeDetailCloseBtn} onPress={() => setSelectedBadge(null)}>
                  <Text style={styles.badgeDetailCloseText}>{ui.close}</Text>
                </Pressable>
              </>
            )}
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  detailOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  detailCard: { width: '100%', maxWidth: 340, maxHeight: '85%', backgroundColor: '#111', borderRadius: 20, borderWidth: 2, borderColor: '#333', overflow: 'hidden' },
  detailAvatarWrap: { width: '100%', backgroundColor: '#0a0a0a', justifyContent: 'center', alignItems: 'center' },
  detailAvatarRelative: {
    position: 'relative',
    alignSelf: 'center',
    width: '100%',
    height: '100%',
    maxWidth: 280,
    maxHeight: 320,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailAvatarFull: { width: '100%', height: '100%', maxWidth: 280, maxHeight: 320 },
  xpSection: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
    backgroundColor: '#0a0a0a',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  xpRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  xpLevelLabel: { color: '#ccff00', fontSize: 15, fontWeight: '800' },
  xpValueLabel: { color: '#aaa', fontSize: 13, fontWeight: '600' },
  xpTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: '#333',
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: '#ccff00',
  },
  levelBadge: {
    position: 'absolute',
    top: '50%',
    right: -25,
    transform: [{ translateY: -15 }],
    zIndex: 10,
    backgroundColor: '#111',
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelBadgeText: {
    fontWeight: '900',
    fontSize: 14,
  },
  rankTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  detailScrollContent: { padding: 20, paddingBottom: 60 },
  detailRowLabel: { color: '#888', fontSize: 12, fontWeight: '600', marginTop: 12, marginBottom: 2 },
  detailRowValue: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  detailCloseBtn: { position: 'absolute', top: 12, right: 12, padding: 8, zIndex: 10 },
  achievementsHeading: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 20,
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  achievementList: { alignSelf: 'stretch' },
  achievementColumnWrapper: {
    justifyContent: 'flex-start',
    gap: 8,
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  achievementCell: {
    flex: 1,
    maxWidth: '33.33%',
    alignItems: 'center',
  },
  achievementIconPress: {
    borderRadius: 16,
    padding: 8,
  },
  achievementIconInner: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  achievementIconLockedBg: {
    backgroundColor: '#1a1a1a',
  },
  lockCorner: {
    position: 'absolute',
    right: 2,
    bottom: 2,
  },
  achievementTitle: {
    color: '#ccc',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 13,
  },
  friendButtons: {
    minHeight: 8,
    marginTop: 8,
  },
  badgeDetailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  badgeDetailCard: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: '#1a1a1e',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  badgeDetailIconWrap: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    elevation: 12,
  },
  badgeDetailTitle: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
  },
  badgeDetailDesc: {
    color: '#aaa',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  badgeDetailCloseBtn: {
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 12,
    backgroundColor: 'rgba(204, 255, 0, 0.15)',
    borderWidth: 2,
    borderColor: '#ccff00',
  },
  badgeDetailCloseText: {
    color: '#ccff00',
    fontSize: 16,
    fontWeight: '800',
  },
});
