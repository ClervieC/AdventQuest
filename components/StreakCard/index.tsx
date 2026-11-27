import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { currentStreak, daysToNextStreakReward } from '../../constants/badges';
import { formatRemaining, msUntilMidnight } from '../../services/countdown';
import { useI18n } from '../../services/i18n';
import { useGameStore } from '../../store/gameStore';

/**
 * Accueil : la série de jours gagnés d'affilée (et le prochain hint qu'elle rapporte),
 * et le temps avant l'ouverture de la prochaine case.
 */
export function StreakCard() {
  const { tr } = useI18n();
  const days = useGameStore((state) => state.days);
  const currentDay = useGameStore((state) => state.currentDay);
  const timezone = useGameStore((state) => state.timezone);
  const refresh = useGameStore((state) => state.refresh);
  const streak = currentStreak(days, currentDay);
  const todayWon = !!days[currentDay]?.fragmentWon;

  // Compte à rebours, mis à jour chaque minute (chaque seconde dans la dernière minute) ; à minuit, la nouvelle
  // case est chargée depuis le serveur
  const showCountdown = currentDay >= 1 && currentDay <= 23;
  const [remaining, setRemaining] = useState(() => msUntilMidnight(timezone ?? 'Europe/Paris'));
  useEffect(() => {
    if (!showCountdown) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const ms = msUntilMidnight(timezone ?? 'Europe/Paris');
      setRemaining(ms);
      if (ms < 1500) setTimeout(() => refresh(), 2000);
      timer = setTimeout(tick, ms > 60000 ? 30000 : 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [timezone, showCountdown, refresh]);

  if (currentDay < 1 || currentDay > 24) return null;
  const nextReward = daysToNextStreakReward(streak);

  return (
    <View style={styles.card}>
      <View style={styles.streak}>
        <Text style={styles.flame}>{streak > 0 ? '🔥' : '🕯️'}</Text>
        <View style={styles.streakBody}>
          <Text style={styles.streakValue}>
            {streak > 0
              ? tr(`${streak} jour${streak > 1 ? 's' : ''} d’affilée`, `${streak}-day streak`)
              : tr('Pas encore de série', 'No streak yet')}
          </Text>
          <Text style={styles.streakHint}>
            {streak > 0 && !todayWon && currentDay <= 24
              ? tr('Gagne la case du jour pour garder ta série !', 'Win today’s door to keep your streak!')
              : tr(
                  `Encore ${nextReward} jour${nextReward > 1 ? 's' : ''} gagné${nextReward > 1 ? 's' : ''} d’affilée pour +1 hint 💡`,
                  `${nextReward} more day${nextReward > 1 ? 's' : ''} in a row for +1 hint 💡`
                )}
          </Text>
        </View>
      </View>
      {showCountdown && (
        <View style={styles.countdown}>
          <Text style={styles.countdownLabel}>{tr('Prochaine case', 'Next door')}</Text>
          <Text style={styles.countdownValue}>⏳ {tr(`dans ${formatRemaining(remaining)}`, `in ${formatRemaining(remaining)}`)}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#2a1608',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#b45309',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  streak: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flame: {
    fontSize: 28,
  },
  streakBody: {
    flex: 1,
    gap: 2,
  },
  streakValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#fbbf24',
  },
  streakHint: {
    fontSize: 11,
    color: '#fde7c3',
  },
  countdown: {
    alignItems: 'flex-end',
    borderLeftWidth: 1,
    borderLeftColor: '#b4530966',
    paddingLeft: 12,
  },
  countdownLabel: {
    fontSize: 10,
    color: '#fde7c3',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  countdownValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
    marginTop: 2,
  },
});
