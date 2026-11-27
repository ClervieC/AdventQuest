import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

// Bouton / carte qui s'enfonce légèrement quand on appuie, puis rebondit (cartes des jeux, actions du profil).

interface Props extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>; // style de l'enveloppe animée (ex. flex: 1 pour remplir une case)
  scaleTo?: number;
  children: React.ReactNode;
}

export function PressableScale({ style, containerStyle, scaleTo = 0.96, children, onPressIn, onPressOut, ...rest }: Props) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[containerStyle, animated]}>
      <Pressable
        {...rest}
        style={style}
        onPressIn={(e) => {
          if (!reduceMotion) scale.value = withSpring(scaleTo, { damping: 15, stiffness: 400 });
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.value = withSpring(1, { damping: 10, stiffness: 300 });
          onPressOut?.(e);
        }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
