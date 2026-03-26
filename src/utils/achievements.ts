// Ortak başarım tanımları — UserDetailModal, Lobby kutlama vb.
import type { UserProfile } from '../types';

export type UserData = Partial<UserProfile> & {
  totalMatches?: number;
  wins?: number;
  losses?: number;
};

export type AchievementDef = {
  id: string;
  iconName: string;
  activeColor: string;
  title: { tr: string; en: string };
  desc: { tr: string; en: string };
  reqMatches?: number;
  reqStreak?: number;
  reqBagel?: number;
};

export const ACHIEVEMENT_DEF: AchievementDef[] = [
  {
    id: 'kortlarin_mudavimi',
    iconName: 'tennisball',
    activeColor: '#00d4ff',
    title: { tr: 'Müdavim', en: 'Regular' },
    desc: { tr: '10 Maç Tamamla', en: 'Complete 10 Matches' },
    reqMatches: 10,
  },
  {
    id: 'yenilmez_armada',
    iconName: 'flame',
    activeColor: '#ff3366',
    title: { tr: 'Yenilmez', en: 'Invincible' },
    desc: { tr: '3 Maçlık Galibiyet Serisi', en: '3 Win Streak' },
    reqStreak: 3,
  },
  {
    id: 'simit_firini',
    iconName: 'trophy',
    activeColor: '#ffd700',
    title: { tr: 'Simitçi', en: 'Bagel Baker' },
    desc: { tr: 'Rakibe oyun vermeden set al', en: 'Win a set 6-0' },
    reqBagel: 1,
  },
];

export function findAchievementDefById(id: string): AchievementDef | undefined {
  return ACHIEVEMENT_DEF.find((d) => d.id === id);
}

export function achievementTitleLang(def: AchievementDef, language: string): string {
  if (language === 'tr') return def.title.tr;
  return def.title.en;
}

export function achievementDescLang(def: AchievementDef, language: string): string {
  if (language === 'tr') return def.desc.tr;
  return def.desc.en;
}

/** Kutlama modali — tier > 1 ise seviye eki */
export function celebrationAchievementTitle(def: AchievementDef, tier: number | undefined, language: string): string {
  const base = achievementTitleLang(def, language);
  const n = tier == null || Number.isNaN(Number(tier)) ? 1 : Number(tier);
  if (n <= 1) return base;
  if (language === 'tr') return `${base} (${n}. seviye)`;
  if (language === 'es') return `${base} (nivel ${n})`;
  return `${base} (Tier ${n})`;
}

export function isAchievementUnlocked(def: AchievementDef, user: UserData | UserProfile | any): boolean {
  const list = user?.achievements;
  if (Array.isArray(list) && list.some((a: { id?: string }) => a?.id === def.id)) return true;

  const s = user?.stats || {};
  const totalMatches = Number(s.totalMatches ?? user?.totalMatches) || 0;

  if (def.reqMatches != null && totalMatches >= def.reqMatches) return true;

  if (def.reqStreak != null) {
    const streak = Math.max(Number(s.highestWinStreak) || 0, Number(s.currentWinStreak) || 0);
    if (streak >= def.reqStreak) return true;
  }

  if (def.reqBagel != null && (Number(s.bagelsGiven) || 0) >= def.reqBagel) return true;

  return false;
}
