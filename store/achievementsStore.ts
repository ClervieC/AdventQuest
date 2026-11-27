import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { AchievementFlag, BadgeId, earnedBadges } from '../constants/badges';
import { useGameStore } from './gameStore';

// Badges, par joueur et sur l'appareil :
// - les actions qui ne se lisent pas dans la progression (jouer après minuit, défier un ami...) ;
// - les badges déjà annoncés, pour n'afficher « Nouveau badge ! » qu'une fois.

const keyFor = (username: string | null) => `adventquest.achievements.v1.${username ?? 'anonyme'}`;

interface AchievementsStore {
  username: string | null;
  loaded: boolean;
  flags: Partial<Record<AchievementFlag, boolean>>;
  seen: string[] | null; // null = première ouverture : les badges déjà obtenus sont notés sans fête
  load: (username: string | null) => Promise<void>;
  setFlag: (flag: AchievementFlag) => void;
  markSeen: (ids: string[]) => void;
}

export const useAchievementsStore = create<AchievementsStore>((set, get) => {
  const save = () => {
    const { username, flags, seen } = get();
    AsyncStorage.setItem(keyFor(username), JSON.stringify({ flags, seen })).catch(() => {});
  };

  return {
    username: null,
    loaded: false,
    flags: {},
    seen: null,

    load: async (username) => {
      if (get().loaded && get().username === username) return;
      let saved: { flags?: AchievementsStore['flags']; seen?: string[] } = {};
      try {
        const raw = await AsyncStorage.getItem(keyFor(username));
        saved = raw ? JSON.parse(raw) : {};
      } catch {
        // stockage indisponible : on repart de zéro
      }
      set({ username, loaded: true, flags: saved.flags ?? {}, seen: saved.seen ?? null });
    },

    setFlag: (flag) => {
      if (get().flags[flag]) return;
      set({ flags: { ...get().flags, [flag]: true } });
      save();
    },

    markSeen: (ids) => {
      const seen = new Set(get().seen ?? []);
      ids.forEach((id) => seen.add(id));
      set({ seen: [...seen] });
      save();
    },
  };
});

/** Badges obtenus par le joueur (progression + actions mémorisées) */
export function useEarnedBadges(): BadgeId[] {
  const days = useGameStore((state) => state.days);
  const currentDay = useGameStore((state) => state.currentDay);
  const flags = useAchievementsStore((state) => state.flags);
  return useMemo(() => earnedBadges({ days, currentDay, flags }), [days, currentDay, flags]);
}
