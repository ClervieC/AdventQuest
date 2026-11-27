import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BADGES, getBadge } from '../../constants/badges';
import { AVATARS, isUnlocked, TITLES } from '../../constants/cosmetics';
import { useI18n } from '../../services/i18n';
import { useEarnedBadges } from '../../store/achievementsStore';
import { useGameStore } from '../../store/gameStore';

/** Profil : tous les badges (obtenus en couleur, les autres grisés), avec leur description au toucher */
export function BadgesSection() {
  const { tr, l } = useI18n();
  const earned = useEarnedBadges();
  const [selected, setSelected] = useState<string | null>(null);
  const badge = selected ? getBadge(selected) : null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        {tr('🏅 Badges', '🏅 Badges')} <Text style={styles.count}>{earned.length} / {BADGES.length}</Text>
      </Text>
      <View style={styles.grid}>
        {BADGES.map((b) => {
          const has = earned.includes(b.id);
          return (
            <Pressable
              key={b.id}
              onPress={() => setSelected(selected === b.id ? null : b.id)}
              style={[styles.badge, has && styles.badgeEarned, selected === b.id && styles.badgeSelected]}
              accessibilityLabel={`${l(b.name)} : ${has ? tr('obtenu', 'earned') : tr('pas encore obtenu', 'not earned yet')}`}
            >
              <Text style={[styles.badgeIcon, !has && styles.locked]}>{b.icon}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.detail}>
        {badge
          ? `${badge.icon} ${l(badge.name)}${earned.includes(badge.id) ? ' ✅' : ''} — ${l(badge.description)}`
          : tr('Touche un badge pour savoir comment l’obtenir.', 'Tap a badge to see how to earn it.')}
      </Text>
    </View>
  );
}

/** Profil : choix de l'avatar et du titre affichés à côté du pseudo dans les classements */
export function LookPicker() {
  const { tr, l } = useI18n();
  const earned = useEarnedBadges();
  const avatar = useGameStore((state) => state.avatar);
  const title = useGameStore((state) => state.title);
  const setCosmetics = useGameStore((state) => state.setCosmetics);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const choose = (nextAvatar: string | null, nextTitle: string | null) => {
    setError(false);
    setCosmetics(nextAvatar, nextTitle).catch(() => setError(true));
  };
  const lockedHint = (badgeId: string | undefined) => {
    const badge = badgeId ? getBadge(badgeId) : null;
    if (badge) setHint(tr(`🔒 Débloqué par le badge « ${l(badge.name)} » : ${l(badge.description)}`, `🔒 Unlocked by the “${l(badge.name)}” badge: ${l(badge.description)}`));
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{tr('🎭 Ton look au classement', '🎭 Your leaderboard look')}</Text>

      <Text style={styles.label}>{tr('Avatar', 'Avatar')}</Text>
      <View style={styles.grid}>
        <Pressable onPress={() => choose(null, title)} style={[styles.avatar, avatar === null && styles.choiceOn]}>
          <Text style={styles.none}>{tr('aucun', 'none')}</Text>
        </Pressable>
        {AVATARS.map((a) => {
          const open = isUnlocked(a, earned);
          return (
            <Pressable
              key={a.id}
              onPress={() => (open ? choose(a.id, title) : lockedHint(a.badge))}
              style={[styles.avatar, avatar === a.id && styles.choiceOn]}
              accessibilityLabel={open ? a.emoji : tr('Avatar verrouillé', 'Locked avatar')}
            >
              <Text style={[styles.avatarEmoji, !open && styles.locked]}>{a.emoji}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>{tr('Titre', 'Title')}</Text>
      <View style={styles.chips}>
        <Pressable onPress={() => choose(avatar, null)} style={[styles.chip, title === null && styles.choiceOn]}>
          <Text style={styles.chipText}>{tr('aucun', 'none')}</Text>
        </Pressable>
        {TITLES.map((t) => {
          const open = isUnlocked(t, earned);
          return (
            <Pressable
              key={t.id}
              onPress={() => (open ? choose(avatar, t.id) : lockedHint(t.badge))}
              style={[styles.chip, title === t.id && styles.choiceOn, !open && styles.chipLocked]}
            >
              <Text style={[styles.chipText, title === t.id && styles.chipTextOn, !open && styles.chipTextLocked]}>
                {open ? '' : '🔒 '}
                {l(t.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {hint && <Text style={styles.detail}>{hint}</Text>}
      {error && <Text style={styles.error}>{tr('Enregistrement impossible, réessaie plus tard.', 'Couldn’t save, try again later.')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    marginTop: 20,
    backgroundColor: '#16233a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2c4262',
    padding: 14,
    gap: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  count: {
    fontSize: 13,
    color: '#fbbf24',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b7c8da',
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0c1521',
    borderWidth: 1,
    borderColor: '#2c4262',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeEarned: {
    backgroundColor: '#2a2208',
    borderColor: '#fbbf24',
  },
  badgeSelected: {
    borderWidth: 2,
    borderColor: '#a78bfa',
  },
  badgeIcon: {
    fontSize: 22,
  },
  locked: {
    opacity: 0.25,
  },
  detail: {
    fontSize: 12,
    lineHeight: 17,
    color: '#dbe6f1',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#0c1521',
    borderWidth: 1,
    borderColor: '#2c4262',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: {
    fontSize: 22,
  },
  none: {
    fontSize: 10,
    color: '#8ea6c0',
  },
  choiceOn: {
    borderWidth: 2,
    borderColor: '#fbbf24',
    backgroundColor: '#2a2208',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#3a5a82',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  chipLocked: {
    borderStyle: 'dashed',
  },
  chipText: {
    fontSize: 12,
    color: '#b7c8da',
  },
  chipTextOn: {
    color: '#fbbf24',
    fontWeight: '700',
  },
  chipTextLocked: {
    color: '#5f7690',
  },
  error: {
    fontSize: 12,
    color: '#f87171',
  },
});
