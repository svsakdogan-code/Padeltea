// Full-screen avatar + scrollable user info (MatchIntro style). Used in Share Match and Lobby Social.
import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, Image, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const DETAIL_LABELS = {
  tr: { fullName: 'Ad Soyad', username: 'Kullanıcı Adı', ranking: 'Sıralama', matchesPlayed: 'Oynanan Maç', wins: 'Galibiyet', winPct: 'Kazanma %' },
  en: { fullName: 'Full Name', username: 'Username', ranking: 'Ranking', matchesPlayed: 'Matches Played', wins: 'Wins', winPct: 'Win %' },
  es: { fullName: 'Nombre completo', username: 'Usuario', ranking: 'Ranking', matchesPlayed: 'Partidos jugados', wins: 'Victorias', winPct: '% victorias' }
};

const DEFAULT_AVATAR = 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png';

export default function UserDetailModal({ visible, onClose, user, language = 'tr', getFlag }) {
  const d = DETAIL_LABELS[language] || DETAIL_LABELS.en;
  const avatarUri = user?.aiAvatarUrl || user?.avatarUrl || DEFAULT_AVATAR;
  const displayName = user?.fullName || user?.username || user?.name || '--';
  const username = user?.username || user?.name || '--';
  const flag = getFlag && user ? getFlag(user.country || 'TR') : '🏳️';
  const totalMatches = user?.totalMatches ?? 0;
  const wins = user?.wins ?? 0;
  const totalMatchesNum = Number(totalMatches) || 0;
  const winsNum = Number(wins) || 0;
  const winPct = totalMatchesNum === 0 ? '--' : `${Math.round((winsNum / totalMatchesNum) * 100)}%`;

  if (!visible) return null;

  return (
    <Modal visible={true} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.detailOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.detailCard, { height: '95%' }]}>
          <Pressable style={styles.detailCloseBtn} onPress={onClose}>
            <Ionicons name="close" size={28} color="#fff" />
          </Pressable>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={true}>
            <View style={[styles.detailAvatarWrap, { height: Dimensions.get('window').height * 0.80 }]}>
              <Image source={{ uri: avatarUri }} style={styles.detailAvatarFull} resizeMode="contain" />
            </View>
            <View style={styles.detailScrollContent}>
              <Text style={styles.detailRowLabel}>{d.fullName}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.detailRowValue}>{displayName}</Text>
                <Text style={{ fontSize: 18 }}>{flag}</Text>
              </View>
              <Text style={styles.detailRowLabel}>{d.username}</Text>
              <Text style={styles.detailRowValue}>{username}</Text>
              <Text style={styles.detailRowLabel}>{d.ranking}</Text>
              <Text style={styles.detailRowValue}>—</Text>
              <Text style={styles.detailRowLabel}>{d.matchesPlayed}</Text>
              <Text style={styles.detailRowValue}>{String(totalMatches)}</Text>
              <Text style={styles.detailRowLabel}>{d.wins}</Text>
              <Text style={styles.detailRowValue}>{String(wins)}</Text>
              <Text style={styles.detailRowLabel}>{d.winPct}</Text>
              <Text style={styles.detailRowValue}>{winPct}</Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  detailOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  detailCard: { width: '100%', maxWidth: 340, maxHeight: '85%', backgroundColor: '#111', borderRadius: 20, borderWidth: 2, borderColor: '#333', overflow: 'hidden' },
  detailAvatarWrap: { width: '100%', backgroundColor: '#0a0a0a', justifyContent: 'center', alignItems: 'center' },
  detailAvatarFull: { width: '100%', height: '100%', maxWidth: 280, maxHeight: 380 },
  detailScrollContent: { padding: 20, paddingBottom: 60 },
  detailRowLabel: { color: '#888', fontSize: 12, fontWeight: '600', marginTop: 12, marginBottom: 2 },
  detailRowValue: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  detailCloseBtn: { position: 'absolute', top: 12, right: 12, padding: 8, zIndex: 10 }
});
