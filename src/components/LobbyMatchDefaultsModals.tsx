import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  Pressable,
  Switch,
  StyleSheet,
  Platform,
  Image,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
// @ts-ignore
import { matchScreenI18n } from '../screens/MatchScreen';
// @ts-ignore
import {
  SCOREBOARD_BG_COLORS,
  DEFAULT_SWAP_SIDE_GAMES,
  DEFAULT_GAMES_TO_WIN_SET,
  DEFAULT_SCOREBOARD_BG,
  emptyPersonalizationDefaults,
  emptyRemoteDefaults,
} from '../utils/matchUserSettings';

const SCORE_MODES = { CLASSIC: 'classic', STAR_POINT: 'star', GOLDEN_POINT: 'golden' };

const REMOTE_ONE_BTN_IMG = require('../../assets/1button.png');
const REMOTE_TWO_BTN_IMG = require('../../assets/2buttons.png');
const REMOTE_MULTI_BTN_IMG = require('../../assets/mButton.png');

export interface LobbyPersonalizationDefaultsModalProps {
  visible: boolean;
  onClose: () => void;
  language: string;
  themeKey: string;
  colors: any;
  initialPersonalization: any;
  onSave: (settings: any) => void;
  saving: boolean;
}

export function LobbyPersonalizationDefaultsModal({
  visible,
  onClose,
  language,
  themeKey,
  colors,
  initialPersonalization,
  onSave,
  saving,
}: LobbyPersonalizationDefaultsModalProps) {
  const mt = matchScreenI18n[language] || matchScreenI18n.en;
  const [p, setP] = useState<any>(() => ({ ...emptyPersonalizationDefaults() }));

  useEffect(() => {
    if (visible && initialPersonalization) {
      setP({ ...emptyPersonalizationDefaults(), ...initialPersonalization });
    }
  }, [visible, initialPersonalization]);

  const menuColors = colors;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: themeKey === 'dark' ? 'rgba(0,0,0,0.92)' : 'rgba(0,0,0,0.5)' }]}>
        <View style={[styles.sheet, { backgroundColor: menuColors.card, borderColor: menuColors.border }]}>
          <View style={styles.headerRow}>
            <Pressable onPress={onClose} hitSlop={12} style={styles.iconBtn}>
              <Ionicons name="close" size={26} color={menuColors.text} />
            </Pressable>
            <Text style={[styles.title, { color: menuColors.text }]} numberOfLines={1}>
              {mt.personalization}
            </Text>
            <View style={{ width: 38 }} />
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            <View style={styles.section}>
              <Text style={[styles.label, { color: menuColors.text }]}>{mt.scoreMode}</Text>
              <View style={styles.rowWrap}>
                {Object.values(SCORE_MODES).map((sm) => (
                  <Pressable
                    key={sm}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setP((prev: any) => ({ ...prev, scoreMode: sm }));
                    }}
                    style={[
                      styles.chip,
                      { borderColor: menuColors.border, backgroundColor: menuColors.inputBg },
                      p.scoreMode === sm && { borderColor: menuColors.primary, backgroundColor: `${menuColors.primary}26` },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: menuColors.textMuted }, p.scoreMode === sm && { color: menuColors.primary }]}>
                      {sm === 'classic' ? mt.classic : sm === 'star' ? mt.starPoint : mt.goldenPoint}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={[styles.label, { color: menuColors.text }]}>{mt.teamNameBlueLabel}</Text>
              <TextInput
                value={p.customTeamNameBlue}
                onChangeText={(v) => setP((prev: any) => ({ ...prev, customTeamNameBlue: v }))}
                placeholder={mt.blue}
                placeholderTextColor={menuColors.textMuted}
                style={[styles.input, { color: menuColors.text, borderColor: menuColors.border, backgroundColor: menuColors.inputBg }]}
              />
            </View>
            <View style={styles.section}>
              <Text style={[styles.label, { color: menuColors.text }]}>{mt.teamNameRedLabel}</Text>
              <TextInput
                value={p.customTeamNameRed}
                onChangeText={(v) => setP((prev: any) => ({ ...prev, customTeamNameRed: v }))}
                placeholder={mt.red}
                placeholderTextColor={menuColors.textMuted}
                style={[styles.input, { color: menuColors.text, borderColor: menuColors.border, backgroundColor: menuColors.inputBg }]}
              />
            </View>

            <View style={styles.section}>
              <Text style={[styles.label, { color: menuColors.text }]}>{mt.scoreboardBackground}</Text>
              <View style={styles.colorRow}>
                {SCOREBOARD_BG_COLORS.map((color: string) => (
                  <Pressable
                    key={color}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setP((prev: any) => ({ ...prev, scoreboardBackgroundColor: color }));
                    }}
                    style={[
                      styles.colorDot,
                      { backgroundColor: color },
                      p.scoreboardBackgroundColor === color && { borderColor: menuColors.primary, borderWidth: 3 },
                    ]}
                  />
                ))}
              </View>
            </View>

            <View style={[styles.switchRow, { borderColor: menuColors.border }]}>
              <Text style={{ color: menuColors.text, fontWeight: '700' }}>{mt.miniGame}</Text>
              <Switch
                value={p.isMiniGameActive}
                onValueChange={(v) => setP((prev: any) => ({ ...prev, isMiniGameActive: v }))}
                trackColor={{ false: menuColors.border, true: menuColors.primary }}
                thumbColor={themeKey === 'dark' ? '#fff' : '#f0f0f0'}
              />
            </View>

            {p.isMiniGameActive && (
              <>
                <View style={styles.section}>
                  <Text style={[styles.label, { color: menuColors.text }]}>{mt.numberOfGames}</Text>
                  <View style={styles.rowWrap}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Pressable
                        key={n}
                        onPress={() => setP((prev: any) => ({ ...prev, miniGameCount: n }))}
                        style={[
                          styles.chip,
                          { borderColor: menuColors.border, backgroundColor: menuColors.inputBg },
                          p.miniGameCount === n && { borderColor: menuColors.primary, backgroundColor: `${menuColors.primary}26` },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: menuColors.textMuted }, p.miniGameCount === n && { color: menuColors.primary }]}>{n}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <View style={styles.section}>
                  <Text style={[styles.label, { color: menuColors.text }]}>{mt.pointsToWin}</Text>
                  <View style={styles.rowWrap}>
                    {[5, 7, 11, 15, 21].map((n) => (
                      <Pressable
                        key={n}
                        onPress={() => setP((prev: any) => ({ ...prev, miniGamePointsToWin: n }))}
                        style={[
                          styles.chip,
                          { borderColor: menuColors.border, backgroundColor: menuColors.inputBg },
                          p.miniGamePointsToWin === n && { borderColor: menuColors.primary, backgroundColor: `${menuColors.primary}26` },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: menuColors.textMuted }, p.miniGamePointsToWin === n && { color: menuColors.primary }]}>{n}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </>
            )}

            <View style={[styles.section, p.isMiniGameActive && styles.dimmed]}>
              <Text style={[styles.label, { color: menuColors.text }]}>{mt.swapSideAfterGames}</Text>
              <View style={styles.rowWrap}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => {
                  const checked = p.swapSideGames.includes(n);
                  return (
                    <Pressable
                      key={n}
                      disabled={p.isMiniGameActive}
                      onPress={() =>
                        setP((prev: any) => ({
                          ...prev,
                          swapSideGames: checked ? prev.swapSideGames.filter((g: number) => g !== n) : [...prev.swapSideGames, n].sort((a, b) => a - b),
                        }))
                      }
                      style={[
                        styles.numBox,
                        { borderColor: checked ? menuColors.primary : menuColors.border },
                        checked && { backgroundColor: `${menuColors.primary}26` },
                      ]}
                    >
                      <Text style={{ color: checked ? menuColors.primary : menuColors.textMuted, fontWeight: '700' }}>{n}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.section, p.isMiniGameActive && styles.dimmed]}>
              <Text style={[styles.label, { color: menuColors.text }]}>{mt.gamesPerSet}</Text>
              <View style={styles.rowWrap}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Pressable
                    key={n}
                    disabled={p.isMiniGameActive}
                    onPress={() => setP((prev: any) => ({ ...prev, gamesToWinSet: n }))}
                    style={[
                      styles.chip,
                      { borderColor: menuColors.border, backgroundColor: menuColors.inputBg },
                      p.gamesToWinSet === n && { borderColor: menuColors.primary, backgroundColor: `${menuColors.primary}26` },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: menuColors.textMuted }, p.gamesToWinSet === n && { color: menuColors.primary }]}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.footerBtns}>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setP({
                    ...emptyPersonalizationDefaults(),
                    swapSideGames: [...DEFAULT_SWAP_SIDE_GAMES],
                    gamesToWinSet: DEFAULT_GAMES_TO_WIN_SET,
                    scoreboardBackgroundColor: DEFAULT_SCOREBOARD_BG,
                  });
                }}
                style={[styles.btn, { backgroundColor: menuColors.inputBg, borderColor: menuColors.border }]}
              >
                <Text style={{ color: menuColors.text, fontWeight: '700' }}>{mt.resetToDefault}</Text>
              </Pressable>
              <Pressable
                onPress={() => onSave(p)}
                disabled={saving}
                style={[styles.btn, { backgroundColor: `${menuColors.primary}33`, borderColor: menuColors.primary }]}
              >
                {saving ? <ActivityIndicator color={menuColors.primary} /> : <Text style={{ color: menuColors.primary, fontWeight: '800' }}>{mt.ok}</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export interface LobbyRemoteDefaultsModalProps {
  visible: boolean;
  onClose: () => void;
  language: string;
  themeKey: string;
  colors: any;
  initialRemote: any;
  onSave: (settings: any) => void;
  saving: boolean;
}

export function LobbyRemoteDefaultsModal({ 
  visible, 
  onClose, 
  language, 
  themeKey, 
  colors, 
  initialRemote, 
  onSave, 
  saving 
}: LobbyRemoteDefaultsModalProps) {
  const mt = matchScreenI18n[language] || matchScreenI18n.en;
  const [r, setR] = useState<any>(() => ({ ...emptyRemoteDefaults() }));
  const [tempType, setTempType] = useState<string>('twoButton');

  useEffect(() => {
    if (visible && initialRemote) {
      const next = { ...emptyRemoteDefaults(), ...initialRemote };
      setR(next);
      setTempType(next.controllerType);
    }
  }, [visible, initialRemote]);

  const menuColors = colors;

  const opts = [
    { type: 'oneButton', label: mt.remoteTypeOneButton, img: REMOTE_ONE_BTN_IMG, footer: <Text style={{ color: menuColors.textMuted, marginTop: 10, fontSize: 14 }}>{mt.functionPoint}</Text> },
    {
      type: 'twoButton',
      label: mt.remoteTypeTwoButton,
      img: REMOTE_TWO_BTN_IMG,
      footer: (
        <View style={{ marginTop: 10 }}>
          <Text style={{ color: menuColors.textMuted, fontSize: 14 }}>{mt.functionRedPoint} · {mt.functionBluePoint}</Text>
          <Text style={{ color: menuColors.textMuted, fontSize: 13, marginTop: 6 }}>{mt.undoPatternDescription}</Text>
        </View>
      ),
    },
    {
      type: 'multiButton',
      label: mt.remoteTypeMultiButton,
      img: REMOTE_MULTI_BTN_IMG,
      footer: (
        <Text style={{ color: menuColors.textMuted, marginTop: 10, fontSize: 13 }}>
          ↑↓ {mt.functionForward} / {mt.functionBack} · ← {mt.functionUndo} · → {mt.functionForward}
        </Text>
      ),
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: themeKey === 'dark' ? 'rgba(0,0,0,0.92)' : 'rgba(0,0,0,0.5)' }]}>
        <View style={[styles.sheet, { backgroundColor: menuColors.card, borderColor: menuColors.border, maxHeight: '90%' }]}>
          <View style={styles.headerRow}>
            <Pressable onPress={onClose} hitSlop={12} style={styles.iconBtn}>
              <Ionicons name="close" size={26} color={menuColors.text} />
            </Pressable>
            <Text style={[styles.title, { color: menuColors.text }]} numberOfLines={1}>
              {mt.remoteSettings}
            </Text>
            <View style={{ width: 38 }} />
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 24 }}>
            <View style={[styles.switchRow, { borderColor: menuColors.border, marginBottom: 16 }]}>
              <Text style={{ color: menuColors.text, fontWeight: '700' }}>{mt.remoteToggle}</Text>
              <Switch
                value={r.isRemoteEnabled}
                onValueChange={(v) => setR((prev: any) => ({ ...prev, isRemoteEnabled: v }))}
                trackColor={{ false: menuColors.border, true: menuColors.primary }}
                thumbColor={themeKey === 'dark' ? '#fff' : '#f0f0f0'}
              />
            </View>

            {opts.map((opt) => (
              <View key={opt.type} style={[styles.remoteCard, { borderColor: menuColors.border, backgroundColor: menuColors.inputBg }]}>
                <Pressable
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setTempType(opt.type);
                  }}
                >
                  <View style={[styles.radioOuter, { borderColor: menuColors.primary }]}>
                    {tempType === opt.type ? <View style={[styles.radioInner, { backgroundColor: menuColors.primary }]} /> : null}
                  </View>
                  <Text style={{ flex: 1, color: menuColors.text, fontSize: 16, fontWeight: '700' }}>{opt.label}</Text>
                </Pressable>
                <Image source={opt.img} style={{ width: '100%', height: 160, resizeMode: 'contain', marginTop: 12 }} />
                {opt.footer}
              </View>
            ))}

            <View style={styles.footerBtns}>
              <Pressable onPress={onClose} style={[styles.btn, { backgroundColor: menuColors.inputBg, borderColor: menuColors.border }]}>
                <Text style={{ color: menuColors.text, fontWeight: '700' }}>{mt.cancel}</Text>
              </Pressable>
              <Pressable
                onPress={() => onSave({ ...r, controllerType: tempType })}
                disabled={saving}
                style={[styles.btn, { backgroundColor: `${menuColors.primary}33`, borderColor: menuColors.primary }]}
              >
                {saving ? <ActivityIndicator color={menuColors.primary} /> : <Text style={{ color: menuColors.primary, fontWeight: '800' }}>{mt.settingsModalSave}</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    borderRadius: 20,
    borderWidth: 1,
    paddingBottom: 8,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8 },
  iconBtn: { width: 38, height: 38, justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  scroll: { maxHeight: Platform.OS === 'ios' ? 520 : 480 },
  section: { marginBottom: 16, paddingHorizontal: 16 },
  label: { fontSize: 14, fontWeight: '700', marginBottom: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '600' },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  colorDot: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  numBox: { width: 34, height: 34, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  dimmed: { opacity: 0.35 },
  footerBtns: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: 8 },
  btn: { flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  remoteCard: { marginHorizontal: 16, marginBottom: 16, borderRadius: 12, borderWidth: 1, padding: 12 },
  radioOuter: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioInner: { width: 12, height: 12, borderRadius: 6 },
});