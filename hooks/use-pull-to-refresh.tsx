import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, GestureResponderEvent, NativeScrollEvent, NativeSyntheticEvent, Platform, RefreshControl, StyleSheet, Text } from 'react-native';
import Animated, { SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

// « Tirer vers le bas pour actualiser » pour les listes (classement, admin), comme sur une page normale.
// - Appli native : le RefreshControl du système.
// - Site (iPhone, Android) : RefreshControl n'existe pas et le navigateur ne peut pas recharger la page (elle ne
//   défile pas, seule la liste défile). On suit donc le doigt quand la liste est tout en haut : une flèche
//   apparaît au-dessus de la liste, et en relâchant assez bas on actualise.

/** Props à étaler sur la FlatList / ScrollView : `<FlatList {...pull} />` */
export interface PullToRefresh {
  refreshControl: React.ReactElement<React.ComponentProps<typeof RefreshControl>>;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
  onTouchStart?: (event: GestureResponderEvent) => void;
  onTouchMove?: (event: GestureResponderEvent) => void;
  onTouchEnd?: (event: GestureResponderEvent) => void;
  onTouchCancel?: (event: GestureResponderEvent) => void;
}

const IS_WEB = Platform.OS === 'web';
const PULL_THRESHOLD = 64; // hauteur (px) de la flèche à atteindre pour actualiser
const PULL_MAX = 96;
const RESISTANCE = 0.5; // le doigt descend de 2 px pour 1 px de flèche, comme sur les applis

export function usePullToRefresh(onRefresh: () => Promise<void>) {
  const [refreshing, setRefreshing] = useState(false);
  const [armed, setArmed] = useState(false); // assez tiré : « Relâche pour actualiser »
  const busy = useRef(false);
  const scrollY = useRef(0);
  const startY = useRef<number | null>(null);
  const armedRef = useRef(false);
  const distance = useSharedValue(0);

  const setArmedOnce = (value: boolean) => {
    if (armedRef.current === value) return;
    armedRef.current = value;
    setArmed(value);
  };

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      busy.current = false;
      setRefreshing(false);
      distance.value = withTiming(0, { duration: 200 });
    }
  }, [onRefresh, distance]);

  const touchY = (event: GestureResponderEvent) => event.nativeEvent.touches?.[0]?.pageY ?? event.nativeEvent.pageY;

  const release = () => {
    if (startY.current === null) return;
    startY.current = null;
    if (armedRef.current && !busy.current) {
      distance.value = withTiming(PULL_THRESHOLD * 0.75, { duration: 150 }); // reste ouverte avec la roue
      refresh();
    } else if (!busy.current) {
      distance.value = withTiming(0, { duration: 200 });
    }
    setArmedOnce(false);
  };

  const pull: PullToRefresh = {
    refreshControl: <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#a78bfa" colors={['#7c3aed']} />,
    scrollEventThrottle: 16,
    ...(IS_WEB
      ? {
          onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
            scrollY.current = event.nativeEvent.contentOffset.y;
          },
          onTouchStart: (event: GestureResponderEvent) => {
            startY.current = scrollY.current <= 0 && !busy.current ? touchY(event) : null;
          },
          onTouchMove: (event: GestureResponderEvent) => {
            if (startY.current === null) return;
            const dy = touchY(event) - startY.current;
            // La liste a défilé, ou le doigt remonte : ce n'est pas un « tirer pour actualiser »
            if (scrollY.current > 0 || dy < -4) {
              startY.current = null;
              distance.value = withTiming(0, { duration: 150 });
              setArmedOnce(false);
              return;
            }
            const pulled = Math.min(PULL_MAX, Math.max(0, dy) * RESISTANCE);
            distance.value = pulled;
            setArmedOnce(pulled >= PULL_THRESHOLD);
          },
          onTouchEnd: release,
          onTouchCancel: release,
        }
      : {}),
  };

  return { refreshing, refresh, pull, indicator: { distance, armed, refreshing } };
}

/**
 * Zone qui s'ouvre au-dessus de la liste quand on tire (site seulement ; l'appli native a sa roue système).
 * À placer juste avant la liste : `<PullIndicator {...indicator} />`
 */
export function PullIndicator({ distance, armed, refreshing, labels }: { distance: SharedValue<number>; armed: boolean; refreshing: boolean; labels: { pull: string; release: string } }) {
  const style = useAnimatedStyle(() => ({ height: distance.value, opacity: Math.min(1, distance.value / 40) }));
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: distance.value >= PULL_THRESHOLD ? '180deg' : '0deg' }] }));
  if (!IS_WEB) return null;
  return (
    <Animated.View style={[styles.zone, style]} pointerEvents="none">
      {refreshing ? (
        <ActivityIndicator color="#c4b5fd" />
      ) : (
        <>
          <Animated.Text style={[styles.arrow, arrow]}>↓</Animated.Text>
          <Text style={styles.label}>{armed ? labels.release : labels.pull}</Text>
        </>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  zone: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  arrow: {
    fontSize: 18,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#c4b5fd',
  },
});
