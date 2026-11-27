import { router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { isZoneComplete } from '../../constants/badges';
import { AVATARS } from '../../constants/cosmetics';
import { DAYS_CONFIG } from '../../constants/days';
import { CALENDAR_PADDING, WIDE_BREAKPOINT, WIDE_CELL_GAP, WIDE_CELL_SIZE } from '../../constants/layout';
import { ZONES } from '../../constants/zones';
import { useI18n } from '../../services/i18n';
import { playSfx } from '../../services/sfx';
import { useGameStore } from '../../store/gameStore';
import { DayCell } from '../DayCell';

export function Calendar() {
  const { currentDay, days, canTest } = useGameStore();
  const { tr, l } = useI18n();
  // Grand écran (ordi) : cases de taille fixe, les 5 jours d'une zone sur une ligne, centrés
  const isWide = useWindowDimensions().width >= WIDE_BREAKPOINT;

  return (
    <View style={[styles.container, isWide && styles.containerWide]}>
      {ZONES.map((zone, zoneIndex) => {
        const zoneDays = DAYS_CONFIG.filter((config) => config.day >= zone.firstDay && config.day <= zone.lastDay);
        const isCurrentZone = currentDay >= zone.firstDay && currentDay <= zone.lastDay;
        const isFutureZone = currentDay < zone.firstDay;
        // Zone terminée (tous ses jours gagnés) : en-tête doré, cases encadrées d'or, et la récompense débloquée
        const isComplete = isZoneComplete(days, zone.id);
        const reward = AVATARS.find((avatar) => avatar.badge === `zone_${zone.id}`);

        return (
          <Animated.View key={zone.id} entering={FadeInDown.duration(400).delay(200 + zoneIndex * 70)} style={styles.zone}>
            <View style={[styles.zoneHeader, isCurrentZone && styles.zoneHeaderCurrent, isComplete && styles.zoneHeaderComplete]}>
              <Text style={[styles.zoneName, isFutureZone && styles.zoneNameFuture, isComplete && styles.zoneNameComplete]}>
                {zone.icon} {l(zone.name)}
                {isComplete ? '  👑' : ''}
              </Text>
              {isComplete && (
                <Text style={styles.zoneReward}>
                  {tr('Zone terminée ! Récompense : avatar', 'Zone complete! Reward: avatar')} {reward?.emoji ?? '✨'}
                </Text>
              )}
              <Text style={styles.zoneDays}>
                {zone.firstDay === zone.lastDay ? `${tr('Jour', 'Day')} ${zone.firstDay}` : `${tr('Jours', 'Days')} ${zone.firstDay}–${zone.lastDay}`}
              </Text>
              {/* Le texte narratif de la zone en cours est raconté par Grelot, en haut de l'accueil */}
            </View>

            <View style={[styles.grid, isWide && styles.gridWide, isComplete && styles.gridComplete]}>
              {zoneDays.map((config) => {
                const dayState = days[config.day];
                const status = dayState?.fragmentWon
                  ? 'done'
                  : config.day === currentDay
                  ? 'today'
                  : config.day < currentDay
                  ? 'missed'
                  : canTest(config.day)
                  ? 'test'
                  : 'locked';

                return (
                  // Les cases apparaissent l'une après l'autre, comme un calendrier qu'on déballe
                  <Animated.View
                    key={config.day}
                    entering={ZoomIn.duration(320).delay(250 + config.day * 35)}
                    style={isWide ? styles.cellWrapperWide : styles.cellWrapper}
                  >
                    <DayCell
                      day={config.day}
                      icon={config.fragmentIcon}
                      status={status}
                      isGolden={config.day === 24}
                      bestScore={dayState?.bestScore}
                      onOpenStart={() => playSfx('open')}
                      onOpen={() => router.push(`/game/${config.day}`)}
                    />
                  </Animated.View>
                );
              })}
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: CALENDAR_PADDING,
    paddingBottom: 24,
    gap: 18,
  },
  containerWide: {
    width: '100%',
    alignSelf: 'center',
  },
  zone: {
    gap: 8,
  },
  zoneHeader: {
    paddingHorizontal: 4,
  },
  zoneHeaderCurrent: {
    backgroundColor: '#221647',
    borderColor: '#5b45a0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  zoneHeaderComplete: {
    backgroundColor: '#2a2208',
    borderColor: '#fbbf24',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  zoneNameComplete: {
    color: '#fbbf24',
  },
  zoneReward: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fde68a',
    marginTop: 4,
  },
  gridComplete: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#fbbf2466',
    padding: 6,
  },
  zoneName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  zoneNameFuture: {
    color: '#8ea6c0',
  },
  zoneDays: {
    fontSize: 10,
    letterSpacing: 1.5,
    color: '#8ea6c0',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  cellWrapper: {
    width: '23%', // 4 colonnes avec gap
  },
  gridWide: {
    justifyContent: 'center',
    gap: WIDE_CELL_GAP,
  },
  cellWrapperWide: {
    width: WIDE_CELL_SIZE,
  },
});
