// src/services/firebase.js
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import { getStorage } from "firebase/storage";
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyAOcqgXBZ1Oakg-dEiMHVuu0hx5lILRZeg",
  authDomain: "padeltea.firebaseapp.com",
  projectId: "padeltea",
  storageBucket: "padeltea.firebasestorage.app",
  messagingSenderId: "600309444724",
  appId: "1:600309444724:web:95715a6fa18848f02d2121"
};

// Uygulamayı başlat (Eğer zaten başlatılmışsa var olanı kullan)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Auth'u güvenli bir şekilde başlat
let auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage)
  });
} catch (e) {
  auth = getAuth(app); 
}

const db = getFirestore(app);
const rtdb = getDatabase(app);
const storage = getStorage(app);

export { app, auth, db, rtdb, storage };