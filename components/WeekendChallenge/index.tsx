import { rankLabel, sharedRanks } from '../../constants/ranking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { getArcadeGame } from '../../constants/arcade';
import { fetchWeekendChallenge, fetchWeekendLeaderboard, RankedPlayer, WeekendChallenge } from '../../services/api';
import { formatRemaining } from '../../services/countdown';
import { useI18n } from '../../services/i18n';
import { PlayerName } from '../PlayerName';

// Défi du week-end : un jeu de l'onglet Jeux imposé du samedi 0 h au lundi 0 h, avec son propre classement.
// Les testeurs et l'admin voient le prochain défi en aperçu (scores non enregistrés).

/** Défi en cours (rechargé à chaque retour sur la page) ; null s'il n'y en a pas ou si la migration manque */
export function useWeekendChallenge(): { challenge: WeekendChallenge | null; loading: boolean } {
  const [challenge, setChallenge] = useState<WeekendChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchWeekendChallenge()
        .then((value) => !cancelled && setChallenge(value))
        .catch(() => !cancelled && setChallenge(null))
        .finally(() => !cancelled && setLoading(false));
      return () => {
        cancelled = true;
      };
    }, [])
  );
  return { challenge, loading };
}

function useTimeLeft(challenge: WeekendChallenge | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  if (!challenge) return null;
  return formatRemaining(Math.max(0, new Date(challenge.ends_at).getTime() - now));
}

/** Onglet Jeux : carte du défi en cours, avec le podium et un bouton pour jouer */
export function WeekendChallengeCard() {
  const { tr, l, locale } = useI18n();
  const { challenge } = useWeekendChallenge();
  const timeLeft = useTimeLeft(challenge);
  const game = challenge ? getArcadeGame(challenge.game) : undefined;
  if (!challenge || !game) return null;

  const start = new Date(challenge.starts_at).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>{challenge.preview ? tr('🧪 Aperçu testeurs', '🧪 Tester preview') : tr('🏁 Défi du week-end', '🏁 Weekend challenge')}</Text>
      <Text style={styles.title}>
        {game.icon} {l(game.name)}
      </Text>
      <Text style={styles.text}>
        {challenge.preview
          ? tr(`Commence le ${start}. Tu peux t’entraîner : les scores ne comptent pas encore.`, `Starts on ${start}. You can practise: scores don’t count yet.`)
          : tr(
              `Fais le meilleur score possible, autant d’essais que tu veux. Fin dans ${timeLeft}.`,
              `Get the best score you can, as many tries as you like. Ends in ${timeLeft}.`
            )}
      </Text>
      {challenge.my_score !== null && <Text style={styles.mine}>{tr(`Ton meilleur score : ${challenge.my_score}`, `Your best score: ${challenge.my_score}`)}</Text>}
      <WeekendBoard weekKey={challenge.week_key} limit={3} />
      <Pressable
        style={styles.button}
        onPress={() => router.push({ pathname: '/arcade/[id]', params: { id: game.id, weekend: '1' } })}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{tr('▶ Relever le défi', '▶ Take the challenge')}</Text>
      </Pressable>
    </View>
  );
}

/** Classement du défi du week-end (podium sur l'onglet Jeux, top 10 dans l'intro du jeu) */
export function WeekendBoard({ weekKey, limit = 10 }: { weekKey: string; limit?: number }) {
  const { tr, locale } = useI18n();
  const [rows, setRows] = useState<RankedPlayer[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchWeekendLeaderboard(weekKey)
        .then((value) => !cancelled && setRows(value))
        .catch(() => !cancelled && setRows([]));
      return () => {
        cancelled = true;
      };
    }, [weekKey])
  );

  if (rows === null) return <ActivityIndicator color="#fbbf24" />;
  if (rows.length === 0) return <Text style={styles.empty}>{tr('Personne n’a encore joué : prends la tête !', 'Nobody has played yet: take the lead!')}</Text>;
  const me = rows.findIndex((r) => r.is_me);
  const ranks = sharedRanks(rows.map((r) => r.score)); // même score = même rang
  const shown = rows.slice(0, limit);
  return (
    <View style={styles.board}>
      {shown.map((row, index) => (
        <View key={row.user_id} style={[styles.row, row.is_me && styles.rowMe]}>
          <Text style={styles.rank}>{rankLabel(ranks[index])}</Text>
          <View style={styles.player}>
            <PlayerName username={row.username} avatar={row.avatar} title={row.title} isMe={row.is_me} />
          </View>
          <Text style={styles.score}>{row.score.toLocaleString(locale)}</Text>
        </View>
      ))}
      {me >= limit && <Text style={styles.mine}>{tr(`Ta place : ${ranks[me]}e`, `Your rank: #${ranks[me]}`)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#2a1608',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fbbf24',
    padding: 14,
    gap: 8,
    marginBottom: 16,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#fbbf24',
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#fff',
  },
  text: {
    fontSize: 13,
    lineHeight: 18,
    color: '#fde7c3',
  },
  mine: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fbbf24',
  },
  board: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0c152199',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  rowMe: {
    borderWidth: 1,
    borderColor: '#a78bfa',
  },
  rank: {
    width: 24,
    fontSize: 14,
    fontWeight: '700',
    color: '#b7c8da',
    textAlign: 'center',
  },
  player: {
    flex: 1,
  },
  score: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fbbf24',
  },
  empty: {
    fontSize: 12,
    color: '#fde7c3',
    fontStyle: 'italic',
  },
  button: {
    backgroundColor: '#b45309',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
});
