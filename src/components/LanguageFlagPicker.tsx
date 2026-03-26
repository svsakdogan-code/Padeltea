// components/LanguageFlagPicker.tsx
import React, { useState } from 'react';
import { View, Text, Pressable, Modal, StyleSheet, StyleProp, ViewStyle } from 'react-native';
// Not: ThemeContext henüz TS'ye geçmediği için şimdilik olduğu gibi bırakıyoruz
import { useTheme, themeColors } from '../context/ThemeContext';

// 1. İzin verilen dillerin kesin listesi (Literal Type)
export type LanguageCode = 'en' | 'es' | 'tr';

// 2. Dil objesinin iskeleti
export interface LanguageOption {
  code: LanguageCode;
  flag: string;
  labelEn: string;
  labelEs: string;
  labelTr: string;
}

// 3. Bileşenin dışarıdan alacağı özellikler (Props)
export interface LanguageFlagPickerProps {
  value: LanguageCode;
  onSelect: (code: LanguageCode) => void;
  currentLang?: LanguageCode;
  compact?: boolean;
  style?: StyleProp<ViewStyle>; // React Native'in kendi stil tipini kullanıyoruz
}

const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', flag: '🇬🇧', labelEn: 'English', labelEs: 'English', labelTr: 'English' },
  { code: 'es', flag: '🇪🇸', labelEn: 'Español', labelEs: 'Español', labelTr: 'Español' },
  { code: 'tr', flag: '🇹🇷', labelEn: 'Türkçe', labelEs: 'Türkçe', labelTr: 'Türkçe' },
];

function getLabel(opt: LanguageOption, currentLang: LanguageCode): string {
  if (currentLang === 'tr') return opt.labelTr;
  if (currentLang === 'es') return opt.labelEs;
  return opt.labelEn;
}

export default function LanguageFlagPicker({ 
  value, 
  onSelect, 
  currentLang = value, 
  compact = false, 
  style 
}: LanguageFlagPickerProps) {
  const [open, setOpen] = useState<boolean>(false);
  
  // themeColors ve useTheme henüz any (TS'ye geçmediği için)
  const theme = useTheme();
  const colors = themeColors[theme as keyof typeof themeColors] || themeColors.dark; 
  
  const current = LANGUAGE_OPTIONS.find((o) => o.code === value) || LANGUAGE_OPTIONS[0];

  return (
    <>
      <Pressable
        style={[
          styles.trigger,
          compact && styles.triggerCompact,
          { backgroundColor: colors.card, borderColor: colors.border },
          style,
        ]}
        onPress={() => setOpen(true)}
      >
        <Text style={styles.flag}>{current.flag}</Text>
        {!compact && (
          <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
            {getLabel(current, currentLang)}
          </Text>
        )}
      </Pressable>
      <Modal visible={open} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setOpen(false)}>
          <View style={[styles.dropdown, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {LANGUAGE_OPTIONS.map((opt) => (
              <Pressable
                key={opt.code}
                style={[
                  styles.option, 
                  value === opt.code && [styles.optionSelected, { backgroundColor: colors.primary + '26', borderLeftColor: colors.primary }]
                ]}
                onPress={() => {
                  onSelect(opt.code);
                  setOpen(false);
                }}
              >
                <Text style={styles.optionFlag}>{opt.flag}</Text>
                <Text style={[
                  styles.optionLabel, 
                  { color: colors.textMuted }, 
                  value === opt.code && { color: colors.primary, fontWeight: '700' }
                ]}>
                  {getLabel(opt, currentLang)}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 2,
    minWidth: 100,
  },
  triggerCompact: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    minWidth: 48,
    justifyContent: 'center',
  },
  flag: { fontSize: 20 },
  label: { fontSize: 14, fontWeight: '600', maxWidth: 90 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dropdown: {
    borderRadius: 16,
    borderWidth: 1,
    minWidth: 200,
    overflow: 'hidden',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  optionSelected: {
    borderLeftWidth: 3,
  },
  optionFlag: { fontSize: 24 },
  optionLabel: { fontSize: 16, fontWeight: '500' },
});

export { LANGUAGE_OPTIONS, getLabel };