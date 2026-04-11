// src/screens/RegisterScreen.tsx
import React, { useState } from 'react';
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
  ScrollView 
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import LanguageFlagPicker, { LanguageCode } from '../components/LanguageFlagPicker';
// @ts-ignore
import { useTheme, useThemeSetter } from '../context/ThemeContext';
import { useAppThemeColors } from '../theme/useAppThemeColors';

const i18n = {
  en: {
    title: 'Padel', subtitle: 'Create New Account', username: 'Player Name (e.g. PadelKing)',
    email: 'Email', password: 'Password (Min 6 chars)', register: 'Register',
    haveAccount: 'Already have an account?', login: 'Login', error: 'Error',
    fillFields: 'Please fill all fields.', passLength: 'Password must be at least 6 characters.', 
    regFailed: 'Registration Failed', usernameTaken: 'This username is already taken. Please choose another.' 
  },
  es: {
    title: 'Padel', subtitle: 'Crear Nueva Cuenta', username: 'Nombre (ej. PadelKing)',
    email: 'Correo electrónico', password: 'Contraseña (Mín. 6 carac.)', register: 'Registrarse',
    haveAccount: '¿Ya tienes cuenta?', login: 'Iniciar Sesión', error: 'Error',
    fillFields: 'Por favor complete todos los campos.', passLength: 'La contraseña debe tener al menos 6 caracteres.', 
    regFailed: 'Fallo el registro', usernameTaken: 'Este nombre de usuario ya está en uso. Por favor elige otro.' 
  },
  tr: {
    title: 'Padel', subtitle: 'Yeni Hesap Oluştur', username: 'Oyuncu Adı (Örn: PadelKing)',
    email: 'E-posta', password: 'Şifre (En az 6 karakter)', register: 'Kayıt Ol',
    haveAccount: 'Zaten hesabın var mı?', login: 'Giriş Yap', error: 'Hata',
    fillFields: 'Lütfen tüm alanları doldurun.', passLength: 'Şifre en az 6 karakter olmalıdır.', 
    regFailed: 'Kayıt Başarısız', usernameTaken: 'Bu kullanıcı adı zaten alınmış. Lütfen başka bir tane seçin.' 
  }
};

export interface RegisterScreenProps {
  navigation: any; // React Navigation tipi gelene kadar any
}

export default function RegisterScreen({ navigation }: RegisterScreenProps) {
  const [username, setUsername] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [language, setLanguage] = useState<LanguageCode>('tr');

  const t = i18n[language] || i18n.en;
  const theme = useTheme();
  const setTheme = useThemeSetter() as any;
  const colors = useAppThemeColors();

  const handleRegister = async () => {
    if (!email || !password || !username) return Alert.alert(t.error, t.fillFields);
    if (password.length < 6) return Alert.alert(t.error, t.passLength);

    setLoading(true);
    try {
      const usersRef = collection(db, "users");
      const q = query(usersRef, where("username", "==", username.trim()));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        setLoading(false);
        return Alert.alert(t.error, t.usernameTaken);
      }

      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const user = userCredential.user;
      await updateProfile(user, { displayName: username.trim() });
      
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        username: username.trim(),
        email: email.trim(),
        createdAt: new Date().toISOString(),
        totalMatches: 0,
        wins: 0,
        losses: 0,
        hasCompletedPadelAssessment: false,
        hasCompletedTennisAssessment: false,
        padelStats: {
          xp: 0,
          gamificationLevel: 1,
          matchesPlayed: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
        },
        tennisStats: {
          xp: 0,
          gamificationLevel: 1,
          matchesPlayed: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
        },
      });
      // Başarılı olursa App.js bizi Ana Ekrana atacaktır.
    } catch (error: any) {
      Alert.alert(t.regFailed, error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={[styles.langRow, { flexDirection: 'row', gap: 10, alignItems: 'center' }]}>
        <Pressable
          onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          style={[
            styles.themeToggle,
            { backgroundColor: theme === 'dark' ? 'rgba(0,0,0,0.38)' : 'rgba(255,255,255,0.75)' },
          ]}
        >
          <Text style={{ fontSize: 19 }}>{theme === 'dark' ? '☀️' : '🌙'}</Text>
        </Pressable>
        <LanguageFlagPicker
          value={language}
          currentLang={language}
          onSelect={(lang) => {
            setLanguage(lang);
            AsyncStorage.setItem('@padel_language', lang);
          }}
          compact
          style={{
            borderWidth: 0,
            backgroundColor: theme === 'dark' ? 'rgba(0,0,0,0.38)' : 'rgba(255,255,255,0.75)',
          }}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.formContainer}>
          <Text style={[styles.title, { color: colors.text }]}>
            {t.title}
            <Text style={{ color: colors.primary }}>TEA</Text>
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>{t.subtitle}</Text>

          <TextInput
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
            placeholder={t.username}
            placeholderTextColor={colors.textMuted}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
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

          <Pressable
            style={({ pressed }) => [styles.button, { backgroundColor: colors.primary }, pressed && styles.buttonPressed]}
            onPress={handleRegister}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={theme === 'dark' ? '#000' : '#fff'} />
            ) : (
              <Text style={[styles.buttonText, { color: theme === 'dark' ? '#000' : '#fff' }]}>{t.register}</Text>
            )}
          </Pressable>

          <Pressable onPress={() => navigation.goBack()} style={{ marginTop: 20 }}>
            <Text style={[styles.linkText, { color: colors.textMuted }]}>
              {t.haveAccount}{' '}
              <Text style={[styles.linkHighlight, { color: colors.primary }]}>{t.login}</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20 },
  langRow: { position: 'absolute', top: 20, right: 20, zIndex: 100 },
  themeToggle: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 0,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formContainer: { width: '100%', maxWidth: 400, alignItems: 'center' },
  title: { fontSize: 36, fontWeight: '900', marginBottom: 5 },
  subtitle: { fontSize: 14, marginBottom: 36 },
  input: { width: '100%', borderWidth: 1, padding: 12, borderRadius: 12, marginBottom: 14, fontSize: 14 },
  button: { width: '100%', padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { fontSize: 15, fontWeight: '800', letterSpacing: 1 },
  linkText: { fontSize: 13 },
  linkHighlight: { fontWeight: 'bold' }
});