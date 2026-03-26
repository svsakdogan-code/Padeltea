// src/screens/LoginScreen.tsx
import React, { useState, useEffect } from 'react';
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
  StatusBar 
} from 'react-native';
import { signInWithEmailAndPassword } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '../services/firebase';
import * as ScreenOrientation from 'expo-screen-orientation';
import LanguageFlagPicker, { LanguageCode } from '../components/LanguageFlagPicker';
// @ts-ignore
import { useTheme, useThemeSetter, themeColors } from '../context/ThemeContext';

const i18n = {
  en: {
    title: 'Padel', subtitle: 'Welcome to the Tournament', email: 'Email', password: 'Password',
    login: 'Login', noAccount: "Don't have an account?", registerNow: 'Register Now',
    or: 'OR', guestLogin: 'Continue Offline (Guest)', error: 'Error',
    fillFields: 'Please enter email and password.', loginFailed: 'Login Failed', invalidCreds: 'Invalid email or password.', rememberMe: 'Remember Me'
  },
  es: {
    title: 'Padel', subtitle: 'Bienvenido al Torneo', email: 'Correo electrónico', password: 'Contraseña',
    login: 'Iniciar Sesión', noAccount: '¿No tienes cuenta?', registerNow: 'Regístrate Ahora',
    or: 'O', guestLogin: 'Continuar sin conexión (Invitado)', error: 'Error',
    fillFields: 'Por favor ingrese correo y contraseña.', loginFailed: 'Error', invalidCreds: 'Correo o contraseña inválidos.', rememberMe: 'Recordarme'
  },
  tr: {
    title: 'Padel', subtitle: 'Turnuvaya Hoş Geldiniz', email: 'E-posta', password: 'Şifre',
    login: 'Giriş Yap', noAccount: 'Hesabın yok mu?', registerNow: 'Hemen Kayıt Ol',
    or: 'VEYA', guestLogin: 'Çevrimdışı Devam Et (Misafir)', error: 'Hata',
    fillFields: 'Lütfen e-posta ve şifrenizi girin.', loginFailed: 'Giriş Başarısız', invalidCreds: 'E-posta veya şifre hatalı.', rememberMe: 'Beni Hatırla'
  }
};

export interface LoginScreenProps {
  navigation: any; // React Navigation tipi gelene kadar any
}

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [language, setLanguage] = useState<LanguageCode>('tr'); 
  const [rememberMe, setRememberMe] = useState<boolean>(true);

  const t = i18n[language] || i18n.en;
  const theme = useTheme();
  const setTheme = useThemeSetter() as any;
  const colors = themeColors[theme] || themeColors.dark;

  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => {});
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
    } catch (error) {
      Alert.alert(t.loginFailed, t.invalidCreds);
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = () => {
    navigation.replace('MatchScreen');
  };

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar hidden />
      <View style={styles.langRow}>
        <Pressable onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')} style={[styles.themeToggle, { borderColor: colors.border }]}>
          <Text style={{ fontSize: 20 }}>{theme === 'dark' ? '☀️' : '🌙'}</Text>
        </Pressable>
        <LanguageFlagPicker
          value={language}
          currentLang={language}
          onSelect={(lang) => { setLanguage(lang); AsyncStorage.setItem('@padel_language', lang); }}
          compact
        />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.formContainer}>
          <Text style={[styles.title, { color: colors.text }]}>{t.title}<Text style={[styles.titleHighlight, { color: colors.primary }]}>TEA</Text></Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>{t.subtitle}</Text>

          <TextInput
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
            placeholder={t.email}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
            placeholder={t.password}
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <View style={styles.rememberRow}>
            <Switch 
              value={rememberMe} 
              onValueChange={setRememberMe} 
              trackColor={{ false: colors.border, true: colors.primary }} 
              thumbColor={theme === 'dark' ? '#ffffff' : '#f0f0f0'} 
            />
            <Text style={[styles.rememberText, { color: colors.textMuted }]}>{t.rememberMe}</Text>
          </View>

          <Pressable style={({pressed}) => [styles.button, { backgroundColor: colors.primary }, pressed && styles.buttonPressed]} onPress={handleLogin} disabled={loading}>
            {loading ? <ActivityIndicator color={theme === 'dark' ? '#000' : '#fff'} /> : <Text style={styles.buttonText}>{t.login}</Text>}
          </Pressable>

          <Pressable onPress={() => navigation.navigate('RegisterScreen')} style={{ marginTop: 20 }}>
            <Text style={[styles.linkText, { color: colors.textMuted }]}>{t.noAccount} <Text style={[styles.linkHighlight, { color: colors.primary }]}>{t.registerNow}</Text></Text>
          </Pressable>

          <View style={styles.dividerContainer}>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
            <Text style={[styles.orText, { color: colors.textMuted }]}>{t.or}</Text>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
          </View>

          <Pressable style={({pressed}) => [styles.guestButton, { borderColor: colors.border }, pressed && styles.buttonPressed]} onPress={handleGuestLogin}>
            <Text style={[styles.guestButtonText, { color: colors.text }]}>{t.guestLogin}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 12, paddingBottom: 40, paddingHorizontal: 20 },
  langRow: { position: 'absolute', top: 8, right: 20, flexDirection: 'row', gap: 10, alignItems: 'center', zIndex: 100 },
  themeToggle: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 2 },
  formContainer: { width: '100%', maxWidth: 400, alignItems: 'center' },
  title: { fontSize: 42, fontWeight: '900', color: '#fff', marginBottom: 5 },
  titleHighlight: { color: '#00d4ff' },
  subtitle: { fontSize: 16, color: '#888', marginBottom: 40 },
  input: { width: '100%', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', color: '#fff', padding: 14, borderRadius: 12, marginBottom: 16, fontSize: 15 },
  rememberRow: { flexDirection: 'row', alignItems: 'center', width: '100%', marginBottom: 16 },
  rememberText: { color: '#888', marginLeft: 10, fontSize: 14 },
  button: { width: '100%', backgroundColor: '#00d4ff', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  linkText: { color: '#888', fontSize: 14 },
  linkHighlight: { color: '#00d4ff', fontWeight: 'bold' },
  dividerContainer: { flexDirection: 'row', alignItems: 'center', width: '100%', marginVertical: 30 },
  line: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
  orText: { color: '#666', marginHorizontal: 10, fontSize: 12, fontWeight: 'bold' },
  guestButton: { width: '100%', backgroundColor: 'transparent', padding: 16, borderRadius: 12, alignItems: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)' },
  guestButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' }
});