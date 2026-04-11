// src/screens/LoginScreen.tsx — Stitch "Padeltea Login Screen" (HTML reference), portrait + landscape
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Switch,
  StatusBar,
  Dimensions,
  Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signInWithEmailAndPassword } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '../services/firebase';
import * as ScreenOrientation from 'expo-screen-orientation';
import LanguageFlagPicker, { LanguageCode } from '../components/LanguageFlagPicker';
// @ts-ignore
import { useTheme, useThemeSetter } from '../context/ThemeContext';

/** Colors from Stitch HTML (dark neon). */
const STITCH = {
  cyan: '#00ffff',
  cyanDeep: '#00bfff',
  lime: '#a3ff00',
  buttonText: '#002233',
  gradDark: ['#1a0f2e', '#0d1b2a', '#0f2e3f'] as const,
  gradLight: ['#e8f4fc', '#dceefa', '#cfe8f5'] as const,
  placeholder: '#a0aec0',
  slateLine: '#475569',
};

const i18n = {
  en: {
    socialTagline: 'Social padel scoreboard',
    email: 'Email address',
    password: 'Password',
    login: 'Login',
    noAccount: "Don't have an account? ",
    registerNow: 'Register Now',
    or: 'OR',
    guestLogin: 'Continue Offline (Guest)',
    error: 'Error',
    fillFields: 'Please enter email and password.',
    loginFailed: 'Login failed',
    invalidCreds: 'Invalid email or password.',
    rememberMe: 'Remember Me',
  },
  es: {
    socialTagline: 'Marcador social de pádel',
    email: 'Correo electrónico',
    password: 'Contraseña',
    login: 'Entrar',
    noAccount: '¿No tienes cuenta? ',
    registerNow: 'Regístrate',
    or: 'O',
    guestLogin: 'Continuar sin conexión (invitado)',
    error: 'Error',
    fillFields: 'Introduce correo y contraseña.',
    loginFailed: 'Error al iniciar sesión',
    invalidCreds: 'Correo o contraseña incorrectos.',
    rememberMe: 'Recordarme',
  },
  tr: {
    socialTagline: 'Sosyal padel skor tablosu',
    email: 'E-posta adresi',
    password: 'Şifre',
    login: 'Giriş yap',
    noAccount: 'Hesabın yok mu? ',
    registerNow: 'Kayıt ol',
    or: 'VEYA',
    guestLogin: 'Çevrimdışı devam et (misafir)',
    error: 'Hata',
    fillFields: 'E-posta ve şifre girin.',
    loginFailed: 'Giriş başarısız',
    invalidCreds: 'E-posta veya şifre hatalı.',
    rememberMe: 'Beni hatırla',
  },
};

export interface LoginScreenProps {
  navigation: any;
}

