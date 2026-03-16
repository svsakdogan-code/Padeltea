// App.js (Proje Ana Dizini)
import React, { useState, useEffect } from 'react';
import { StatusBar, Platform } from 'react-native'; // Platform eklendi
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './src/services/firebase';
import * as SplashScreen from 'expo-splash-screen';
import { Audio } from 'expo-av';
import Constants from 'expo-constants';

// Ekranlar ve Bileşenler
import { ThemeProvider } from './src/context/ThemeContext';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import LobbyScreen from './src/screens/LobbyScreen';
import MatchScreen from './src/screens/MatchScreen';
import AnimatedSplash from './src/components/AnimatedSplash';

// Firebase yüklenene kadar native beyaz ekranı tut
SplashScreen.preventAutoHideAsync();

const Stack = createNativeStackNavigator();

export default function App() {
  const [user, setUser] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isSplashAnimationDone, setIsSplashAnimationDone] = useState(false);

  // 1. AÇILIŞ MÜZİĞİNİ SADECE UYGULAMA İLK AÇILDIĞINDA ÇAL
  useEffect(() => {
    let introSound;
    async function playIntro() {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true, staysActiveInBackground: false,
          shouldDuckAndroid: true, playThroughEarpieceAndroid: false,
        });
        const { sound } = await Audio.Sound.createAsync(require('./assets/intro.mp3'));
        introSound = sound;
        await sound.playAsync();
      } catch (e) {
        console.warn("Müzik çalma hatası:", e);
      }
    }
    playIntro();

    return () => { if (introSound) introSound.unloadAsync(); };
  }, []);

  // 2. FİREBASE KİMLİK KONTROLÜ
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
      await SplashScreen.hideAsync(); // Kimlik hazır olunca Native logoyu gizle, bizim animasyon başlasın
    });

    const timer = setTimeout(async () => {
      setIsAuthReady(true);
      await SplashScreen.hideAsync();
    }, 5000);

    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  // Vuruş Sesi (Splash için)
  const playHitSound = async () => {
    try {
      const { sound } = await Audio.Sound.createAsync(require('./assets/hit.wav'));
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.didJustFinish) sound.unloadAsync();
      });
    } catch (error) {
      console.log("Hit sesi çalınamadı:", error);
    }
  };

  // 3. EĞER ANİMASYON BİTMEDİYSE, SADECE ONU GÖSTER
  if (!isSplashAnimationDone) {
    return (
      <AnimatedSplash 
        onAnimationFinish={() => setIsSplashAnimationDone(true)} 
        onHit={playHitSound} 
      />
    );
  }

  // 4. ANİMASYON BİTİP KİMLİK DOĞRULANDIYSA UYGULAMAYA GİR
  if (isAuthReady && isSplashAnimationDone) {
    return (
      <>
        <StatusBar hidden />
        <ThemeProvider>
          <NavigationContainer>
            <Stack.Navigator key={user ? 'auth' : 'guest'} initialRouteName={user ? 'LobbyScreen' : 'LoginScreen'} screenOptions={{ headerShown: false }}>
            {user ? (
            <>
              <Stack.Screen name="LobbyScreen" component={LobbyScreen} />
              <Stack.Screen name="MatchScreen" component={MatchScreen} />
            </>
          ) : (
            <>
              <Stack.Screen name="LoginScreen" component={LoginScreen} />
              <Stack.Screen name="RegisterScreen" component={RegisterScreen} />
              <Stack.Screen name="MatchScreen" component={MatchScreen} />
            </>
          )}
            </Stack.Navigator>
          </NavigationContainer>
        </ThemeProvider>
      </>
    );
  }

  return null;
}

// Netlify/Web Build hatasını önlemek için Platform.OS kontrolü eklendi
const isExpoGo = Constants.default?.executionEnvironment === 'storeClient' || Constants.default?.appOwnership === 'expo';
if (!isExpoGo && Platform.OS !== 'web') {
  try {
    const TrackPlayer = require('react-native-track-player').default;
    TrackPlayer.registerPlaybackService(() => require('./src/services/trackPlayerService'));
  } catch (error) {
    console.log('TrackPlayer servisi kaydedilemedi', error);
  }
}