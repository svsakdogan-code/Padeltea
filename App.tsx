// App.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { onAuthStateChanged, User } from 'firebase/auth'; // TS için User tipini ekledik
import { auth } from './src/services/firebase';
import { preventAutoHideAsync, hideAsync } from 'expo-splash-screen';
import { Audio } from 'expo-av';

// Ekranlar ve Bileşenler
// @ts-ignore (ThemeContext henüz js olduğu için susturucu takıyoruz)
import { ThemeProvider } from './src/context/ThemeContext';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import LobbyScreen from './src/screens/LobbyScreen';
import MatchScreen from './src/screens/MatchScreen';
import AnimatedSplash from './src/components/AnimatedSplash';

// Firebase yüklenene kadar native beyaz ekranı tut
preventAutoHideAsync().catch(() => {});

// İleride detaylı sayfa kuralları (RootStackParamList) yazana kadar esnek bırakıyoruz
const Stack = createNativeStackNavigator<any>();

export default function App() {
  // State tiplerini kesinleştiriyoruz
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isSplashAnimationDone, setIsSplashAnimationDone] = useState<boolean>(false);
  
  // Sadece ses dosyası alabileceğini belirtiyoruz
  const introSoundRef = useRef<Audio.Sound | null>(null);

  const stopIntroMusic = useCallback(async () => {
    const s = introSoundRef.current;
    introSoundRef.current = null;
    if (!s) return;
    try {
      await s.stopAsync();
    } catch (e) {}
    try {
      await s.unloadAsync();
    } catch (e) {}
  }, []);

  useEffect(() => {
    let isCancelled = false;
    
    const prepare = async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(require('./assets/splash-intro.mp3'));
        if (!isCancelled) {
          introSoundRef.current = sound;
          await sound.playAsync();
        }
      } catch (error) {
        console.log("Ses yükleme hatası:", error);
      }
    };
    prepare();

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

  const handleSplashFinish = useCallback(async () => {
    await stopIntroMusic();
    setIsSplashAnimationDone(true);
    try {
      await hideAsync();
    } catch (e) {}
  }, [stopIntroMusic]);

  const playHitSound = async () => {
    try {
      const { sound } = await Audio.Sound.createAsync(require('./assets/hit.wav'));
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate((status: any) => {
        if (status.didJustFinish) sound.unloadAsync();
      });
    } catch (error) {
      console.log("Hit sesi çalınamadı:", error);
    }
  };

  // 1. EĞER ANİMASYON BİTMEDİYSE, SADECE ONU GÖSTER
  if (!isSplashAnimationDone) {
    return (
      <AnimatedSplash 
        onAnimationFinish={handleSplashFinish} 
        onHit={playHitSound} 
      />
    );
  }

  // 2. ANİMASYON BİTİP KİMLİK DOĞRULANDIYSA UYGULAMAYA GİR
  if (isAuthReady && isSplashAnimationDone) {
    return (
      <>
        <StatusBar hidden />
        <ThemeProvider>
          <NavigationContainer>
            <Stack.Navigator id="root-stack" key={user ? 'auth' : 'guest'} initialRouteName={user ? 'LobbyScreen' : 'LoginScreen'} screenOptions={{ headerShown: false }}>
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