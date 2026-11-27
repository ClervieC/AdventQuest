import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

// Titre de page : l'emoji se balance de temps en temps (🏆, 🎮...), le titre arrive en glissant.

export function AnimatedTitle({ icon, title, subtitle }: { icon: string; title: string; subtitle?: string }) {
  const reduceMotion = useReducedMotion();
  const wiggle = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    wiggle.value = withRepeat(
      withSequence(
        withDelay(2600, withTiming(-14, { duration: 120 })),
        withTiming(12, { duration: 140 }),
        withTiming(-8, { duration: 120 }),
        withTiming(5, { duration: 110 }),
        withTiming(0, { duration: 120, easing: Easing.out(Easing.quad) })
      ),
      -1
    );
    return () => cancelAnimation(wiggle);
  }, [reduceMotion, wiggle]);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wiggle.value}deg` }, { scale: 1 + Math.abs(wiggle.value) / 80 }] }));

  return (
    <Animated.View entering={FadeInDown.duration(400)} style={styles.wrap}>
      <View style={styles.row}>
        <Animated.Text style={[styles.icon, iconStyle]}>{icon}</Animated.Text>
        <Text style={styles.title}>{title}</Text>
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  icon: {
    fontSize: 26,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#fff',
  },
  subtitle: {
    fontSize: 13,
    color: '#b7c8da',
    lineHeight: 19,
  },
});
