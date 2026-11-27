import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

// Logo de l'accueil : il flotte doucement, un halo doré respire derrière, et des étoiles scintillent autour.

const STARS = [
  { x: 0.02, y: 0.18, size: 14, delay: 0 },
  { x: 0.9, y: 0.08, size: 11, delay: 700 },
  { x: 0.95, y: 0.72, size: 15, delay: 1400 },
  { x: 0.05, y: 0.8, size: 10, delay: 2100 },
  { x: 0.5, y: -0.06, size: 9, delay: 1000 },
];

export function FloatingLogo({ size }: { size: number }) {
  const reduceMotion = useReducedMotion();
  const float = useSharedValue(0);
  const glow = useSharedValue(0.35);

  useEffect(() => {
    if (reduceMotion) return;
    float.value = withRepeat(withSequence(withTiming(-6, { duration: 1800, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.sin) })), -1);
    glow.value = withRepeat(withSequence(withTiming(0.7, { duration: 2200 }), withTiming(0.35, { duration: 2200 })), -1);
    return () => {
      cancelAnimation(float);
      cancelAnimation(glow);
    };
  }, [reduceMotion, float, glow]);

  const logoStyle = useAnimatedStyle(() => ({ transform: [{ translateY: float.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.85 + glow.value * 0.25 }] }));

  return (
    <View style={{ width: size, height: size, marginVertical: 8 }}>
      <Animated.View style={[styles.glow, { borderRadius: size / 2 }, glowStyle]} />
      <Animated.Image source={require('../../assets/images/logo.png')} style={[{ width: size, height: size }, logoStyle]} resizeMode="contain" />
      {!reduceMotion && STARS.map((star, i) => <Twinkle key={i} {...star} box={size} />)}
    </View>
  );
}

function Twinkle({ x, y, size, delay, box }: { x: number; y: number; size: number; delay: number; box: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 600 }), withTiming(0, { duration: 900 }), withTiming(0, { duration: 1300 })), -1));
    return () => cancelAnimation(t);
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: 0.4 + t.value * 0.8 }, { rotate: `${t.value * 90}deg` }] }));
  return (
    <Animated.Text style={[styles.star, { left: x * box, top: y * box, fontSize: size }, style]} pointerEvents="none">
      ✦
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  glow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(251, 191, 36, 0.18)',
    shadowColor: '#fbbf24',
    shadowOpacity: 0.8,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
  },
  star: {
    position: 'absolute',
    color: '#fde68a',
  },
});
