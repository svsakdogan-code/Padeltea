import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
// @ts-ignore (Eğer bu dosya henüz TS değilse hata vermesin)
import { LEVEL_ASSESSMENT_I18N } from '../i18n/levelAssessment';

const BASE_MU = 10;
const MAX_MU = 37;

interface QuestionOption {
  labelKey: string;
  mu: number;
}

interface QuestionDef {
  questionKey: string;
  options: QuestionOption[];
}

const QUESTION_DEFS: QuestionDef[] = [
  {
    questionKey: 'q1',
    options: [
      { labelKey: 'q1_a1', mu: 0 },
      { labelKey: 'q1_a2', mu: 3 },
      { labelKey: 'q1_a3', mu: 5 },
      { labelKey: 'q1_a4', mu: 8 },
    ],
  },
  {
    questionKey: 'q2',
    options: [
      { labelKey: 'q2_a1', mu: 0 },
      { labelKey: 'q2_a2', mu: 3 },
      { labelKey: 'q2_a3', mu: 6 },
    ],
  },
  {
    questionKey: 'q3',
    options: [
      { labelKey: 'q3_a1', mu: 0 },
      { labelKey: 'q3_a2', mu: 3 },
      { labelKey: 'q3_a3', mu: 6 },
    ],
  },
  {
    questionKey: 'q4',
    options: [
      { labelKey: 'q4_a1', mu: 0 },
      { labelKey: 'q4_a2', mu: 3 },
      { labelKey: 'q4_a3', mu: 7 },
    ],
  },
];

function computeLevelFromMu(totalMu: number): number {
  const raw = (totalMu - BASE_MU) / 6;
  const clamped = Math.min(4.5, Math.max(0, raw));
  return Math.round(clamped * 10) / 10;
}

export interface LevelAssessmentModalProps {
  visible: boolean;
  onClose: () => void;
  onComplete?: (totalMu: number, calculatedLevel: number) => void;
  language?: string;
  themeColors?: any; // Theme context TS olana kadar any
  isDark?: boolean;
}

export default function LevelAssessmentModal({
  visible,
  onClose,
  onComplete,
  language = 'en',
  themeColors = {},
  isDark = true,
}: LevelAssessmentModalProps) {
  const { height } = useWindowDimensions();
  const [selections, setSelections] = useState<(number | null)[]>(() => QUESTION_DEFS.map(() => null));

  const lang = ['en', 'es', 'tr'].includes(language) ? language : 'en';
  const t = LEVEL_ASSESSMENT_I18N[lang] || LEVEL_ASSESSMENT_I18N.en;

  useEffect(() => {
    if (visible) {
      setSelections(QUESTION_DEFS.map(() => null));
    }
  }, [visible]);

  const { totalMu, calculatedLevel, allAnswered } = useMemo(() => {
    let bonus = 0;
    let answered = true;
    for (let i = 0; i < QUESTION_DEFS.length; i++) {
      const idx = selections[i];
      if (idx == null) {
        answered = false;
        continue;
      }
      bonus += QUESTION_DEFS[i].options[idx].mu;
    }
    const mu = Math.min(MAX_MU, BASE_MU + bonus);
    return {
      totalMu: mu,
      calculatedLevel: computeLevelFromMu(mu),
      allAnswered: answered,
    };
  }, [selections]);

  const selectOption = useCallback((questionIndex: number, optionIndex: number) => {
    setSelections((prev) => {
      const next = [...prev];
      next[questionIndex] = optionIndex;
      return next;
    });
  }, []);

  const handleSave = useCallback(() => {
    if (!allAnswered) return;
    onComplete?.(totalMu, calculatedLevel);
  }, [allAnswered, onComplete, totalMu, calculatedLevel]);

  const accent = isDark ? '#00d4ff' : '#0088aa';
  const cardBg = themeColors.card || (isDark ? '#1a1a24' : '#f5f5f8');
  const text = themeColors.text || (isDark ? '#fff' : '#111');
  const textMuted = themeColors.textMuted || (isDark ? '#aaa' : '#666');
  const border = themeColors.border || (isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
    >
      <View style={[styles.overlay, { backgroundColor: isDark ? 'rgba(0,0,0,0.88)' : 'rgba(0,0,0,0.5)' }]}>
        <View style={[styles.sheet, { backgroundColor: cardBg, borderColor: border, maxHeight: Math.min(height * 0.9, 720) }]}>
          <View style={[styles.header, { borderBottomColor: border }]}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.title, { color: text }]}>{t.assessmentTitle}</Text>
              <Text style={[styles.desc, { color: textMuted }]}>{t.assessmentDesc}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} style={styles.closeBtn}>
              <Ionicons name="close" size={28} color={text} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {QUESTION_DEFS.map((q, qi) => (
              <View key={q.questionKey} style={styles.block}>
                <Text style={[styles.qTitle, { color: accent }]}>
                  {qi + 1}. {t[q.questionKey]}
                </Text>
                {q.options.map((opt, oi) => {
                  const selected = selections[qi] === oi;
                  return (
                    <Pressable
                      key={opt.labelKey}
                      onPress={() => selectOption(qi, oi)}
                      style={[
                        styles.option,
                        {
                          borderColor: selected ? accent : border,
                          backgroundColor: selected
                            ? isDark
                              ? 'rgba(0, 212, 255, 0.12)'
                              : 'rgba(0, 136, 170, 0.1)'
                            : isDark
                              ? 'rgba(255,255,255,0.04)'
                              : 'rgba(0,0,0,0.03)',
                        },
                      ]}
                    >
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={22}
                        color={selected ? accent : textMuted}
                        style={{ marginRight: 10 }}
                      />
                      <Text style={[styles.optionText, { color: text }]}>{t[opt.labelKey]}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}

            <View style={[styles.preview, { borderColor: border }]}>
              <Text style={[styles.previewLabel, { color: textMuted }]}>{t.assessmentMuPreview}</Text>
              <Text style={[styles.previewValue, { color: text }]}>{totalMu}</Text>
              <Text style={[styles.previewLabel, { color: textMuted, marginTop: 8 }]}>{t.assessmentLevelPreview}</Text>
              <Text style={[styles.previewValue, { color: accent }]}>{calculatedLevel.toFixed(1)}</Text>
            </View>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: border }]}>
            <Pressable
              onPress={handleSave}
              disabled={!allAnswered}
              style={[
                styles.saveBtn,
                {
                  backgroundColor: allAnswered ? accent : isDark ? '#333' : '#ccc',
                  opacity: allAnswered ? 1 : 0.6,
                },
              ]}
            >
              <Text style={styles.saveBtnText}>{t.finishAssessment}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  closeBtn: { padding: 4 },
  title: { fontSize: 20, fontWeight: '800' },
  desc: { fontSize: 13, marginTop: 6, lineHeight: 18 },
  scroll: { flexGrow: 0 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 12 },
  block: { marginTop: 16 },
  qTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  optionText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  preview: {
    marginTop: 20,
    marginBottom: 8,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  previewLabel: { fontSize: 12, fontWeight: '600' },
  previewValue: { fontSize: 22, fontWeight: '800' },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  saveBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
});