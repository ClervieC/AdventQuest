import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { avatarEmoji } from '../../constants/cosmetics';
import { rankLabel } from '../../constants/ranking';

// Podium du classement : les 3 premiers, les marches montent l'une après l'autre (3e, 2e puis 1er),
// la couronne du 1er rebondit. Le reste du classement suit en liste à partir de la 4e place.

export interface PodiumEntry {
  id: string;
  username: string;
  avatar?: string | null;
  score: number;
  rank?: number; // rang réel (ex æquo : deux 🥇 possibles) ; par défaut, la place sur le podium
  isMe?: boolean;
  action?: React.ReactNode; // bouton « Suivre » sous le pseudo
}

const STEPS = [
  { rank: 2, height: 64, color: '#94a3b8', medal: '🥈', delay: 250 },
  { rank: 1, height: 92, color: '#fbbf24', medal: '🥇', delay: 450 },
  { rank: 3, height: 48, color: '#d97706', medal: '🥉', delay: 80 },
];

export function Podium({ entries, locale }: { entries: PodiumEntry[]; locale: string }) {
  if (entries.length === 0) return null;
  return (
    <View style={styles.podium}>
      {STEPS.map((step) => {
        const entry = entries[step.rank - 1];
        return entry ? <Step key={step.rank} entry={entry} step={step} locale={locale} /> : <View key={step.rank} style={styles.column} />;
      })}
    </View>
  );
}

function Step({ entry, step, locale }: { entry: PodiumEntry; step: (typeof STEPS)[number]; locale: string }) {
  const reduceMotion = useReducedMotion();
  const grow = useSharedValue(reduceMotion ? 1 : 0);
  const crown = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    grow.value = withDelay(step.delay, withSpring(1, { damping: 12, stiffness: 120 }));
    if (step.rank === 1) {
      crown.value = withDelay(
        900,
        withRepeat(withSequence(withTiming(-6, { duration: 380, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) })), -1)
      );
    }
    return () => {
      cancelAnimation(grow);
      cancelAnimation(crown);
    };
  }, [reduceMotion, step, grow, crown]);

  const pedestal = useAnimatedStyle(() => ({ height: step.height * grow.value }));
  const crownStyle = useAnimatedStyle(() => ({ transform: [{ translateY: crown.value }, { rotate: `${crown.value * 1.5}deg` }] }));
  const emoji = avatarEmoji(entry.avatar ?? null);

  return (
    <View style={styles.column}>
      {step.rank === 1 ? <Animated.Text style={[styles.crown, crownStyle]}>👑</Animated.Text> : <View style={styles.crownSpace} />}
      <Animated.View
        entering={reduceMotion ? undefined : ZoomIn.duration(400).delay(step.delay + 250)}
        style={[styles.avatar, { borderColor: step.color }, step.rank === 1 && styles.avatarFirst, entry.isMe && styles.avatarMe]}
      >
        <Text style={[styles.avatarText, step.rank === 1 && styles.avatarTextFirst]}>{emoji ?? entry.username.charAt(0).toUpperCase()}</Text>
      </Animated.View>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(300).delay(step.delay + 350)} style={styles.info}>
        <Text style={[styles.name, entry.isMe && styles.nameMe]} numberOfLines={1}>
          {entry.username}
        </Text>
        <Text style={[styles.score, { color: step.color }]}>{entry.score.toLocaleString(locale)}</Text>
        {entry.action}
      </Animated.View>
      <Animated.View style={[styles.pedestal, { backgroundColor: step.color }, pedestal]}>
        <Text style={styles.medal}>{entry.rank ? rankLabel(entry.rank) : step.medal}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  podium: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  crown: {
    fontSize: 22,
    height: 28,
  },
  crownSpace: {
    height: 28,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3,
    backgroundColor: '#16233a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFirst: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarMe: {
    backgroundColor: '#2e1a5c',
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '800',
    color: '#fff',
  },
  avatarTextFirst: {
    fontSize: 30,
  },
  info: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 8,
    gap: 2,
    alignSelf: 'stretch',
  },
  name: {
    fontSize: 13,
    fontWeight: '700',
    color: '#e2e8f0',
    maxWidth: '100%',
  },
  nameMe: {
    color: '#c4b5fd',
  },
  score: {
    fontSize: 13,
    fontWeight: '800',
  },
  pedestal: {
    alignSelf: 'stretch',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 6,
    overflow: 'hidden',
    opacity: 0.9,
  },
  medal: {
    fontSize: 20,
  },
});
