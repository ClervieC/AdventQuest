import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGameStore } from '../../store/gameStore';

// Barre d'onglets du bas, façon Noël : sobre (icône + libellé), une étoile dorée glisse jusqu'à l'onglet actif, quelques étincelles scintillent dans la barre. L'icône touchée rebondit.
// Un point rouge sur « Calendrier » rappelle que la case du jour n'a pas encore été jouée.

type IconName = keyof typeof Ionicons.glyphMap;
const ICONS: Record<string, { on: IconName; off: IconName }> = {
  index: { on: 'calendar', off: 'calendar-outline' },
  games: { on: 'game-controller', off: 'game-controller-outline' },
  leaderboard: { on: 'trophy', off: 'trophy-outline' },
  profile: { on: 'person', off: 'person-outline' },
};

const BAR_HEIGHT = 60;
const ACTIVE = '#a78bfa';
const INACTIVE = '#8ea6c0';

// Étincelles de la barre : position (fraction de la largeur, hauteur en px), taille, décalage
const SPARKLES = [
  { x: 0.12, y: 8, size: 7, delay: 0 },
  { x: 0.37, y: 44, size: 6, delay: 900 },
  { x: 0.55, y: 10, size: 8, delay: 1800 },
  { x: 0.8, y: 42, size: 6, delay: 400 },
  { x: 0.95, y: 14, size: 7, delay: 1300 },
  { x: 0.25, y: 48, size: 5, delay: 2300 },
];

export function AnimatedTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const tabWidth = width / state.routes.length;
  const x = useSharedValue(0);

  // L'étoile glisse simplement jusqu'au nouvel onglet
  useEffect(() => {
    if (!tabWidth) return;
    const target = state.index * tabWidth;
    x.value = reduceMotion ? target : withTiming(target, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [state.index, tabWidth, reduceMotion, x]);

  const starStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // Case du jour ouverte et pas encore tentée : petit rappel sur l'onglet Calendrier
  const currentDay = useGameStore((s) => s.currentDay);
  const todayAttempts = useGameStore((s) => s.days[s.currentDay]?.attempts ?? 0);
  const todayPending = currentDay >= 1 && currentDay <= 24 && todayAttempts === 0;

  return (
    <View style={[styles.bar, { height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}>
      <View style={styles.row} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && !reduceMotion && SPARKLES.map((s, i) => <Sparkle key={i} left={s.x * width} top={s.y} size={s.size} delay={s.delay} />)}
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
          const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });
          return (
            <TabItem
              key={route.key}
              label={label}
              icons={ICONS[route.name] ?? { on: 'ellipse', off: 'ellipse-outline' }}
              focused={focused}
              dot={route.name === 'index' && todayPending}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
        {/* L'étoile, posée en haut à droite de l'icône active */}
        {tabWidth > 0 && (
          <Animated.Text pointerEvents="none" style={[styles.star, { left: tabWidth / 2 + 6 }, starStyle]}>
            ⭐
          </Animated.Text>
        )}
      </View>
    </View>
  );
}

function Sparkle({ left, top, size, delay }: { left: number; top: number; size: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 900 }), withTiming(0, { duration: 1600 })), -1));
    return () => cancelAnimation(t);
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.value * 0.55, transform: [{ scale: 0.5 + t.value * 0.6 }] }));
  return (
    <Animated.Text pointerEvents="none" style={[styles.sparkle, { left, top, fontSize: size }, style]}>
      ✦
    </Animated.Text>
  );
}

function TabItem({
  label,
  icons,
  focused,
  dot,
  onPress,
  onLongPress,
}: {
  label: string;
  icons: { on: IconName; off: IconName };
  focused: boolean;
  dot: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const bounce = useSharedValue(1);
  const pulse = useSharedValue(1);

  // Le point rouge « bat » doucement
  useEffect(() => {
    if (!dot || reduceMotion) return;
    pulse.value = withRepeat(withSequence(withTiming(1.8, { duration: 800 }), withTiming(1, { duration: 800 })), -1);
    return () => cancelAnimation(pulse);
  }, [dot, reduceMotion, pulse]);

  const handlePress = () => {
    if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!reduceMotion) bounce.value = withSequence(withTiming(0.8, { duration: 90 }), withSpring(1, { damping: 6, stiffness: 260 }));
    onPress();
  };

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  const dotStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }], opacity: 1.8 - pulse.value }));

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={onLongPress}
      style={styles.tab}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
    >
      <Animated.View style={iconStyle}>
        <Ionicons name={focused ? icons.on : icons.off} size={24} color={focused ? ACTIVE : INACTIVE} />
        {dot && (
          <View style={styles.dotWrap}>
            <Animated.View style={[styles.dotHalo, dotStyle]} />
            <View style={styles.dot} />
          </View>
        )}
      </Animated.View>
      <Animated.Text style={[styles.label, focused && styles.labelOn]} numberOfLines={1}>
        {label}
      </Animated.Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#16233a',
    borderTopWidth: 1,
    borderTopColor: '#2c4262',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingTop: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: INACTIVE,
  },
  labelOn: {
    color: ACTIVE,
    fontWeight: '700',
  },
  star: {
    position: 'absolute',
    top: 3,
    fontSize: 13,
  },
  sparkle: {
    position: 'absolute',
    color: '#fde68a',
  },
  dotWrap: {
    position: 'absolute',
    top: -3,
    left: -6,
    width: 10,
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotHalo: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(248, 113, 113, 0.5)',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#f87171',
  },
});
