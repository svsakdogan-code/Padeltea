// Match setup UI aligned with MatchIntro: same court, positions, VS diamond; empty slots = silhouettes.
import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Image,
  useWindowDimensions,
  PanResponder,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { MatchType, SetupPlayerNames } from '../constants/matchConstants';
import { getActiveSetupSlotOrder } from '../constants/matchConstants';
import { getLevelBadgeTheme } from './UserDetailModal';
import type { AppColorPalette } from '../theme/types';
// @ts-ignore — i18n JSON
import { LEVEL_ASSESSMENT_I18N } from '../i18n/levelAssessment';

export type SetupSlotKey = keyof SetupPlayerNames;

const SLOT_DRAG_AVATAR_SIZE: Record<SetupSlotKey, 'big' | 'small'> = {
  blue2: 'small',
  blue1: 'big',
  red1: 'small',
  red2: 'big',
};

type PoolPerson = {
  name: string;
  fullName?: string;
  isFriend?: boolean;
  isMe?: boolean;
};

export type PlayerDetailsLite = {
  name: string;
  displayName: string;
  flag: string;
  avatar: number | { uri: string };
  countryName: string;
  age: string;
  padelLevel?: string | number;
  totalMatches: number;
  wins: number;
  losses: number;
};

type IntroLike = {
  name?: string;
  displayName?: string;
  countryName?: string;
  flag?: string;
  age?: string | number;
  avatar?: number | { uri: string };
  padelLevel?: number | string;
  totalMatches?: number;
  wins?: number;
};

export interface MatchSetupLandscapeProps {
  t: Record<string, string>;
  menuColors: AppColorPalette;
  language?: string;
  /** Padel: parent forces doubles and hides format toggle. */
  sportMode: 'padel' | 'tennis';
  matchType: MatchType;
  setMatchType: (m: MatchType) => void;
  setupPlayers: SetupPlayerNames;
  setSetupPlayers: React.Dispatch<React.SetStateAction<SetupPlayerNames>>;
  customTeamNameBlue: string;
  setCustomTeamNameBlue: (s: string) => void;
  customTeamNameRed: string;
  setCustomTeamNameRed: (s: string) => void;
  setupServingTeam: 'blue' | 'red';
  setSetupServingTeam: (s: 'blue' | 'red') => void;
  combinedPool: PoolPerson[];
  getPlayerDetails: (name: string) => PlayerDetailsLite;
  defaultBlueName: string;
  defaultRedName: string;
  onClose: () => void;
  onReady: () => void;
  onAddPlayerToPool: (name: string) => Promise<boolean>;
  onDeletePlayerFromPool: (name: string) => void;
}

function toIntroLike(d: PlayerDetailsLite): IntroLike {
  return {
    name: d.name,
    displayName: d.displayName,
    countryName: d.countryName,
    flag: d.flag,
    age: d.age,
    avatar: d.avatar,
    padelLevel: d.padelLevel,
    totalMatches: d.totalMatches,
    wins: d.wins,
  };
}

function CourtSilhouette({ sizeKey, mirror }: { sizeKey: 'big' | 'small'; mirror?: boolean }) {
  const w = sizeKey === 'big' ? 280 : 155;
  const h = sizeKey === 'big' ? 380 : 210;
  return (
    <View style={[styles.silhouetteWrap, { width: w, height: h }, mirror && { transform: [{ scaleX: -1 }] }]} pointerEvents="none">
      <View style={[styles.silhouetteBlob, sizeKey === 'big' ? styles.silhouetteBlobBig : styles.silhouetteBlobSmall]} />
      <View style={styles.silhouetteIconCenter}>
        <Ionicons name="person" size={sizeKey === 'big' ? 110 : 62} color="rgba(255,255,255,0.12)" />
      </View>
    </View>
  );
}

