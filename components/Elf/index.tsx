import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { ELF_NAME, ElfMood, homeLines, isNewZone } from '../../constants/elf';
import { getZoneForDay, ZoneId } from '../../constants/zones';
import { useI18n } from '../../services/i18n';
import { useGameStore } from '../../store/gameStore';
import { ElfCharacter } from './ElfCharacter';

export { ElfCharacter };

const CHAR_MS = 22; // vitesse d'écriture des bulles

/** Texte qui s'écrit lettre par lettre ; `skip` affiche tout d'un coup */
export function useTypewriter(text: string): { shown: number; done: boolean; skip: () => void } {
  const reduceMotion = useReducedMotion();
  const [state, setState] = useState({ text, shown: 0 });
  // Nouveau texte : on repart du début (ajusté pendant le rendu, sans effet en cascade)
  if (state.text !== text) setState({ text, shown: 0 });
  const shown = reduceMotion ? text.length : state.text === text ? state.shown : 0;

  useEffect(() => {
    if (reduceMotion || shown >= text.length) return;
    // Plusieurs lettres d'un coup sur les longs textes, pour ne pas faire attendre
    const step = Math.max(1, Math.round(text.length / 220));
    const timer = setTimeout(() => setState((s) => (s.text === text ? { text, shown: Math.min(text.length, s.shown + step) } : s)), CHAR_MS);
    return () => clearTimeout(timer);
  }, [text, shown, reduceMotion]);

  return { shown, done: shown >= text.length, skip: () => setState({ text, shown: text.length }) };
}

interface ElfSaysProps {
  text: string;
  mood?: ElfMood;
  size?: number;
  hop?: number;
  onPress?: () => void; // texte fini : toucher fait autre chose (réplique suivante...)
  footer?: string; // petite ligne sous la bulle (« Touche Grelot pour la suite »)
}

/** Grelot et sa bulle : le texte s'écrit pendant qu'il parle ; toucher termine la phrase d'un coup */
export function ElfSays({ text, mood = 'happy', size = 76, hop = 0, onPress, footer }: ElfSaysProps) {
  const { l } = useI18n();
  const { shown, done, skip } = useTypewriter(text);

  return (
    <Pressable
      onPress={() => (done ? onPress?.() : skip())}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${l(ELF_NAME)} : ${text}`}
      style={styles.row}
    >
      <ElfCharacter size={size} mood={mood} talking={!done} hop={hop} />
      <View style={styles.bubbleWrap}>
        <View style={styles.tail} />
        <View style={styles.bubble}>
          <Text style={styles.name}>{l(ELF_NAME)}</Text>
          {/* Le texte entier est déjà là (invisible) : la bulle a tout de suite sa taille finale, rien ne saute */}
          <Text style={styles.text}>
            {text.slice(0, shown)}
            <Text style={styles.hidden}>{text.slice(shown)}</Text>
          </Text>
          {footer && done && (
            <Animated.Text entering={FadeIn.duration(300)} style={styles.footer}>
              {footer}
            </Animated.Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const seenKey = (username: string | null) => `adventquest.elf.v1.${username ?? 'anonyme'}`;

/** Accueil : Grelot raconte l'histoire et dit où on en est. Le toucher passe à la réplique suivante. */
export function ElfGuide() {
  const { tr, l } = useI18n();
  const currentDay = useGameStore((state) => state.currentDay);
  const days = useGameStore((state) => state.days);
  const username = useGameStore((state) => state.username);
  const [seenZones, setSeenZones] = useState<ZoneId[] | null>(null);
  const [newZone, setNewZone] = useState(false);
  const [index, setIndex] = useState(0);
  const [hop, setHop] = useState(0);

  // Zones déjà racontées : l'arrivée dans une nouvelle zone est racontée en premier, une seule fois
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(seenKey(username))
      .then((raw) => {
        if (cancelled) return;
        const seen: ZoneId[] = raw ? JSON.parse(raw) : [];
        setSeenZones(seen);
        if (isNewZone(seen, currentDay)) {
          setNewZone(true);
          const zone = getZoneForDay(currentDay).id;
          AsyncStorage.setItem(seenKey(username), JSON.stringify([...seen, zone])).catch(() => {});
        }
      })
      .catch(() => !cancelled && setSeenZones([]));
    return () => {
      cancelled = true;
    };
  }, [username, currentDay]);

  const lines = useMemo(() => homeLines({ currentDay, days, username, newZone }), [currentDay, days, username, newZone]);
  if (seenZones === null) return <View style={styles.placeholder} />;

  const line = lines[index % lines.length];
  const next = () => {
    setIndex((i) => (i + 1) % lines.length);
    setHop((h) => h + 1);
  };

  return (
    <Animated.View entering={FadeIn.duration(500)} style={styles.guide}>
      <ElfSays
        key={index}
        text={l(line.text)}
        mood={line.mood}
        hop={hop}
        onPress={next}
        footer={lines.length > 1 ? tr(`Touche-moi pour la suite · ${(index % lines.length) + 1}/${lines.length}`, `Tap me for more · ${(index % lines.length) + 1}/${lines.length}`) : undefined}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  guide: {
    marginHorizontal: 16,
    marginBottom: 12,
  },
  placeholder: {
    height: 110,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  bubbleWrap: {
    flex: 1,
    marginBottom: 22,
  },
  tail: {
    position: 'absolute',
    left: -7,
    bottom: 16,
    width: 14,
    height: 14,
    backgroundColor: '#1d2c47',
    borderLeftWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#5b45a0',
    transform: [{ rotate: '45deg' }],
    zIndex: 1,
  },
  bubble: {
    backgroundColor: '#1d2c47',
    borderColor: '#5b45a0',
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 3,
  },
  name: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4ade80',
    letterSpacing: 0.5,
  },
  text: {
    fontSize: 13.5,
    lineHeight: 19,
    color: '#e2e8f0',
  },
  hidden: {
    color: 'transparent',
  },
  footer: {
    fontSize: 11,
    color: '#8ea6c0',
    textAlign: 'right',
    marginTop: 2,
  },
});
