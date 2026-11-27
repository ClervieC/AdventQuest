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
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { ElfMood } from '../../constants/elf';

// Grelot, dessiné en SVG (bonnet, oreilles pointues, tunique verte) sur une grille de 100 × 130.
// Les parties qui bougent (yeux, bouche, bras, grelot du bonnet) sont des vues animées posées par-dessus :
// il flotte, cligne des yeux, agite le bras, bouge la bouche quand il parle, saute de joie ou baisse la tête.

interface Props {
  size?: number; // largeur en pixels (hauteur = 1,3 × largeur)
  mood?: ElfMood;
  talking?: boolean;
  hop?: number; // change de valeur → petit saut (ex. quand on le touche)
}

const SKIN = '#f6cfa6';
const GREEN = '#16a34a';
const GREEN_DARK = '#166534';
const RED = '#dc2626';
const GOLD = '#fbbf24';
const ARM_REST = 158;

export function ElfCharacter({ size = 84, mood = 'happy', talking = false, hop = 0 }: Props) {
  const reduceMotion = useReducedMotion();
  const s = size / 100;
  const bob = useSharedValue(0);
  const jump = useSharedValue(0);
  const blink = useSharedValue(1);
  const mouth = useSharedValue(1);
  const arm = useSharedValue(ARM_REST);
  const bell = useSharedValue(0);
  const tilt = useSharedValue(0);

  // Respiration / flottement, clignement des yeux, grelot qui se balance : en continu
  useEffect(() => {
    if (reduceMotion) return;
    bob.value = withRepeat(withSequence(withTiming(-3, { duration: 1100, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.sin) })), -1);
    blink.value = withRepeat(withSequence(withDelay(2800, withTiming(0.1, { duration: 70 })), withTiming(1, { duration: 90 })), -1);
    bell.value = withRepeat(withSequence(withTiming(14, { duration: 900, easing: Easing.inOut(Easing.sin) }), withTiming(-10, { duration: 900, easing: Easing.inOut(Easing.sin) })), -1, true);
    return () => {
      cancelAnimation(bob);
      cancelAnimation(blink);
      cancelAnimation(bell);
    };
  }, [reduceMotion, bob, blink, bell]);

  // Humeur : il agite le bras (content), saute (joie), baisse la tête (triste), lève le doigt (réfléchit).
  // Bras : 0° = levé tout droit ; ARM_REST = le long du corps ; 25 à 55° = coucou, à côté de la tête.
  useEffect(() => {
    if (reduceMotion) {
      arm.value = ARM_REST;
      return;
    }
    cancelAnimation(arm);
    cancelAnimation(jump);
    const wave = (times: number, speed: number) =>
      withRepeat(withSequence(withTiming(55, { duration: speed }), withTiming(22, { duration: speed })), times);
    if (mood === 'cheer') {
      arm.value = withSequence(withTiming(40, { duration: 150 }), wave(6, 150), withTiming(ARM_REST, { duration: 350 }));
      jump.value = withRepeat(withSequence(withTiming(-12, { duration: 180, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 180, easing: Easing.in(Easing.quad) })), 3);
      tilt.value = withSpring(0);
    } else if (mood === 'sad') {
      arm.value = withTiming(172, { duration: 400 });
      tilt.value = withSpring(-9);
    } else if (mood === 'think') {
      arm.value = withTiming(18, { duration: 400 }); // le doigt levé : « écoute bien... »
      tilt.value = withSpring(6);
    } else {
      // Petit coucou en arrivant, puis le bras redescend
      arm.value = withSequence(withTiming(40, { duration: 250 }), wave(3, 220), withTiming(ARM_REST, { duration: 350 }));
      tilt.value = withSpring(0);
    }
  }, [mood, reduceMotion, arm, jump, tilt]);

  // Bouche qui s'ouvre et se ferme pendant qu'il parle
  useEffect(() => {
    if (reduceMotion || !talking) {
      cancelAnimation(mouth);
      mouth.value = withTiming(1, { duration: 120 });
      return;
    }
    mouth.value = withRepeat(withSequence(withTiming(2.2, { duration: 110 }), withTiming(0.8, { duration: 110 })), -1);
    return () => cancelAnimation(mouth);
  }, [talking, reduceMotion, mouth]);

  // Saut quand on le touche
  useEffect(() => {
    if (!hop || reduceMotion) return;
    jump.value = withSequence(withTiming(-16, { duration: 170, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 6, stiffness: 180 }));
  }, [hop, reduceMotion, jump]);

  const bodyStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value + jump.value }] }));
  const headStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));
  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const mouthStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: mouth.value }, { rotate: mood === 'sad' ? '180deg' : '0deg' }] }));
  const armStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${arm.value}deg` }] }));
  const bellStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${bell.value}deg` }] }));

  const px = (v: number) => v * s;

  return (
    <View style={{ width: size, height: size * 1.3 }} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, bodyStyle]}>
        {/* Corps : jambes, tunique, ceinture, bras gauche */}
        <Svg width={size} height={size * 1.3} viewBox="0 0 100 130" style={StyleSheet.absoluteFill}>
          <Rect x={40} y={104} width={7} height={14} rx={3} fill={RED} />
          <Rect x={53} y={104} width={7} height={14} rx={3} fill={RED} />
          <Path d="M36 120 Q36 114 46 116 L47 121 Q40 124 33 119 Z" fill={GREEN_DARK} />
          <Path d="M64 120 Q64 114 54 116 L53 121 Q60 124 67 119 Z" fill={GREEN_DARK} />
          <Path d="M40 72 L60 72 L70 108 Q50 114 30 108 Z" fill={GREEN} />
          <Path d="M30 108 Q50 114 70 108 L71 111 Q50 118 29 111 Z" fill="#fff" />
          <Rect x={33} y={91} width={34} height={6} fill="#3f2a14" />
          <Rect x={46} y={90} width={8} height={8} rx={1.5} fill="none" stroke={GOLD} strokeWidth={2} />
          <Path d="M41 76 Q32 84 30 96" stroke={GREEN} strokeWidth={7} strokeLinecap="round" fill="none" />
          <Circle cx={30} cy={98} r={4} fill={SKIN} />
          <Path d="M44 72 L50 79 L56 72" stroke="#fff" strokeWidth={3} fill="none" strokeLinejoin="round" />
        </Svg>

        {/* Tête (penche selon l'humeur) */}
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `50% ${px(70)}px` }, headStyle]}>
          <Svg width={size} height={size * 1.3} viewBox="0 0 100 130" style={StyleSheet.absoluteFill}>
            {/* Oreilles pointues */}
            <Path d="M32 48 L14 38 L33 59 Z" fill={SKIN} />
            <Path d="M68 48 L86 38 L67 59 Z" fill={SKIN} />
            <Path d="M30 50 L20 43 L31 56 Z" fill="#eab08a" />
            <Path d="M70 50 L80 43 L69 56 Z" fill="#eab08a" />
            <Circle cx={50} cy={53} r={20} fill={SKIN} />
            {/* Joues */}
            <Ellipse cx={38} cy={60} rx={4} ry={2.6} fill="#f9a8a8" opacity={0.8} />
            <Ellipse cx={62} cy={60} rx={4} ry={2.6} fill="#f9a8a8" opacity={0.8} />
            {/* Nez */}
            <Circle cx={50} cy={57} r={2.4} fill="#eea27c" />
            {/* Bonnet : cône qui retombe vers la droite, bordure blanche */}
            <G>
              <Path d="M27 38 Q30 10 52 8 Q70 6 80 18 Q66 16 64 24 Q70 30 73 38 Z" fill={RED} />
              <Path d="M60 12 Q66 14 70 12" stroke="#b91c1c" strokeWidth={1.5} fill="none" />
              <Rect x={24} y={33} width={52} height={9} rx={4.5} fill="#fff" />
            </G>
          </Svg>
          {/* Grelot au bout du bonnet */}
          <Animated.View style={[styles.abs, { left: px(76), top: px(14), width: px(10), height: px(14), transformOrigin: '50% 0%' }, bellStyle]}>
            <View style={{ alignSelf: 'center', width: px(1.5), height: px(4), backgroundColor: '#b45309' }} />
            <View style={{ width: px(10), height: px(10), borderRadius: px(5), backgroundColor: GOLD, borderWidth: px(1), borderColor: '#b45309' }} />
          </Animated.View>
          {/* Yeux (clignent) */}
          <Animated.View style={[styles.abs, styles.eye, { left: px(40.5), top: px(47), width: px(5), height: px(7), borderRadius: px(3) }, eyeStyle]}>
            <View style={[styles.glint, { width: px(1.8), height: px(1.8), borderRadius: px(1), top: px(1), left: px(2.6) }]} />
          </Animated.View>
          <Animated.View style={[styles.abs, styles.eye, { left: px(54.5), top: px(47), width: px(5), height: px(7), borderRadius: px(3) }, eyeStyle]}>
            <View style={[styles.glint, { width: px(1.8), height: px(1.8), borderRadius: px(1), top: px(1), left: px(2.6) }]} />
          </Animated.View>
          {/* Bouche : un sourire (à l'envers quand il est triste), qui s'ouvre quand il parle */}
          <Animated.View
            style={[
              styles.abs,
              {
                left: px(44.5),
                top: px(62),
                width: px(11),
                height: px(5),
                backgroundColor: '#9f1239',
                borderBottomLeftRadius: px(6),
                borderBottomRightRadius: px(6),
                borderTopLeftRadius: px(1),
                borderTopRightRadius: px(1),
              },
              mouthStyle,
            ]}
          />
        </Animated.View>
        {/* Bras droit (celui qui fait coucou), accroché à l'épaule */}
        <Animated.View style={[styles.abs, { left: px(58), top: px(50), width: px(8), height: px(26), transformOrigin: '50% 100%' }, armStyle]}>
          <View style={{ flex: 1, backgroundColor: GREEN, borderRadius: px(4) }} />
          <View style={[styles.abs, { left: px(-0.5), top: px(-5), width: px(9), height: px(9), borderRadius: px(5), backgroundColor: SKIN }]} />
        </Animated.View>

      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: {
    position: 'absolute',
  },
  eye: {
    backgroundColor: '#1e1b2e',
  },
  glint: {
    position: 'absolute',
    backgroundColor: '#fff',
  },
});
