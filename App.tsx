// App.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { onAuthStateChanged, User } from 'firebase/auth'; // TS için User tipini ekledik
import { auth } from './src/services/firebase';
import { preventAutoHideAsync, hideAsync } from 'expo-splash-screen';
import { createAudioPlayer } from 'expo-audio';
import {
  disposeAudioPlayer,
  playSoundEffect,
  setMatchPlaybackAudioMode,
  type ManagedAudioPlayer,
} from './src/utils/expoAudioHelpers';

// Ekranlar ve Bileşenler
import { ThemeProvider } from './src/context/ThemeContext';
import { SportModeProvider } from './src/context/SportModeContext';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import LobbyScreen from './src/screens/LobbyScreen';
import MatchScreen from './src/screens/MatchScreen';
import PastMatchDetailsScreen from './src/screens/PastMatchDetailsScreen';
import AnimatedSplash from './src/components/AnimatedSplash';

/** Geçici: giriş splash animasyonu ve splash-intro sesi kapalı — doğrudan login / lobby. */
const SKIP_ENTRY_SPLASH = true;

// Firebase yüklenene kadar native beyaz ekranı tut
preventAutoHideAsync().catch(() => {});

// İleride detaylı sayfa kuralları (RootStackParamList) yazana kadar esnek bırakıyoruz
const Stack = createNativeStackNavigator<any>();

export default function App() {
  // State tiplerini kesinleştiriyoruz
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isSplashAnimationDone, setIsSplashAnimationDone] = useState<boolean>(SKIP_ENTRY_SPLASH);

  const introSoundRef = useRef<ManagedAudioPlayer | null>(null);

  const stopIntroMusic = useCallback(() => {
    disposeAudioPlayer(introSoundRef.current);
    introSoundRef.current = null;
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const prepare = async () => {
      try {
        await setMatchPlaybackAudioMode({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          duckOthers: true,
        });
        if (isCancelled || SKIP_ENTRY_SPLASH) return;
        const player = createAudioPlayer(require('./assets/splash-intro.mp3'), {
          keepAudioSessionActive: true,
        });
        introSoundRef.current = player;
        player.play();
      } catch (error) {
        console.log('Ses yükleme hatası:', error);
      }
    };
    void prepare();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!isCancelled) {
        setUser(currentUser);
        setIsAuthReady(true);
      }
    });

    return () => {
      isCancelled = true;
      stopIntroMusic();
      unsubscribe();
    };
  }, [stopIntroMusic]);

  useEffect(() => {
    if (!SKIP_ENTRY_SPLASH) return;
    hideAsync().catch(() => {});
  }, []);

  const handleSplashFinish = useCallback(async () => {
    stopIntroMusic();
    setIsSplashAnimationDone(true);
    try {
      await hideAsync();
    } catch (e) {}
  }, [stopIntroMusic]);

  const playHitSound = useCallback(() => {
    playSoundEffect(require('./assets/hit.wav'), (error) => {
      console.log('Hit sesi çalınamadı:', error);
    });
  }, []);

  if (!SKIP_ENTRY_SPLASH && !isSplashAnimationDone) {
    return <AnimatedSplash onAnimationFinish={handleSplashFinish} onHit={playHitSound} />;
  }

  // 2. ANİMASYON BİTİP KİMLİK DOĞRULANDIYSA UYGULAMAYA GİR
  if (isAuthReady && isSplashAnimationDone) {
    return (
      <>
        <StatusBar hidden />
        <ThemeProvider>
          <SportModeProvider>
          <NavigationContainer>
            <Stack.Navigator id="root-stack" key={user ? 'auth' : 'guest'} initialRouteName={user ? 'LobbyScreen' : 'LoginScreen'} screenOptions={{ headerShown: false }}>
              {user ? (
                <>
                  <Stack.Screen name="LobbyScreen" component={LobbyScreen} />
                  <Stack.Screen name="MatchScreen" component={MatchScreen} />
                  <Stack.Screen name="PastMatchDetails" component={PastMatchDetailsScreen} />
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
          </SportModeProvider>
        </ThemeProvider>
      </>
    );
  }

  return null;
}