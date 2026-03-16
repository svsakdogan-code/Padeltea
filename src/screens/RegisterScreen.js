// src/screens/RegisterScreen.js
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import LanguageFlagPicker from '../components/LanguageFlagPicker';
import { useTheme, useThemeSetter, themeColors } from '../context/ThemeContext';

const i18n = {
  en: {
    title: 'Padel', subtitle: 'Create New Account', username: 'Player Name (e.g. PadelKing)',
    email: 'Email', password: 'Password (Min 6 chars)', register: 'Register',
    haveAccount: 'Already have an account?', login: 'Login', error: 'Error',
    fillFields: 'Please fill all fields.', passLength: 'Password must be at least 6 characters.', 
    regFailed: 'Registration Failed', usernameTaken: 'This username is already taken. Please choose another.' // YENİ ÇEVİRİ
  },
  es: {
    title: 'Padel', subtitle: 'Crear Nueva Cuenta', username: 'Nombre (ej. PadelKing)',
    email: 'Correo electrónico', password: 'Contraseña (Mín. 6 carac.)', register: 'Registrarse',
    haveAccount: '¿Ya tienes cuenta?', login: 'Iniciar Sesión', error: 'Error',
    fillFields: 'Por favor complete todos los campos.', passLength: 'La contraseña debe tener al menos 6 caracteres.', 
    regFailed: 'Fallo el registro', usernameTaken: 'Este nombre de usuario ya está en uso. Por favor elige otro.' // YENİ ÇEVİRİ
  },
  tr: {
    title: 'Padel', subtitle: 'Yeni Hesap Oluştur', username: 'Oyuncu Adı (Örn: PadelKing)',
    email: 'E-posta', password: 'Şifre (En az 6 karakter)', register: 'Kayıt Ol',
    haveAccount: 'Zaten hesabın var mı?', login: 'Giriş Yap', error: 'Hata',
    fillFields: 'Lütfen tüm alanları doldurun.', passLength: 'Şifre en az 6 karakter olmalıdır.', 
    regFailed: 'Kayıt Başarısız', usernameTaken: 'Bu kullanıcı adı zaten alınmış. Lütfen başka bir tane seçin.' // YENİ ÇEVİRİ
  }
};

export default function RegisterScreen({ navigation }) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [language, setLanguage] = useState('tr');

  const t = i18n[language];
  const theme = useTheme();
  const setTheme = useThemeSetter();
  const colors = themeColors[theme];

  const handleRegister = async () => {
    if (!email || !password || !username) return Alert.alert(t.error, t.fillFields);
    if (password.length < 6) return Alert.alert(t.error, t.passLength);

    setLoading(true);
    try {
      // 1. ADIM: Kullanıcı Adı Benzersizlik Kontrolü
      const usersRef = collection(db, "users");
      // Kullanıcının girdiği ad ile eşleşen bir kayıt var mı diye sorgula (Büyük/küçük harf duyarlıdır)
      const q = query(usersRef, where("username", "==", username.trim()));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        // Eğer sonuç boş değilse, bu isim alınmış demektir.
        setLoading(false);
        return Alert.alert(t.error, t.usernameTaken);
      }

      // 2. ADIM: Her şey yolundaysa Firebase Auth'a kaydet
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const user = userCredential.user;
      await updateProfile(user, { displayName: username.trim() });
      
      // 3. ADIM: Kullanıcı profilini veritabanına yaz
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        username: username.trim(),
        email: email.trim(),
        createdAt: new Date().toISOString(),
        totalMatches: 0,
        wins: 0,
        losses: 0
      });
      // Başarılı olursa App.js bizi Ana Ekrana atacaktır.
    } catch (error) {
      Alert.alert(t.regFailed, error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={[styles.langRow, { flexDirection: 'row', gap: 10, alignItems: 'center' }]}>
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

          <Pressable style={({pressed}) => [styles.button, { backgroundColor: colors.primary }, pressed && styles.buttonPressed]} onPress={handleRegister} disabled={loading}>
            {loading ? <ActivityIndicator color={theme === 'dark' ? '#000' : '#fff'} /> : <Text style={styles.buttonText}>{t.register}</Text>}
          </Pressable>

          <Pressable onPress={() => navigation.goBack()} style={{ marginTop: 20 }}>
            <Text style={[styles.linkText, { color: colors.textMuted }]}>{t.haveAccount} <Text style={[styles.linkHighlight, { color: colors.primary }]}>{t.login}</Text></Text>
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
  themeToggle: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 2 },
  formContainer: { width: '100%', maxWidth: 400, alignItems: 'center' },
  title: { fontSize: 42, fontWeight: '900', marginBottom: 5 },
  titleHighlight: {},
  subtitle: { fontSize: 16, marginBottom: 40 },
  input: { width: '100%', borderWidth: 1, padding: 14, borderRadius: 12, marginBottom: 16, fontSize: 15 },
  button: { width: '100%', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  linkText: { fontSize: 14 },
  linkHighlight: { fontWeight: 'bold' }
});