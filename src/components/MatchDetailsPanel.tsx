// @ts-nocheck — RN Image style unions with conditional arrays; align with MatchScreen strict-mode deferral.
import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Modal,
  Image,
  StyleSheet,
  useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { matchScreenI18n, type MatchScreenLang } from '../i18n/matchScreen';
import {
  groupMatchLog,
  formatDuration,
  getSafeDuration,
  getSetDurationMsForDetails,
  type MatchGameState,
} from '../utils/matchLogic';

export type MatchDetailsPlayerInfo = {
  name: string;
  displayName: string;
  flag: string;
  age: string;
  avatar: ImageSourcePropType;
};

export type MatchDetailsPanelProps = {
  matchState: MatchGameState;
  language: MatchScreenLang;
  customTeamNameBlue?: string;
  customTeamNameRed?: string;
  getPlayerDetails: (playerName: string | undefined) => MatchDetailsPlayerInfo;
  getCurrentServerName: () => string;
  /** True while the match is in progress (menu details); false for saved history. */
  treatAsLive: boolean;
};

export default function MatchDetailsPanel({
  matchState,
  language,
  customTeamNameBlue = '',
  customTeamNameRed = '',
  getPlayerDetails,
  getCurrentServerName,
  treatAsLive,
}: MatchDetailsPanelProps) {
  const t = matchScreenI18n[language];
  const { height, width } = useWindowDimensions();
  const isPortrait = height > width;
  const [expandedSets, setExpandedSets] = useState<Record<string, boolean>>({});
  const [setInfoModal, setSetInfoModal] = useState<{
    visible: boolean;
    title: string;
    leftGames: string | number;
    rightGames: string | number;
  } | null>(null);

  const matchDetailsData = useMemo(
    () => groupMatchLog(matchState.pointLog || [], matchState),
    [matchState]
  );

  const getDisplayTeamName = (side: 'blue' | 'red') =>
    side === 'blue' ? (customTeamNameBlue.trim() || t.blue) : (customTeamNameRed.trim() || t.red);

  const m = matchState;
  const blue2 = getPlayerDetails(m.players?.blue2);
  const blue1 = getPlayerDetails(m.players?.blue1);
  const red1 = getPlayerDetails(m.players?.red1);
  const red2 = getPlayerDetails(m.players?.red2);

  const renderDetailNameTag = (player: MatchDetailsPlayerInfo, color: string, isInner: boolean) => (
    <View style={[styles.dbNameTag, isInner && { marginTop: -45 }]}>
      <Text style={[styles.dbNameText, { color }]} numberOfLines={1}>
        {(player.displayName || player.name || '').trim()}
      </Text>
      <View style={styles.dbTagDetails}>
        <Text style={{ fontSize: 14 }}>{player.flag}</Text>
        <Text style={styles.dbAgeText}>{player.age}</Text>
      </View>
    </View>
  );

  return (
    <>
      <View style={{ flex: 1, width: '100%', borderRadius: 20, overflow: 'hidden' }}>
        <ScrollView style={styles.logScrollView} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <View style={styles.detailBanner}>
            <View style={styles.detailCourtContainer} pointerEvents="none">
              <Image source={require('../../assets/splash-parts/field2.png')} style={styles.detailCourtImage} resizeMode="stretch" />
            </View>

            <View style={styles.dbTeamNamesHeader} pointerEvents="none">
              <Text style={styles.dbTeamNameLeft}>{getDisplayTeamName('blue').toUpperCase()}</Text>
              <Text style={styles.dbTeamNameRight}>{getDisplayTeamName('red').toUpperCase()}</Text>
            </View>

            <View style={styles.dbLeftBack}>
              <Image source={blue2.avatar} style={[styles.dbAvatarSmall, isPortrait && { width: 70, height: 95 }]} resizeMode="contain" />
              {renderDetailNameTag(blue2, '#00d4ff', false)}
            </View>
            <View style={styles.dbLeftFront}>
              <Image source={blue1.avatar} style={[styles.dbAvatarBig, isPortrait && { width: 100, height: 140 }]} resizeMode="contain" />
              {renderDetailNameTag(blue1, '#00d4ff', true)}
            </View>

            <View style={styles.dbRightBack}>
              <Image source={red1.avatar} style={[styles.dbAvatarSmall, isPortrait && { width: 70, height: 95 }]} resizeMode="contain" />
              {renderDetailNameTag(red1, '#ff3366', false)}
            </View>
            <View style={styles.dbRightFront}>
              <Image source={red2.avatar} style={[styles.dbAvatarBig, isPortrait && { width: 100, height: 140 }]} resizeMode="contain" />
              {renderDetailNameTag(red2, '#ff3366', true)}
            </View>

            <View style={styles.dbScoreOverlay}>
              <Text style={styles.dbDurationText}>
                {t.duration}: {formatDuration(getSafeDuration(m, treatAsLive))}
              </Text>
              <Text style={styles.dbSetsText}>
                {m.leftSets} <Text style={{ color: '#666' }}>-</Text> {m.rightSets}
              </Text>

              <View style={styles.dbSetScoresRow}>
                {matchDetailsData.map((set, idx) => (
                  <React.Fragment key={idx}>
                    <Pressable
                      style={{ flexDirection: 'row', alignItems: 'center' }}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSetInfoModal({
                          visible: true,
                          title: `${t.set} ${idx + 1}`,
                          leftGames: set.leftGames,
                          rightGames: set.rightGames,
                        });
                      }}
                    >
                      <Text style={{ color: '#00d4ff', fontSize: 16, fontWeight: 'bold' }}>{set.leftGames}</Text>
                      <Text style={{ color: '#fff', fontSize: 16, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                      <Text style={{ color: '#ff3366', fontSize: 16, fontWeight: 'bold' }}>{set.rightGames}</Text>
                    </Pressable>
                    {idx < matchDetailsData.length - 1 && (
                      <Text style={{ color: '#666', fontSize: 16, marginHorizontal: 8 }}>/</Text>
                    )}
                  </React.Fragment>
                ))}
              </View>
            </View>
          </View>

          <View style={{ paddingTop: 20 }}>
            {matchDetailsData.map((set, sIdx) => {
              const isBlueSetWinner = set.leftGames > set.rightGames;
              const isRedSetWinner = set.rightGames > set.leftGames;
              const setWinnerColor = isBlueSetWinner ? '#00d4ff' : isRedSetWinner ? '#ff3366' : '#ffffff';
              const setDur = formatDuration(getSetDurationMsForDetails(m, sIdx, { treatAsLive }));

              return (
                <View key={sIdx} style={styles.setCard}>
                  <View style={styles.setCardHeader}>
                    <Pressable
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setExpandedSets((prev) => ({ ...prev, [sIdx]: !prev[sIdx] }));
                      }}
                    >
                      <Ionicons name={expandedSets[sIdx] ? 'chevron-up' : 'chevron-down'} size={20} color={setWinnerColor} />
                      <Text style={[styles.setCardTitle, { color: setWinnerColor, fontSize: 16 }]}>
                        {t.set} {sIdx + 1}
                      </Text>
                      {(isBlueSetWinner || isRedSetWinner) && <Ionicons name="flag" size={16} color={setWinnerColor} />}
                      <Text style={styles.setDurationText}>({setDur})</Text>
                    </Pressable>
                    <Pressable
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 }}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSetInfoModal({
                          visible: true,
                          title: `${t.set} ${sIdx + 1}`,
                          leftGames: set.leftGames,
                          rightGames: set.rightGames,
                        });
                      }}
                    >
                      <Text style={{ color: '#00d4ff', fontSize: 16, fontWeight: '700' }}>{set.leftGames}</Text>
                      <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '700' }}>-</Text>
                      <Text style={{ color: '#ff3366', fontSize: 16, fontWeight: '700' }}>{set.rightGames}</Text>
                    </Pressable>
                  </View>

                  {expandedSets[sIdx] && (
                    <View style={styles.gamesList}>
                      {set.games.map((game: any, gIdx: number) => (
                        <View
                          key={gIdx}
                          style={[
                            styles.newGameCard,
                            {
                              flexDirection: isPortrait ? 'column' : 'row',
                              alignItems: isPortrait ? 'stretch' : 'center',
                              justifyContent: 'space-between',
                            },
                          ]}
                        >
                          {isPortrait && (
                            <View
                              style={{
                                flexDirection: 'column',
                                gap: 6,
                                marginBottom: 10,
                                paddingBottom: 8,
                                borderBottomWidth: 1,
                                borderBottomColor: 'rgba(255,255,255,0.1)',
                              }}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text
                                  style={{
                                    color:
                                      game.winner === 'blue'
                                        ? '#00d4ff'
                                        : game.winner === 'red'
                                          ? '#ff3366'
                                          : '#ffffff',
                                    fontWeight: 'bold',
                                    fontSize: 13,
                                  }}
                                >
                                  {t.game} {gIdx + 1}
                                </Text>
                                <Text style={{ color: '#aaa', fontSize: 12 }}>({formatDuration(game.duration || 0)})</Text>
                              </View>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                {game.server ? (
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Ionicons
                                      name="tennisball"
                                      size={16}
                                      color={game.serverTeam === 'blue' ? '#00d4ff' : '#ff3366'}
                                    />
                                    <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }}>{game.server}</Text>
                                  </View>
                                ) : (
                                  <View />
                                )}
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <Text style={{ color: '#00d4ff', fontSize: 14, fontWeight: 'bold' }}>
                                    {game.scoreSoFar?.split('-')[0]}
                                  </Text>
                                  <Text style={{ color: '#666', fontSize: 14, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                  <Text style={{ color: '#ff3366', fontSize: 14, fontWeight: 'bold' }}>
                                    {game.scoreSoFar?.split('-')[1]}
                                  </Text>
                                </View>
                              </View>
                            </View>
                          )}

                          <View
                            style={[
                              styles.scoreTable,
                              isPortrait && { width: '100%' },
                              !isPortrait && { flex: 1 },
                              { flexDirection: 'row', overflow: 'hidden' },
                            ]}
                          >
                            <View style={{ width: 65, justifyContent: 'space-around', paddingVertical: 4 }}>
                              <Text style={[styles.scoreTableTeam, { color: '#ff3366', width: '100%' }]} numberOfLines={1}>
                                {getDisplayTeamName('red')}
                              </Text>
                              <Text style={[styles.scoreTableTeam, { color: '#00d4ff', width: '100%', marginTop: 8 }]} numberOfLines={1}>
                                {getDisplayTeamName('blue')}
                              </Text>
                            </View>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'column', gap: 8, paddingVertical: 4 }}>
                                <View style={styles.scoreTablePoints}>
                                  {game.points.map((p: any, pIdx: number) => (
                                    <View
                                      key={`r-${pIdx}`}
                                      style={[
                                        styles.pointBadgeLog,
                                        { backgroundColor: p.side === 'red' ? '#ff3366' : 'rgba(255, 51, 102, 0.15)' },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.pointBadgeLogText,
                                          { color: p.side === 'red' ? '#ffffff' : 'rgba(255,255,255,0.4)' },
                                        ]}
                                      >
                                        {p.red}
                                      </Text>
                                    </View>
                                  ))}
                                  <View
                                    style={[
                                      styles.pointBadgeLog,
                                      {
                                        backgroundColor: game.winner === 'red' ? '#ff3366' : 'transparent',
                                        transform: [{ scale: game.winner === 'red' ? 1.25 : 1 }],
                                      },
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.pointBadgeLogText,
                                        { color: game.winner === 'red' ? '#ffffff' : '#444' },
                                      ]}
                                    >
                                      {game.winner === 'red' ? 'W' : '-'}
                                    </Text>
                                  </View>
                                </View>
                                <View style={styles.scoreTablePoints}>
                                  {game.points.map((p: any, pIdx: number) => (
                                    <View
                                      key={`b-${pIdx}`}
                                      style={[
                                        styles.pointBadgeLog,
                                        { backgroundColor: p.side === 'blue' ? '#00d4ff' : 'rgba(0, 212, 255, 0.15)' },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.pointBadgeLogText,
                                          { color: p.side === 'blue' ? '#ffffff' : 'rgba(255,255,255,0.4)' },
                                        ]}
                                      >
                                        {p.blue}
                                      </Text>
                                    </View>
                                  ))}
                                  <View
                                    style={[
                                      styles.pointBadgeLog,
                                      {
                                        backgroundColor: game.winner === 'blue' ? '#00d4ff' : 'transparent',
                                        transform: [{ scale: game.winner === 'blue' ? 1.25 : 1 }],
                                      },
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.pointBadgeLogText,
                                        { color: game.winner === 'blue' ? '#ffffff' : '#444' },
                                      ]}
                                    >
                                      {game.winner === 'blue' ? 'W' : '-'}
                                    </Text>
                                  </View>
                                </View>
                              </View>
                            </ScrollView>
                          </View>

                          {!isPortrait && (
                            <View style={{ alignItems: 'flex-end', justifyContent: 'center', marginLeft: 15, minWidth: 120 }}>
                              {game.server && (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                  <Ionicons
                                    name="tennisball"
                                    size={20}
                                    color={game.serverTeam === 'blue' ? '#00d4ff' : '#ff3366'}
                                  />
                                  <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }} numberOfLines={1}>
                                    {game.server}
                                  </Text>
                                </View>
                              )}
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                <Text
                                  style={{
                                    color:
                                      game.winner === 'blue'
                                        ? '#00d4ff'
                                        : game.winner === 'red'
                                          ? '#ff3366'
                                          : '#ffffff',
                                    fontWeight: 'bold',
                                    fontSize: 12,
                                  }}
                                >
                                  {t.game} {gIdx + 1}
                                </Text>
                                <Text style={{ color: '#666', fontSize: 11 }}>({formatDuration(game.duration || 0)})</Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <Text style={{ color: '#00d4ff', fontSize: 13, fontWeight: 'bold' }}>
                                    {game.scoreSoFar?.split('-')[0]}
                                  </Text>
                                  <Text style={{ color: '#666', fontSize: 13, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                  <Text style={{ color: '#ff3366', fontSize: 13, fontWeight: 'bold' }}>
                                    {game.scoreSoFar?.split('-')[1]}
                                  </Text>
                                </View>
                              </View>
                            </View>
                          )}
                        </View>
                      ))}

                      {set.isOngoing && set.currentPoints && set.currentPoints.length > 0 && (
                        <View
                          style={[
                            styles.newGameCard,
                            {
                              flexDirection: isPortrait ? 'column' : 'row',
                              alignItems: isPortrait ? 'stretch' : 'center',
                              justifyContent: 'space-between',
                            },
                          ]}
                        >
                          {isPortrait && (
                            <View
                              style={{
                                flexDirection: 'column',
                                gap: 6,
                                marginBottom: 10,
                                paddingBottom: 8,
                                borderBottomWidth: 1,
                                borderBottomColor: 'rgba(255,255,255,0.1)',
                              }}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 13 }}>
                                  {t.game} {set.games.length + 1}
                                </Text>
                                <Text style={{ color: '#ccff00', fontSize: 12, fontWeight: 'bold' }}>
                                  ({treatAsLive ? t.liveGameLabel : t.savedProgressLabel})
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <Ionicons
                                    name="tennisball"
                                    size={16}
                                    color={matchState.servingTeam === 'blue' ? '#00d4ff' : '#ff3366'}
                                  />
                                  <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }}>{getCurrentServerName()}</Text>
                                </View>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <Text style={{ color: '#00d4ff', fontSize: 14, fontWeight: 'bold' }}>{matchState.leftGames}</Text>
                                  <Text style={{ color: '#666', fontSize: 14, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                  <Text style={{ color: '#ff3366', fontSize: 14, fontWeight: 'bold' }}>{matchState.rightGames}</Text>
                                </View>
                              </View>
                            </View>
                          )}

                          <View
                            style={[
                              styles.scoreTable,
                              isPortrait && { width: '100%' },
                              !isPortrait && { flex: 1 },
                              { flexDirection: 'row', overflow: 'hidden' },
                            ]}
                          >
                            <View style={{ width: 65, justifyContent: 'space-around', paddingVertical: 4 }}>
                              <Text style={[styles.scoreTableTeam, { color: '#ff3366', width: '100%' }]} numberOfLines={1}>
                                {getDisplayTeamName('red')}
                              </Text>
                              <Text style={[styles.scoreTableTeam, { color: '#00d4ff', width: '100%', marginTop: 8 }]} numberOfLines={1}>
                                {getDisplayTeamName('blue')}
                              </Text>
                            </View>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'column', gap: 8, paddingVertical: 4 }}>
                                <View style={styles.scoreTablePoints}>
                                  {(set.currentPoints as any[]).map((p, pIdx) => (
                                    <View
                                      key={`r-${pIdx}`}
                                      style={[
                                        styles.pointBadgeLog,
                                        { backgroundColor: p.side === 'red' ? '#ff3366' : 'rgba(255, 51, 102, 0.15)' },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.pointBadgeLogText,
                                          { color: p.side === 'red' ? '#ffffff' : 'rgba(255,255,255,0.4)' },
                                        ]}
                                      >
                                        {p.red}
                                      </Text>
                                    </View>
                                  ))}
                                  <View style={[styles.pointBadgeLog, { backgroundColor: 'transparent' }]}>
                                    <Text style={[styles.pointBadgeLogText, { color: '#444' }]}>-</Text>
                                  </View>
                                </View>
                                <View style={styles.scoreTablePoints}>
                                  {(set.currentPoints as any[]).map((p, pIdx) => (
                                    <View
                                      key={`b-${pIdx}`}
                                      style={[
                                        styles.pointBadgeLog,
                                        { backgroundColor: p.side === 'blue' ? '#00d4ff' : 'rgba(0, 212, 255, 0.15)' },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.pointBadgeLogText,
                                          { color: p.side === 'blue' ? '#ffffff' : 'rgba(255,255,255,0.4)' },
                                        ]}
                                      >
                                        {p.blue}
                                      </Text>
                                    </View>
                                  ))}
                                  <View style={[styles.pointBadgeLog, { backgroundColor: 'transparent' }]}>
                                    <Text style={[styles.pointBadgeLogText, { color: '#444' }]}>-</Text>
                                  </View>
                                </View>
                              </View>
                            </ScrollView>
                          </View>

                          {!isPortrait && (
                            <View style={{ alignItems: 'flex-end', justifyContent: 'center', marginLeft: 15, minWidth: 120 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                <Ionicons
                                  name="tennisball"
                                  size={20}
                                  color={matchState.servingTeam === 'blue' ? '#00d4ff' : '#ff3366'}
                                />
                                <Text style={{ color: '#aaa', fontSize: 12, fontStyle: 'italic' }} numberOfLines={1}>
                                  {getCurrentServerName()}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 12 }}>
                                  {t.game} {set.games.length + 1}
                                </Text>
                                <Text style={{ color: '#ccff00', fontSize: 11, fontWeight: 'bold' }}>
                                  ({treatAsLive ? t.liveGameLabel : t.savedProgressLabel})
                                </Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <Text style={{ color: '#00d4ff', fontSize: 13, fontWeight: 'bold' }}>{matchState.leftGames}</Text>
                                  <Text style={{ color: '#666', fontSize: 13, fontWeight: 'bold', marginHorizontal: 4 }}>-</Text>
                                  <Text style={{ color: '#ff3366', fontSize: 13, fontWeight: 'bold' }}>{matchState.rightGames}</Text>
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

      <Modal visible={!!setInfoModal?.visible} transparent animationType="fade" onRequestClose={() => setSetInfoModal(null)}>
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
    </>
  );
}

