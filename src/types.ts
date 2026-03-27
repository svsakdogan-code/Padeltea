// src/types.ts

// 1. Kullanıcı (User) Modeli
export interface UserProfile {
    uid: string;
    username: string;
    displayName?: string;
    email: string;
    photoURL?: string;
    fullName?: string;
    gender?: string;
    aiAvatarUrl?: string;
    country?: string;
    city?: string;
    padelLevel?: number;
    trueSkill?: {
      mu: number;
      sigma: number;
    };
    lastMatchTime?: number;
    expoPushToken?: string;
    settings?: {
      controller?: 'standard' | 'advanced';
      goldenPoint?: boolean;
      theme?: 'dark' | 'light';
    };
    // Gamification & Stats
    xp?: number;
    level?: number;
    totalMatches?: number;
    wins?: number;
    losses?: number;
    stats?: {
      totalMatches?: number;
      totalPlayTimeMs?: number; // Sahada geçirilen toplam süre (milisaniye)
      friendsCount?: number;
      bagelsGiven?: number; // 6-0 kazanılan set sayısı
      comebacks?: number; // 1-0 geriden gelip 2-1 kazanılan maç
      tieBreaksWon?: number;
      currentWinStreak?: number; // Mevcut galibiyet serisi
      highestWinStreak?: number; // En yüksek galibiyet serisi
    };
    achievements?: {
      id: string; // Rozet ID'si (Örn: 'kortlarin_mudavimi')
      tier: number; // Seviye (Örn: 1, 2, 3)
      unlockedAt: number; // Kazanıldığı tarih (Zaman damgası)
    }[];
    unseenAchievements?: { id: string; tier: number }[];
  }

  // 2. Maç (Match) Modeli
  export interface MatchData {
    matchId: string;
    startTime: number;
    endTime?: number | null;
    winner?: 'blue' | 'red' | null;
    processed?: boolean;
    players: {
      blue1: string | null;
      blue2: string | null;
      red1: string | null;
      red2: string | null;
    };
    // Maçın anlık skor durumu (opsiyonel/esnek bırakabiliriz şimdilik)
    score?: {
      blueSets: number;
      redSets: number;
      blueGames: number;
      redGames: number;
      bluePoints: number | string;
      redPoints: number | string;
    };
    lastUpdatedAt?: number;
    status?: 'active' | 'standby' | 'completed';
    participants?: string[];
  }