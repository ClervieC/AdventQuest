import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { avatarEmoji, AVATARS, TITLES, titleLabel } from '../../constants/cosmetics';
import { getBadge } from '../../constants/badges';
import { useI18n } from '../../services/i18n';
import { playSfx } from '../../services/sfx';
import { useAchievementsStore, useEarnedBadges } from '../../store/achievementsStore';
import { useGameStore } from '../../store/gameStore';

interface Toast {
  id: number;
  icon: string;
  title: string;
  text: string;
}

const TOAST_MS = 3800;

/**
 * Annonces en haut de l'écran, sur toutes les pages : nouveau badge (et ce qu'il débloque), hint gagné grâce à
 * la série. Une seule à la fois, les suivantes attendent leur tour.
 */
export function AchievementToasts() {
  const insets = useSafeAreaInsets();
  const { tr, l } = useI18n();
  const username = useGameStore((state) => state.username);
  const streakRewards = useGameStore((state) => state.streakRewards);
  const { loaded, seen, load, markSeen } = useAchievementsStore();
  const earned = useEarnedBadges();
  const [queue, setQueue] = useState<Toast[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    load(username);
  }, [username, load]);

  // Nouveaux badges : annoncés une fois. À la toute première ouverture, ceux déjà obtenus sont notés sans fête.
  useEffect(() => {
    if (!loaded) return;
    if (seen === null) {
      markSeen(earned);
      return;
    }
    const fresh = earned.filter((id) => !seen.includes(id));
    if (fresh.length === 0) return;
    markSeen(fresh);
    const toasts = fresh.map((id): Toast => {
      const badge = getBadge(id)!;
      const unlocks = [
        ...AVATARS.filter((a) => a.badge === id).map((a) => avatarEmoji(a.id)),
        ...TITLES.filter((t) => t.badge === id).map((t) => `« ${l(titleLabel(t.id)!)} »`),
      ];
      return {
        id: nextId.current++,
        icon: badge.icon,
        title: tr(`Nouveau badge : ${l(badge.name)}`, `New badge: ${l(badge.name)}`),
        text: unlocks.length > 0 ? tr(`Débloqué : ${unlocks.join(' ')} (Profil)`, `Unlocked: ${unlocks.join(' ')} (Profile)`) : l(badge.description),
      };
    });
    setQueue((current) => [...current, ...toasts]);
    playSfx('fragment');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [earned, loaded, seen]);

  // Hint gagné grâce à la série
  const lastRewards = useRef(streakRewards);
  useEffect(() => {
    if (streakRewards > lastRewards.current) {
      setQueue((current) => [
        ...current,
        {
          id: nextId.current++,
          icon: '💡',
          title: tr('+1 hint grâce à ta série !', '+1 hint for your streak!'),
          text: tr('5 jours gagnés d’affilée : continue comme ça 🔥', '5 days won in a row: keep it up 🔥'),
        },
      ]);
    }
    lastRewards.current = streakRewards;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streakRewards]);

  // Une annonce à la fois
  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [current]);

  if (!current) return null;
  return (
    <View pointerEvents="none" style={[styles.host, { top: insets.top + 8 }]}>
      <Animated.View key={current.id} entering={FadeInUp.duration(250)} exiting={FadeOutUp.duration(200)} style={styles.toast}>
        <Text style={styles.icon}>{current.icon}</Text>
        <View style={styles.body}>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.text}>{current.text}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 1000,
  },
  toast: {
    width: '100%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#221647',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fbbf24',
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  icon: {
    fontSize: 30,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: '#fbbf24',
  },
  text: {
    fontSize: 12,
    color: '#e2e8f0',
  },
});