const styles = StyleSheet.create({
  logScrollView: { width: '100%', flex: 1 },
  setCard: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 12, marginBottom: 16 },
  setCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    paddingBottom: 8,
  },
  setCardTitle: { color: '#00d4ff', fontWeight: '700' },
  setDurationText: { color: '#666', fontSize: 10, marginTop: 2 },
  gamesList: { gap: 12 },
  newGameCard: {
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(255,255,255,0.1)',
  },
  scoreTable: { flexDirection: 'column', gap: 6 },
  scoreTableTeam: { width: 60, fontSize: 13, fontWeight: '700' },
  scoreTablePoints: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointBadgeLog: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  pointBadgeLogText: { fontSize: 11, fontWeight: '800' },
  detailBanner: {
    width: '100%',
    height: 320,
    backgroundColor: '#000',
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: '#222',
    borderRadius: 20,
  },
  detailCourtContainer: {
    position: 'absolute',
    width: '200%',
    height: '300%',
    top: '-100%',
    left: '-50%',
    transform: [{ perspective: 600 }, { rotateX: '70deg' }],
    opacity: 0.6,
    zIndex: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailCourtImage: { width: '100%', height: '100%' },
  dbTeamNamesHeader: {
    position: 'absolute',
    top: 15,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    zIndex: 100,
  },
  dbTeamNameLeft: {
    color: '#00d4ff',
    fontSize: 22,
    fontWeight: '900',
    fontStyle: 'italic',
    textShadowColor: '#000',
    textShadowRadius: 6,
  },
  dbTeamNameRight: {
    color: '#ff3366',
    fontSize: 22,
    fontWeight: '900',
    fontStyle: 'italic',
    textShadowColor: '#000',
    textShadowRadius: 6,
  },
  dbAvatarBig: { width: 140, height: 190 },
  dbAvatarSmall: { width: 93, height: 123, opacity: 0.9 },
  dbLeftFront: { position: 'absolute', bottom: 20, right: '60%', zIndex: 10, alignItems: 'center' },
  dbLeftBack: { position: 'absolute', bottom: 100, left: 5, zIndex: 5, alignItems: 'center' },
  dbRightFront: { position: 'absolute', bottom: 20, left: '60%', zIndex: 10, alignItems: 'center' },
  dbRightBack: { position: 'absolute', bottom: 100, right: 5, zIndex: 5, alignItems: 'center' },
  dbNameTag: {
    backgroundColor: '#111',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    marginTop: -15,
    alignItems: 'center',
    maxWidth: 110,
    shadowColor: '#000',
    shadowOpacity: 1,
    shadowRadius: 5,
  },
  dbNameText: { fontSize: 12, fontWeight: '900', textTransform: 'uppercase' },
  dbTagDetails: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  dbAgeText: { color: '#aaa', fontSize: 10, fontWeight: 'bold' },
  dbScoreOverlay: {
    position: 'absolute',
    top: 15,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  dbDurationText: {
    color: '#bbb',
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  dbSetsText: {
    color: '#ccff00',
    fontSize: 40,
    fontWeight: '900',
    fontStyle: 'italic',
    textShadowColor: '#000',
    textShadowRadius: 10,
  },
  dbSetScoresRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' },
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
  setInfoModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 20,
    letterSpacing: 0.6,
    textAlign: 'center',
  },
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
});