export default function LoginScreen({ navigation }: LoginScreenProps) {
  /** Screen size for orientation — not affected by keyboard (avoids layout thrash on Android). */
  const [screenDims, setScreenDims] = useState(() => Dimensions.get('screen'));
  /** Window width only — keyboard usually changes height, not width. */
  const [windowWidth, setWindowWidth] = useState(() => Dimensions.get('window').width);

  const isLandscape = screenDims.width > screenDims.height;

  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [language, setLanguage] = useState<LanguageCode>('tr');
  const [rememberMe, setRememberMe] = useState<boolean>(true);

  const t = i18n[language] || i18n.en;
  const theme = useTheme();
  const setTheme = useThemeSetter() as any;
  const isDark = theme === 'dark';

  const formColumnWidth = useMemo(() => {
    if (!isLandscape) return undefined;
    return Math.min(448, Math.max(300, Math.round(windowWidth * 0.44)));
  }, [isLandscape, windowWidth]);

  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => {});
  }, []);

  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window, screen }) => {
      setWindowWidth(window.width);
      setScreenDims(screen);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const loadSaved = async () => {
      const savedEmail = await AsyncStorage.getItem('savedEmail');
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
      const savedLang = await AsyncStorage.getItem('@padel_language') as LanguageCode;
      if (savedLang && ['en', 'es', 'tr'].includes(savedLang)) setLanguage(savedLang);
    };
    loadSaved();
  }, []);

  const handleLogin = async () => {
    if (!email || !password) return Alert.alert(t.error, t.fillFields);
    setLoading(true);
    try {
      if (rememberMe) {
        await AsyncStorage.setItem('savedEmail', email);
      } else {
        await AsyncStorage.removeItem('savedEmail');
      }
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      Alert.alert(t.loginFailed, t.invalidCreds);
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = () => {
    navigation.replace('MatchScreen');
  };

  const textPrimary = isDark ? '#ffffff' : '#0f172a';
  const textMuted = isDark ? '#e5e7eb' : '#475569';
  const textSoft = isDark ? '#d1d5db' : '#64748b';
  const glowBorder = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(5, 95, 120, 0.22)';
  /** Light mode: darker teal for links / outlines (readable on pale blue background). */
  const linkAccent = isDark ? STITCH.cyan : '#045a73';
  const iconToolBg = isDark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.55)';

  const logoRingBg = isDark ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.9)';

  const inputGlassBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.82)';

  const LogoSection = (
    <View style={[styles.logoSection, isLandscape && styles.logoSectionLandscape]}>
      <View style={styles.logoRow}>
        <View style={styles.logoGlowCluster}>
          <View style={[styles.logoNeonGlow, styles.logoNeonGlowOuter]} />
          <View style={[styles.logoNeonGlow, styles.logoNeonGlowMid]} />
          <View style={[styles.logoNeonGlow, styles.logoNeonGlowInner]} />
          <View
            style={[
              styles.logoRing,
              {
                backgroundColor: logoRingBg,
                borderColor: STITCH.lime,
              },
            ]}
          >
            <Image source={require('../../assets/icon.png')} style={styles.logoImage} resizeMode="cover" />
          </View>
        </View>
        <View style={styles.logoToolsColumn}>
          <Pressable
            onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            style={[styles.logoToolBtn, { backgroundColor: iconToolBg }]}
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Light theme' : 'Dark theme'}
          >
            <Text style={{ fontSize: 17 }}>{isDark ? '☀️' : '🌙'}</Text>
          </Pressable>
          <View style={[styles.logoToolBtn, { backgroundColor: iconToolBg }]}>
            <LanguageFlagPicker
              value={language}
              currentLang={language}
              onSelect={(lang) => {
                setLanguage(lang);
                AsyncStorage.setItem('@padel_language', lang);
              }}
              compact
              style={{ backgroundColor: 'transparent', borderWidth: 0 }}
            />
          </View>
        </View>
      </View>
      <Text style={[styles.logoTitle, { color: textPrimary }]}>PADELTEA</Text>
      <Text style={[styles.logoSubtitle, { color: textMuted }]}>{t.socialTagline}</Text>
    </View>
  );

  const FormBody = (
    <View style={[styles.formInner, { maxWidth: isLandscape ? undefined : 448, width: '100%' }]}>
      <View style={styles.inputWrap}>
        <TextInput
          style={[
            styles.input,
            {
              borderColor: glowBorder,
              color: textPrimary,
              backgroundColor: inputGlassBg,
            },
          ]}
          placeholder={t.email}
          placeholderTextColor={STITCH.placeholder}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
      </View>
      <View style={styles.inputWrap}>
        <TextInput
          style={[
            styles.input,
            {
              borderColor: glowBorder,
              color: textPrimary,
              backgroundColor: inputGlassBg,
            },
          ]}
          placeholder={t.password}
          placeholderTextColor={STITCH.placeholder}
          secureTextEntry
          autoComplete="password"
          value={password}
          onChangeText={setPassword}
        />
      </View>

      <View style={styles.rememberRow}>
        <Switch
          value={rememberMe}
          onValueChange={setRememberMe}
          trackColor={{ false: isDark ? 'rgba(255,255,255,0.15)' : '#cbd5e1', true: STITCH.cyan }}
          thumbColor={isDark ? STITCH.cyan : '#f8fafc'}
          ios_backgroundColor={isDark ? 'rgba(255,255,255,0.15)' : '#cbd5e1'}
        />
        <Text style={[styles.rememberLabel, { color: textMuted }]}>{t.rememberMe}</Text>
      </View>

      <Pressable
        onPress={handleLogin}
        disabled={loading}
        style={({ pressed }) => [styles.loginBtnOuter, { opacity: pressed ? 0.92 : 1 }]}
      >
        <LinearGradient colors={[STITCH.cyan, STITCH.cyanDeep]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.loginGradient}>
          {loading ? (
            <ActivityIndicator color={STITCH.buttonText} />
          ) : (
            <Text style={styles.loginBtnText}>{t.login}</Text>
          )}
        </LinearGradient>
      </Pressable>

      <Pressable onPress={() => navigation.navigate('RegisterScreen')} style={styles.registerBlock}>
        <Text style={[styles.registerLine, { color: textSoft }]}>
          {t.noAccount}
          <Text style={{ color: linkAccent, fontWeight: '700' }}>{t.registerNow}</Text>
        </Text>
      </Pressable>

      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: isDark ? STITCH.slateLine : '#94a3b8' }]} />
        <Text style={[styles.dividerOr, { color: linkAccent }]}>{t.or}</Text>
        <View style={[styles.dividerLine, { backgroundColor: isDark ? STITCH.slateLine : '#94a3b8' }]} />
      </View>

      <View style={styles.guestOuter}>
        <Pressable
          onPress={handleGuestLogin}
          style={({ pressed }) => [
            styles.guestBtn,
            {
              borderColor: linkAccent,
              backgroundColor: pressed ? (isDark ? 'rgba(0,255,255,0.08)' : 'rgba(4,90,115,0.1)') : 'transparent',
            },
          ]}
        >
          <Text style={[styles.guestBtnText, { color: linkAccent }]}>{t.guestLogin}</Text>
        </Pressable>
      </View>
    </View>
  );

  const Blobs = (
    <>
      <View
        pointerEvents="none"
        style={[
          styles.blob,
          {
            backgroundColor: isDark ? 'rgba(192,38,211,0.22)' : 'rgba(192,38,211,0.12)',
            top: '18%',
            left: -80,
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.blob,
          {
            backgroundColor: isDark ? 'rgba(6,182,212,0.2)' : 'rgba(6,182,212,0.15)',
            bottom: -60,
            right: -70,
            width: 300,
            height: 300,
            borderRadius: 150,
          },
        ]}
      />
    </>
  );

  const scrollCommon = {
    showsVerticalScrollIndicator: false as const,
    keyboardShouldPersistTaps: 'handled' as const,
    keyboardDismissMode: 'on-drag' as const,
  };

  const mainContent = isLandscape ? (
    <View style={styles.landscapeRow}>
      <View style={styles.heroColumn}>
        <View style={styles.landLogoCenter}>{LogoSection}</View>
      </View>
      <ScrollView
        style={[styles.landFormScroll, { width: formColumnWidth ?? 400 }]}
        contentContainerStyle={styles.landFormContent}
        {...scrollCommon}
      >
        {FormBody}
      </ScrollView>
    </View>
  ) : (
    <ScrollView contentContainerStyle={styles.scrollPortrait} {...scrollCommon}>
      <View style={styles.portraitMain}>
        {LogoSection}
        {FormBody}
      </View>
    </ScrollView>
  );

  const keyboardWrapper =
    Platform.OS === 'ios' ? (
      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={8}>
        {mainContent}
      </KeyboardAvoidingView>
    ) : (
      <View style={styles.flex}>{mainContent}</View>
    );

  return (
    <View style={styles.root}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <LinearGradient
        colors={isDark ? [...STITCH.gradDark] : [...STITCH.gradLight]}
        start={{ x: 0.15, y: 0.4 }}
        end={{ x: 0.85, y: 0.6 }}
        style={StyleSheet.absoluteFill}
      />
      {Blobs}

      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        {keyboardWrapper}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0d1b2a' },
  flex: { flex: 1 },
  safe: { flex: 1 },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    width: '100%',
  },
  logoToolsColumn: {
    justifyContent: 'center',
    gap: 10,
  },
  logoToolBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  blob: {
    position: 'absolute',
    width: 256,
    height: 256,
    borderRadius: 128,
    zIndex: 0,
  },
  landscapeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingTop: 16,
  },
  heroColumn: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 20,
    paddingRight: 8,
  },
  landLogoCenter: { alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  landFormScroll: { flexShrink: 0 },
  landFormContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingRight: 24,
    paddingLeft: 12,
    paddingVertical: 16,
  },
  scrollPortrait: {
    flexGrow: 1,
    paddingTop: 8,
    paddingBottom: 32,
  },
  portraitMain: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  logoSection: {
    alignItems: 'center',
    width: '100%',
    marginBottom: 32,
    marginTop: 8,
  },
  logoSectionLandscape: {
    marginBottom: 0,
    marginTop: 0,
  },
  logoGlowCluster: {
    width: 168,
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 0,
  },
  logoNeonGlow: {
    position: 'absolute',
  },
  logoNeonGlowOuter: {
    width: 164,
    height: 164,
    borderRadius: 82,
    top: 2,
    left: 2,
    backgroundColor: 'rgba(0, 210, 255, 0.11)',
  },
  logoNeonGlowMid: {
    width: 136,
    height: 136,
    borderRadius: 68,
    top: 16,
    left: 16,
    backgroundColor: 'rgba(0, 214, 255, 0.18)',
  },
  logoNeonGlowInner: {
    width: 112,
    height: 112,
    borderRadius: 56,
    top: 28,
    left: 28,
    backgroundColor: 'rgba(0, 230, 255, 0.22)',
  },
  logoRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: { width: 88, height: 88, borderRadius: 44 },
  logoTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
    marginTop: 18,
  },
  logoSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    marginTop: 6,
    textAlign: 'center',
  },
  formInner: {
    width: '100%',
    alignItems: 'stretch',
  },
  inputWrap: {
    marginBottom: 16,
  },
  input: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 14,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
    marginTop: 8,
    alignSelf: 'center',
  },
  rememberLabel: { fontSize: 13 },
  loginBtnOuter: {
    borderRadius: 9999,
    overflow: 'hidden',
    marginTop: 14,
    alignSelf: 'stretch',
  },
  loginGradient: {
    paddingVertical: 14,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    borderRadius: 9999,
  },
  loginBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: STITCH.buttonText,
  },
  registerBlock: { marginTop: 20, alignItems: 'center' },
  registerLine: { fontSize: 13, textAlign: 'center' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 26,
    width: '100%',
  },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth },
  dividerOr: {
    marginHorizontal: 16,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  guestOuter: { width: '100%' },
  guestBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  guestBtnText: { fontSize: 14, fontWeight: '600' },
});