export default function MatchSetupLandscape({
  t,
  menuColors,
  language = 'en',
  sportMode,
  matchType,
  setMatchType,
  setupPlayers,
  setSetupPlayers,
  customTeamNameBlue,
  setCustomTeamNameBlue,
  customTeamNameRed,
  setCustomTeamNameRed,
  setupServingTeam,
  setSetupServingTeam,
  combinedPool,
  getPlayerDetails,
  defaultBlueName,
  defaultRedName,
  onClose,
  onReady,
  onAddPlayerToPool,
  onDeletePlayerFromPool,
}: MatchSetupLandscapeProps) {
  const { height } = useWindowDimensions();
  const [editingTeam, setEditingTeam] = useState<'blue' | 'red' | null>(null);
  const [playerPickerSlot, setPlayerPickerSlot] = useState<SetupSlotKey | null>(null);
  const [addDraft, setAddDraft] = useState('');
  const teamBlueInputRef = useRef<TextInput>(null);
  const teamRedInputRef = useRef<TextInput>(null);

  const rankT = LEVEL_ASSESSMENT_I18N[language] || LEVEL_ASSESSMENT_I18N.en;

  const setupPlayersRef = useRef(setupPlayers);
  setupPlayersRef.current = setupPlayers;
  const setPickerRef = useRef(setPlayerPickerSlot);
  setPickerRef.current = setPlayerPickerSlot;

  const [ghost, setGhost] = useState<{ slot: SetupSlotKey; x: number; y: number } | null>(null);
  const slotBoundsRef = useRef<
    Partial<Record<SetupSlotKey, { left: number; top: number; right: number; bottom: number }>>
  >({});
  const slotWrapRef = useRef<Partial<Record<SetupSlotKey, View | null>>>({});
  const dragStateRef = useRef({
    press: null as null | { slot: SetupSlotKey; t: number; x0: number; y0: number },
    dragFrom: null as SetupSlotKey | null,
  });

  const swapSlots = useCallback(
    (a: SetupSlotKey, b: SetupSlotKey) => {
      setSetupPlayers((prev) => ({ ...prev, [a]: prev[b], [b]: prev[a] }));
    },
    [setSetupPlayers]
  );
  const swapSlotsRef = useRef(swapSlots);
  swapSlotsRef.current = swapSlots;

  const measureSlot = useCallback((slot: SetupSlotKey) => {
    const node = slotWrapRef.current[slot];
    requestAnimationFrame(() => {
      node?.measureInWindow((x, y, w, h) => {
        slotBoundsRef.current[slot] = { left: x, top: y, right: x + w, bottom: y + h };
      });
    });
  }, []);

  const slotPans = useMemo(() => {
    const findDrop = (px: number, py: number, exclude: SetupSlotKey): SetupSlotKey | null => {
      let best: SetupSlotKey | null = null;
      let bestD = Infinity;
      const slots = getActiveSetupSlotOrder(matchType);
      for (const s of slots) {
        if (s === exclude) continue;
        const b = slotBoundsRef.current[s];
        if (!b) continue;
        if (px < b.left || px > b.right || py < b.top || py > b.bottom) continue;
        const cx = (b.left + b.right) / 2;
        const cy = (b.top + b.bottom) / 2;
        const d = (px - cx) ** 2 + (py - cy) ** 2;
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      return best;
    };

    const make = (slot: SetupSlotKey) =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => {
          const n = setupPlayersRef.current[slot];
          return !!(n && String(n).trim().length > 0);
        },
        onPanResponderGrant: (e) => {
          dragStateRef.current.press = {
            slot,
            t: Date.now(),
            x0: e.nativeEvent.pageX,
            y0: e.nativeEvent.pageY,
          };
          dragStateRef.current.dragFrom = null;
        },
        onPanResponderMove: (e, g) => {
          const ps = dragStateRef.current.press;
          if (!ps || ps.slot !== slot) return;
          const held = Date.now() - ps.t;
          const moved = Math.hypot(g.dx, g.dy);
          if (
            !dragStateRef.current.dragFrom &&
            ((held >= 400 && moved >= 10) || (held >= 700 && moved >= 3))
          ) {
            dragStateRef.current.dragFrom = slot;
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          }
          if (dragStateRef.current.dragFrom === slot) {
            setGhost({ slot, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
          }
        },
        onPanResponderRelease: (e) => {
          const ps = dragStateRef.current.press;
          const wasDrag = dragStateRef.current.dragFrom === slot;
          dragStateRef.current.press = null;
          dragStateRef.current.dragFrom = null;
          setGhost(null);
          if (wasDrag) {
            const target = findDrop(e.nativeEvent.pageX, e.nativeEvent.pageY, slot);
            if (target) {
              swapSlotsRef.current(slot, target);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }
            return;
          }
          if (ps && ps.slot === slot) {
            const dt = Date.now() - ps.t;
            const dist = Math.hypot(e.nativeEvent.pageX - ps.x0, e.nativeEvent.pageY - ps.y0);
            if (dt < 450 && dist < 16) {
              setPickerRef.current(slot);
            }
          }
        },
        onPanResponderTerminate: () => {
          dragStateRef.current.press = null;
          dragStateRef.current.dragFrom = null;
          setGhost(null);
        },
      });

    const out: Partial<Record<SetupSlotKey, ReturnType<typeof PanResponder.create>>> = {};
    for (const slot of getActiveSetupSlotOrder(matchType)) {
      out[slot] = make(slot);
    }
    return out;
  }, [matchType]);

  const isSingles = matchType === 'singles';

  const blue1 = setupPlayers.blue1 ? toIntroLike(getPlayerDetails(setupPlayers.blue1)) : null;
  const blue2 = setupPlayers.blue2 ? toIntroLike(getPlayerDetails(setupPlayers.blue2)) : null;
  const red1 = setupPlayers.red1 ? toIntroLike(getPlayerDetails(setupPlayers.red1)) : null;
  const red2 = setupPlayers.red2 ? toIntroLike(getPlayerDetails(setupPlayers.red2)) : null;

  useEffect(() => {
    if (editingTeam === 'blue') {
      const id = requestAnimationFrame(() => teamBlueInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
    if (editingTeam === 'red') {
      const id = requestAnimationFrame(() => teamRedInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [editingTeam]);

  const pickerOptions = useMemo(() => {
    if (!playerPickerSlot) return [];
    return combinedPool.filter(
      (p) => p.name === setupPlayers[playerPickerSlot] || !Object.values(setupPlayers).includes(p.name)
    );
  }, [combinedPool, setupPlayers, playerPickerSlot]);

  const closePicker = () => {
    setPlayerPickerSlot(null);
    setAddDraft('');
  };

  const selectPlayer = (playerName: string) => {
    if (!playerPickerSlot) return;
    setSetupPlayers((prev) => ({ ...prev, [playerPickerSlot]: playerName }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    closePicker();
  };

  const tryAddPlayer = async () => {
    const ok = await onAddPlayerToPool(addDraft);
    if (!ok || !playerPickerSlot) return;
    const name = addDraft.trim();
    setSetupPlayers((prev) => ({ ...prev, [playerPickerSlot]: name }));
    setAddDraft('');
    closePicker();
  };

  const teamBlueDisplay = (customTeamNameBlue.trim() || defaultBlueName).toUpperCase();
  const teamRedDisplay = (customTeamNameRed.trim() || defaultRedName).toUpperCase();

  const renderNameTag = (player: IntroLike | null, color: string, rotation: string, isInner = false) => {
    if (!player?.name) {
      return null;
    }
    const levelNum =
      typeof player.padelLevel === 'number'
        ? player.padelLevel
        : parseFloat(String(player.padelLevel ?? ''));
    const showLevel =
      player.padelLevel !== undefined &&
      player.padelLevel !== null &&
      player.padelLevel !== '' &&
      Number.isFinite(levelNum);
    const lvTh = showLevel ? getLevelBadgeTheme(player.padelLevel!, rankT) : null;
    return (
      <View
        style={[
          styles.nameTag,
          { borderColor: menuColors.border, backgroundColor: menuColors.inputBg },
          { transform: [{ rotate: rotation }] },
          isInner && { marginTop: -110 },
        ]}
      >
        <Text style={[styles.nameText, { color }]} numberOfLines={1}>
          {player.displayName || player.name}
        </Text>
        <View style={styles.tagDetails}>
          {lvTh ? (
            <Text style={[styles.rankInTag, { color: lvTh.color }]}>{levelNum.toFixed(1)}</Text>
          ) : null}
          <Text style={styles.flagInTag}>{player.flag}</Text>
          <Text style={[styles.ageText, { color: menuColors.textMuted }]}>{player.age}</Text>
        </View>
      </View>
    );
  };

  const renderCourtAvatarOrSilhouette = (
    slot: SetupSlotKey,
    player: IntroLike | null,
    sizeKey: 'big' | 'small',
    imageExtraStyle: object = {},
    onPick: () => void,
    mirrorSilhouette = false
  ) => {
    if (!player?.avatar) {
      return (
        <Pressable onPress={onPick} hitSlop={12}>
          <CourtSilhouette sizeKey={sizeKey} mirror={mirrorSilhouette} />
        </Pressable>
      );
    }
    const avatarStyle = sizeKey === 'big' ? styles.avatarBig : styles.avatarSmall;
    const panHandlers = slotPans[slot]?.panHandlers;
    const body = (
        <Image
          source={player.avatar as any}
          style={[
            avatarStyle,
            imageExtraStyle,
            ghost?.slot === slot && styles.avatarDimWhileDrag,
          ] as any}
          resizeMode="contain"
        />
    );
    if (panHandlers) {
      return (
        <View collapsable={false} {...panHandlers}>
          {body}
        </View>
      );
    }
    return body;
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
    >
      <View style={[styles.container, { backgroundColor: menuColors.bg }]}>
        <Pressable style={styles.backButton} onPress={onClose}>
          <Ionicons name="arrow-back" size={28} color={menuColors.text} />
        </Pressable>
        <Pressable style={styles.skipButton} onPress={onClose} hitSlop={8}>
          <Text style={styles.skipButtonText}>{t.close}</Text>
        </Pressable>

        <View style={styles.teamNamesHeader} pointerEvents="box-none">
          <View style={styles.teamNameColLeft}>
            {editingTeam === 'blue' ? (
              <TextInput
                ref={teamBlueInputRef}
                value={customTeamNameBlue}
                onChangeText={setCustomTeamNameBlue}
                placeholder={defaultBlueName}
                placeholderTextColor="rgba(255,255,255,0.45)"
                maxLength={28}
                onBlur={() => setEditingTeam(null)}
                style={[
                  styles.teamNameLeft,
                  styles.teamNameInputOverlay,
                  { color: menuColors.teamBlue, textShadowColor: 'rgba(0,0,0,0.9)' },
                ]}
                autoCapitalize="characters"
                returnKeyType="done"
                onSubmitEditing={() => setEditingTeam(null)}
              />
            ) : (
              <Pressable onPress={() => { Haptics.selectionAsync(); setEditingTeam('blue'); }} style={styles.teamNameTapLeft}>
                <Text
                  style={[styles.teamNameLeft, { color: menuColors.teamBlue, textShadowColor: 'rgba(0,0,0,0.9)' }]}
                  numberOfLines={1}
                >
                  {teamBlueDisplay}
                </Text>
              </Pressable>
            )}
          </View>
          <View style={styles.teamNamesCenterSpacer} />
          <View style={styles.teamNameColRight}>
            {editingTeam === 'red' ? (
              <TextInput
                ref={teamRedInputRef}
                value={customTeamNameRed}
                onChangeText={setCustomTeamNameRed}
                placeholder={defaultRedName}
                placeholderTextColor="rgba(255,255,255,0.45)"
                maxLength={28}
                onBlur={() => setEditingTeam(null)}
                style={[
                  styles.teamNameRight,
                  styles.teamNameInputOverlay,
                  { color: menuColors.teamRed, textShadowColor: 'rgba(0,0,0,0.9)' },
                ]}
                autoCapitalize="characters"
                returnKeyType="done"
                onSubmitEditing={() => setEditingTeam(null)}
              />
            ) : (
              <Pressable onPress={() => { Haptics.selectionAsync(); setEditingTeam('red'); }} style={styles.teamNameTapRight}>
                <Text
                  style={[styles.teamNameRight, { color: menuColors.teamRed, textShadowColor: 'rgba(0,0,0,0.9)' }]}
                  numberOfLines={1}
                >
                  {teamRedDisplay}
                </Text>
              </Pressable>
            )}
        </View>
      </View>

        {sportMode === 'tennis' ? (
          <View style={styles.matchTypeBar} pointerEvents="box-none">
            <Text style={[styles.matchTypeBarTitle, { color: menuColors.textMuted }]}>{t.matchTypeLabel}</Text>
            <View style={styles.matchTypeChips}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setMatchType('doubles');
                }}
                style={[
                  styles.matchTypeChip,
                  { borderColor: menuColors.border, backgroundColor: menuColors.inputBg },
                  matchType === 'doubles' && {
                    borderColor: menuColors.accent,
                    backgroundColor: `${menuColors.accent}2a`,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.matchTypeChipText,
                    { color: menuColors.textMuted },
                    matchType === 'doubles' && { color: menuColors.accent, fontWeight: '800' as const },
                  ]}
                >
                  {t.matchTypeDoubles}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setMatchType('singles');
                }}
                style={[
                  styles.matchTypeChip,
                  { borderColor: menuColors.border, backgroundColor: menuColors.inputBg },
                  matchType === 'singles' && {
                    borderColor: menuColors.accent,
                    backgroundColor: `${menuColors.accent}2a`,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.matchTypeChipText,
                    { color: menuColors.textMuted },
                    matchType === 'singles' && { color: menuColors.accent, fontWeight: '800' as const },
                  ]}
                >
                  {t.matchTypeSingles}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.courtContainer} pointerEvents="none">
          <Image source={require('../../assets/splash-parts/field2.png')} style={styles.courtImage as any} resizeMode="cover" />
        </View>

        <View style={styles.centerStage}>
          <View style={styles.leftTeamContainer}>
            {!isSingles ? (
              <View
                ref={(r) => {
                  slotWrapRef.current.blue2 = r;
                }}
                collapsable={false}
                onLayout={() => measureSlot('blue2')}
                style={[styles.playerWrap, styles.leftBack]}
              >
                {renderCourtAvatarOrSilhouette('blue2', blue2, 'small', {}, () => setPlayerPickerSlot('blue2'))}
                {renderNameTag(blue2, menuColors.teamBlue, '-4deg', false)}
              </View>
            ) : null}
            <View
              ref={(r) => {
                slotWrapRef.current.blue1 = r;
              }}
              collapsable={false}
              onLayout={() => measureSlot('blue1')}
              style={[styles.playerWrap, styles.leftFront, isSingles && styles.singlesSoloLeft]}
            >
              {renderCourtAvatarOrSilhouette('blue1', blue1, 'big', {}, () => setPlayerPickerSlot('blue1'))}
              {renderNameTag(blue1, menuColors.teamBlue, '-4deg', !isSingles)}
            </View>
          </View>

          <View style={styles.rightTeamContainer}>
            {!isSingles ? (
              <View
                ref={(r) => {
                  slotWrapRef.current.red1 = r;
                }}
                collapsable={false}
                onLayout={() => measureSlot('red1')}
                style={[styles.playerWrap, styles.rightBack]}
              >
                {renderCourtAvatarOrSilhouette(
                  'red1',
                  red1,
                  'small',
                  { transform: [{ scaleX: -1 }] },
                  () => setPlayerPickerSlot('red1'),
                  true
                )}
                {renderNameTag(red1, menuColors.teamRed, '4deg', false)}
              </View>
            ) : (
              <View
                ref={(r) => {
                  slotWrapRef.current.red1 = r;
                }}
                collapsable={false}
                onLayout={() => measureSlot('red1')}
                style={[styles.playerWrap, styles.rightFront, styles.singlesSoloRight]}
              >
                {renderCourtAvatarOrSilhouette(
                  'red1',
                  red1,
                  'big',
                  { transform: [{ scaleX: -1 }] },
                  () => setPlayerPickerSlot('red1'),
                  true
                )}
                {renderNameTag(red1, menuColors.teamRed, '4deg', true)}
              </View>
            )}
            {!isSingles ? (
              <View
                ref={(r) => {
                  slotWrapRef.current.red2 = r;
                }}
                collapsable={false}
                onLayout={() => measureSlot('red2')}
                style={[styles.playerWrap, styles.rightFront]}
              >
                {renderCourtAvatarOrSilhouette(
                  'red2',
                  red2,
                  'big',
                  { transform: [{ scaleX: -1 }] },
                  () => setPlayerPickerSlot('red2'),
                  true
                )}
                {renderNameTag(red2, menuColors.teamRed, '4deg', true)}
              </View>
            ) : null}
          </View>

          <View style={styles.vsContainer}>
            <View style={[styles.introVsDiamond, { borderColor: menuColors.accent, backgroundColor: 'rgba(0,0,0,0.55)' }]}>
              <Text style={[styles.vsText, { color: menuColors.accent }]}>VS</Text>
            </View>
            <View style={styles.serveBallsRow}>
              <Pressable
                hitSlop={14}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSetupServingTeam('blue');
                }}
                style={styles.serveBallTap}
              >
                {setupServingTeam === 'blue' ? (
                  <Ionicons name="tennisball" size={28} color={menuColors.accent} />
                ) : (
                  <View style={styles.ballPlaceholder} />
                )}
              </Pressable>
              <Pressable
                hitSlop={14}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSetupServingTeam('red');
                }}
                style={styles.serveBallTap}
              >
                {setupServingTeam === 'red' ? (
                  <Ionicons name="tennisball" size={28} color={menuColors.accent} />
                ) : (
                  <View style={styles.ballPlaceholder} />
                )}
              </Pressable>
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.introGoButton,
                {
                  backgroundColor: menuColors.accent,
                  shadowColor: menuColors.accent,
                },
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                onReady();
              }}
            >
              <Text style={[styles.introGoButtonText, { color: menuColors.onAccent }]} numberOfLines={1} adjustsFontSizeToFit>
                {t.setupReady || 'Ready'}
              </Text>
            </Pressable>
          </View>
        </View>

        {ghost && setupPlayers[ghost.slot] ? (
          <View pointerEvents="none" style={styles.dragGhostLayer}>
            <Image
              source={getPlayerDetails(setupPlayers[ghost.slot]).avatar as any}
              resizeMode="contain"
              style={
                (isSingles || SLOT_DRAG_AVATAR_SIZE[ghost.slot] === 'big')
                  ? {
                      position: 'absolute',
                      left: ghost.x - 44,
                      top: ghost.y - 59,
                      width: 88,
                      height: 118,
                      opacity: 0.92,
                    }
                  : {
                      position: 'absolute',
                      left: ghost.x - 26,
                      top: ghost.y - 35,
                      width: 52,
                      height: 70,
                      opacity: 0.92,
                    }
              }
            />
          </View>
        ) : null}

        {playerPickerSlot ? (
          <SafeAreaView style={styles.pickerSafe} edges={['bottom']}>
            <Pressable style={styles.pickerBackdrop} onPress={closePicker}>
              <Pressable
                style={[styles.pickerSheet, { backgroundColor: menuColors.card, borderColor: menuColors.border, maxHeight: height * 0.5 }]}
                onPress={(e) => e.stopPropagation()}
              >
                <View style={styles.pickerHeader}>
                  <Text style={[styles.pickerTitle, { color: menuColors.text }]}>{t.selectPlayer}</Text>
                  <Pressable onPress={closePicker} hitSlop={10}>
                    <Ionicons name="close" size={26} color={menuColors.text} />
                  </Pressable>
                </View>
                <View style={styles.addRow}>
                  <TextInput
                    style={[
                      styles.addInput,
                      { backgroundColor: menuColors.inputBg || 'rgba(255,255,255,0.08)', color: menuColors.text, borderColor: menuColors.border },
                    ]}
                    placeholder={t.addNewPlayer}
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={addDraft}
                    onChangeText={setAddDraft}
                    maxLength={15}
                  />
                  <Pressable
                    onPress={tryAddPlayer}
                    style={({ pressed }) => [
                      styles.addBtn,
                      { backgroundColor: menuColors.primary },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Ionicons name="add" size={24} color={menuColors.onPrimary} />
                  </Pressable>
                </View>
                <FlatList
                  data={pickerOptions}
                  keyExtractor={(item) => item.name}
                  keyboardShouldPersistTaps="handled"
                  style={styles.pickerList}
                  ListEmptyComponent={
                    <Text style={[styles.emptyList, { color: menuColors.textMuted || '#94a3b8' }]}>{t.noPlayers}</Text>
                  }
                  renderItem={({ item }) => (
                    <View style={styles.pickerRow}>
                      <Pressable style={styles.pickerRowMain} onPress={() => selectPlayer(item.name)}>
                        <Image source={getPlayerDetails(item.name).avatar} style={styles.pickerAvatar as any} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.pickerName, { color: menuColors.text }]} numberOfLines={1}>
                            {getPlayerDetails(item.name).displayName || item.name}
                          </Text>
                          <Text style={[styles.pickerSub, { color: menuColors.textMuted || '#889' }]} numberOfLines={1}>
                            {getPlayerDetails(item.name).countryName}
                          </Text>
                        </View>
                      </Pressable>
                      {!item.isMe && !item.isFriend ? (
                        <Pressable onPress={() => onDeletePlayerFromPool(item.name)} hitSlop={8} style={styles.trashBtn}>
                          <Ionicons name="trash-outline" size={20} color={menuColors.danger} />
                        </Pressable>
                      ) : (
                        <View style={{ width: 36 }} />
                      )}
                    </View>
                  )}
                />
              </Pressable>
            </Pressable>
          </SafeAreaView>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, overflow: 'hidden' },
  backButton: { position: 'absolute', top: 30, left: 30, zIndex: 9999, padding: 10, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 25 },
  skipButton: {
    position: 'absolute',
    top: 30,
    right: 24,
    zIndex: 9999,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  skipButtonText: {
    color: 'rgba(255, 255, 255, 0.95)',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  matchTypeBar: {
    position: 'absolute',
    top: 96,
    left: 16,
    right: 16,
    zIndex: 120,
    alignItems: 'center',
    gap: 8,
  },
  matchTypeBarTitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  matchTypeChips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  matchTypeChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  matchTypeChipText: { fontSize: 13, fontWeight: '700' },
  singlesSoloLeft: { bottom: '14%', right: '10%', zIndex: 12 },
  singlesSoloRight: { bottom: '14%', left: '10%', zIndex: 12 },
  teamNamesHeader: {
    position: 'absolute',
    top: 40,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingHorizontal: 6,
    zIndex: 100,
  },
  teamNameColLeft: { flex: 1, alignItems: 'flex-end', paddingRight: 4, minWidth: 0 },
  teamNamesCenterSpacer: { width: 88 },
  teamNameColRight: { flex: 1, alignItems: 'flex-start', paddingLeft: 4, minWidth: 0 },
  teamNameTapLeft: { maxWidth: '100%', alignItems: 'flex-end' },
  teamNameTapRight: { maxWidth: '100%', alignItems: 'flex-start' },
  teamNameLeft: {
    fontSize: 26,
    fontWeight: '800',
    fontStyle: 'italic',
    textShadowColor: '#000',
    textShadowRadius: 10,
    textAlign: 'right',
    maxWidth: '100%',
  },
  teamNameRight: {
    fontSize: 26,
    fontWeight: '800',
    fontStyle: 'italic',
    textShadowColor: '#000',
    textShadowRadius: 10,
    textAlign: 'left',
    maxWidth: '100%',
  },
  teamNameInputOverlay: {
    minWidth: 120,
    maxWidth: '40%',
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(255,255,255,0.35)',
    paddingVertical: 4,
  },
  courtContainer: {
    position: 'absolute',
    width: '200%',
    height: '290%',
    top: '-100%',
    left: '-50%',
    transform: [{ perspective: 600 }, { rotateX: '70deg' }],
    opacity: 0.85,
    zIndex: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  courtImage: { width: '100%', height: '100%', resizeMode: 'stretch' },
  centerStage: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  leftTeamContainer: { flex: 1, height: '100%', position: 'relative' },
  rightTeamContainer: { flex: 1, height: '100%', position: 'relative' },
  playerWrap: { position: 'absolute', alignItems: 'center' },
  leftFront: { bottom: '1%', right: '8%', zIndex: 10 },
  leftBack: { bottom: '38%', left: '3%', zIndex: 5 },
  rightFront: { bottom: '1%', left: '8%', zIndex: 10 },
  rightBack: { bottom: '38%', right: '3%', zIndex: 5 },
  avatarBig: { width: 280, height: 380 },
  avatarSmall: { width: 155, height: 210, opacity: 0.9 },
  silhouetteWrap: { alignItems: 'center', justifyContent: 'center', opacity: 0.55 },
  silhouetteBlob: {
    position: 'absolute',
    backgroundColor: 'rgba(20,20,20,0.85)',
    borderRadius: 999,
  },
  silhouetteBlobBig: { width: 120, height: 220, bottom: 40 },
  silhouetteBlobSmall: { width: 72, height: 130, bottom: 24 },
  silhouetteIconCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  nameTag: {
    backgroundColor: '#111',
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#333',
    marginTop: -30,
    shadowColor: '#000',
    shadowOpacity: 1,
    shadowRadius: 10,
    alignItems: 'center',
    maxWidth: 200,
  },
  nameText: { fontSize: 13, fontWeight: '900', textTransform: 'uppercase' },
  tagDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  rankInTag: { fontSize: 11, fontWeight: '900', marginRight: 2 },
  flagInTag: { fontSize: 15 },
  ageText: { fontSize: 12, fontWeight: 'bold' },
  avatarDimWhileDrag: { opacity: 0.38 },
  dragGhostLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 180,
    elevation: 24,
  },
  vsContainer: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 100,
    marginTop: -10,
    alignItems: 'center',
  },
  introVsDiamond: {
    width: 80,
    height: 80,
    transform: [{ rotate: '45deg' }],
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
  },
  vsText: { fontSize: 32, fontWeight: '900', fontStyle: 'italic', transform: [{ rotate: '-45deg' }] },
  serveBallsRow: { flexDirection: 'row', gap: 28, marginTop: 14, alignItems: 'center', justifyContent: 'center' },
  serveBallTap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ballPlaceholder: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  introGoButton: {
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 25,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 5,
    minWidth: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introGoButtonText: {
    fontSize: 20,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 1,
    width: '100%',
    textAlign: 'center',
  },
  pickerSafe: { ...StyleSheet.absoluteFillObject, zIndex: 200, pointerEvents: 'box-none' },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    paddingBottom: 16,
    paddingHorizontal: 12,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  pickerTitle: { fontSize: 17, fontWeight: '800' },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 8, alignItems: 'center' },
  addInput: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerList: { flexGrow: 0 },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  pickerRowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minWidth: 0 },
  pickerAvatar: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(0,0,0,0.3)' },
  pickerName: { fontSize: 16, fontWeight: '700' },
  pickerSub: { fontSize: 12, marginTop: 2 },
  trashBtn: { padding: 10 },
  emptyList: { padding: 20, textAlign: 'center', fontSize: 14 },
});
