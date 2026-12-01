import { StyleSheet, Text, View } from 'react-native';
import { currentStreak } from '../../constants/badges';
import { getDayConfig, getDayGameName } from '../../constants/days';
import { useMidnightCountdown } from '../../hooks/use-midnight-countdown';
import { formatRemaining } from '../../services/countdown';
import { useI18n } from '../../services/i18n';
import { useGameStore } from '../../store/gameStore';

/**
 * Fin de partie (case du jour) : une raison de revenir demain. Le jeu de demain, le temps avant
 * l'ouverture de sa case, et la série en cours à ne pas perdre.
 */
export function TomorrowTeaser() {
  const { tr, l } = useI18n();
  const days = useGameStore((state) => state.days);
  const currentDay = useGameStore((state) => state.currentDay);
  const tomorrow = currentDay + 1;
  const visible = currentDay >= 1 && tomorrow <= 24;
  const remaining = useMidnightCountdown(visible);
  if (!visible) return null;

  const config = getDayConfig(tomorrow);
  const gameName = getDayGameName(tomorrow);
  const streak = currentStreak(days, currentDay);
  const todayWon = !!days[currentDay]?.fragmentWon;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{tr(`Demain · jour ${tomorrow}`, `Tomorrow · day ${tomorrow}`)}</Text>
      <Text style={styles.game}>
        {config?.fragmentIcon ?? '🎯'} {gameName ? l(gameName) : tr('Nouvelle épreuve', 'New trial')}
      </Text>
      <Text style={styles.countdown}>⏳ {tr(`Ouverture dans ${formatRemaining(remaining)}`, `Opens in ${formatRemaining(remaining)}`)}</Text>
      {todayWon && streak > 0 && (
        <Text style={styles.streak}>
          {tr(
            `🔥 Série de ${streak} jour${streak > 1 ? 's' : ''} : reviens demain pour la garder !`,
            `🔥 ${streak}-day streak: come back tomorrow to keep it!`
          )}
        </Text>
      )}
      {!todayWon && streak > 0 && (
        <Text style={styles.streak}>
          {tr(
            `🔥 Ta série de ${streak} jour${streak > 1 ? 's' : ''} est en jeu : gagne la case d’aujourd’hui avant minuit !`,
            `🔥 Your ${streak}-day streak is at stake: win today’s door before midnight!`
          )}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    marginTop: 20,
    backgroundColor: '#2a1608',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#8a4b16',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 4,
    alignItems: 'center',
  },
  label: {
    fontSize: 11,
    letterSpacing: 2,
    color: '#fdba74',
    textTransform: 'uppercase',
  },
  game: {
    fontSize: 18,
    fontWeight: '800',
    color: '#fff',
    textAlign: 'center',
  },
  countdown: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fbbf24',
  },
  streak: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: '#fed7aa',
    textAlign: 'center',
  },
});
