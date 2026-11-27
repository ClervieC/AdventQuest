import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextStyle, useWindowDimensions, View, ViewStyle } from 'react-native';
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

// Petites animations de fête : pluie de confettis, score qui défile, bouton qui respire.

const COLORS = ['#fbbf24', '#a78bfa', '#34d399', '#f87171', '#60a5fa', '#ffffff', '#f472b6'];

/** Pluie de confettis sur tout l'écran (victoire), une seule fois */
export function ConfettiRain({ count = 46 }: { count?: number }) {
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [pieces] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      x: Math.random(),
      delay: Math.random() * 700,
      duration: 1800 + Math.random() * 1400,
      drift: (Math.random() - 0.5) * 120,
      spin: (Math.random() - 0.5) * 900,
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 8,
      color: COLORS[i % COLORS.length],
      round: i % 4 === 0,
    }))
  );
  if (reduceMotion) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((piece, i) => (
        <Confetto key={i} {...piece} width={width} height={height} />
      ))}
    </View>
  );
}

function Confetto(p: { x: number; delay: number; duration: number; drift: number; spin: number; w: number; h: number; color: string; round: boolean; width: number; height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(p.delay, withTiming(1, { duration: p.duration, easing: Easing.in(Easing.quad) }));
    return () => cancelAnimation(t);
  }, [p.delay, p.duration, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 1 - Math.max(0, t.value - 0.8) * 5,
    transform: [
      { translateY: -30 + t.value * (p.height + 60) },
      { translateX: Math.sin(t.value * Math.PI * 3) * 18 + p.drift * t.value },
      { rotate: `${p.spin * t.value}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: p.x * p.width, top: 0, width: p.w, height: p.round ? p.w : p.h, backgroundColor: p.color, borderRadius: p.round ? p.w / 2 : 2 },
        style,
      ]}
    />
  );
}

/** Nombre qui défile de 0 à sa valeur (score de fin de partie) */
export function CountUp({
  value,
  style,
  prefix = '',
  duration = 900,
  locale,
}: {
  value: number;
  style?: TextStyle | TextStyle[];
  prefix?: string;
  duration?: number;
  locale?: string; // séparateur des milliers (« 9 000 »)
}) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion ? value : 0);
  useEffect(() => {
    if (reduceMotion || value <= 0) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const k = Math.min(1, (Date.now() - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduceMotion]);
  return (
    <Text style={style}>
      {prefix}
      {locale ? shown.toLocaleString(locale) : shown}
    </Text>
  );
}

/** Enveloppe qui « respire » doucement pour attirer l'œil (bouton Jouer) */
export function Breathing({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    scale.value = withRepeat(withSequence(withTiming(1.035, { duration: 900, easing: Easing.inOut(Easing.sin) }), withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) })), -1);
    return () => cancelAnimation(scale);
  }, [reduceMotion, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
