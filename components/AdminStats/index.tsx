import { FlatList, NativeScrollEvent, NativeSyntheticEvent, RefreshControlProps, StyleSheet, Text, View } from 'react-native';
import { DAYS_CONFIG } from '../../constants/days';
import { pageColumn } from '../../constants/layout';
import { AdminStats as Stats, DayStats, FeedbackRating } from '../../services/api';
import { useI18n } from '../../services/i18n';

// Admin : statistiques de la saison. Pour chaque jour : participants, gagnants (taux de réussite), essais moyens,
// score moyen des gagnants. Un jour au taux de réussite bas (rouge) est sans doute trop difficile.
// Avis des joueurs : note moyenne sur 5 (rouge sous 3 : jeu mal aimé) et nombre d'avis.

interface PullProps {
  refreshControl?: React.ReactElement<RefreshControlProps>;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
}

/** Taux de réussite d'un jour (gagnants / participants) */
export function successRate(day: Pick<DayStats, 'players' | 'winners'>): number {
  return day.players > 0 ? day.winners / day.players : 0;
}

/** Couleur selon la note moyenne des avis : vert ≥ 4, orange ≥ 3, rouge en dessous */
export function ratingColor(rating: number): string {
  return rating >= 4 ? '#34d399' : rating >= 3 ? '#fbbf24' : '#f87171';
}

/** Couleur selon le taux de réussite : vert ≥ 70 %, orange ≥ 40 %, rouge en dessous */
export function rateColor(rate: number): string {
  return rate >= 0.7 ? '#34d399' : rate >= 0.4 ? '#fbbf24' : '#f87171';
}

export function AdminStatsTab({ stats, ratings = [], pull }: { stats: Stats; ratings?: FeedbackRating[]; pull: PullProps }) {
  const { tr, l, locale } = useI18n();
  const byDay = new Map(stats.days.map((d) => [d.day, d]));
  const ratingByDay = new Map(ratings.map((r) => [r.day, r]));
  const general = ratingByDay.get(0);
  const ratingLine = (rating: FeedbackRating | undefined) =>
    rating ? (
      <Text style={styles.detail}>
        {rating.avg_rating !== null && (
          <Text style={[styles.rating, { color: ratingColor(rating.avg_rating) }]}>⭐ {rating.avg_rating.toLocaleString(locale)} / 5 </Text>
        )}
        {tr(
          `· ${rating.ratings_count} note${rating.ratings_count > 1 ? 's' : ''}, ${rating.feedback_count} avis`,
          `· ${rating.ratings_count} rating${rating.ratings_count === 1 ? '' : 's'}, ${rating.feedback_count} feedback`
        )}
      </Text>
    ) : null;
  const rows = DAYS_CONFIG.filter((config) => byDay.has(config.day) || config.day <= stats.current_day);
  const maxPlayers = Math.max(1, ...stats.days.map((d) => d.players));
  const n = (value: number) => value.toLocaleString(locale);

  return (
    <FlatList
      {...pull}
      data={rows}
      keyExtractor={(config) => String(config.day)}
      contentContainerStyle={[styles.list, pageColumn(16)]}
      ListHeaderComponent={
        <View style={styles.summary}>
          <Summary value={n(stats.players)} label={tr('inscrits', 'sign-ups')} />
          <Summary value={n(stats.active_players)} label={tr('ont joué', 'have played')} />
          <Summary value={n(stats.google_players)} label={tr('via Google', 'via Google')} />
          <Summary value={String(stats.avg_fragments)} label={tr('fragments moy.', 'avg shards')} />
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>{tr('Aucune partie jouée pour l’instant.', 'No games played yet.')}</Text>}
      renderItem={({ item: config }) => {
        const day = byDay.get(config.day);
        const rate = day ? successRate(day) : 0;
        return (
          <View style={styles.row}>
            <View style={styles.rowHeader}>
              <Text style={styles.dayName} numberOfLines={1}>
                {tr('Jour', 'Day')} {config.day} · {config.fragmentIcon} {l(config.fragmentName)}
              </Text>
              {day && <Text style={[styles.rate, { color: rateColor(rate) }]}>{Math.round(rate * 100)} %</Text>}
            </View>
            {day ? (
              <>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${(day.players / maxPlayers) * 100}%` }]} />
                  <View style={[styles.fillWon, { width: `${(day.winners / maxPlayers) * 100}%` }]} />
                </View>
                <Text style={styles.detail}>
                  {tr(
                    `${n(day.players)} joueurs · ${n(day.winners)} gagnants · ${day.avg_attempts} essais en moyenne · score moyen ${n(day.avg_score)}`,
                    `${n(day.players)} players · ${n(day.winners)} winners · ${day.avg_attempts} tries on average · avg score ${n(day.avg_score)}`
                  )}
                </Text>
              </>
            ) : (
              <Text style={styles.detail}>{tr('Personne n’a joué ce jour.', 'Nobody played this day.')}</Text>
            )}
            {ratingLine(ratingByDay.get(config.day))}
          </View>
        );
      }}
      ListFooterComponent={
        <View style={styles.footer}>
          {general && (
            <View style={styles.row}>
              <Text style={styles.dayName}>{tr('💬 Retours généraux (profil)', '💬 General feedback (profile)')}</Text>
              {ratingLine(general)}
            </View>
          )}
          <Text style={styles.legend}>
            {tr(
              'Barre : participants (violet) et gagnants (vert). Pourcentage : taux de réussite (rouge sous 40 % : sans doute trop dur). ⭐ : note moyenne des avis des joueurs (rouge sous 3 : jeu mal aimé).',
              'Bar: players (purple) and winners (green). Percentage: success rate (red under 40%: probably too hard). ⭐: average player rating (red under 3: unpopular game).'
            )}
          </Text>
        </View>
      }
    />
  );
}

function Summary({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 8,
    paddingBottom: 32,
  },
  summary: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  stat: {
    flex: 1,
    backgroundColor: '#16233a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2c4262',
    paddingVertical: 10,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#fbbf24',
  },
  statLabel: {
    fontSize: 10,
    color: '#b7c8da',
    marginTop: 2,
    textAlign: 'center',
  },
  row: {
    backgroundColor: '#16233a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2c4262',
    padding: 12,
    gap: 6,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
  rate: {
    fontSize: 15,
    fontWeight: '800',
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0c1521',
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#5b45a0',
  },
  fillWon: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#34d399',
  },
  detail: {
    fontSize: 11,
    color: '#b7c8da',
    lineHeight: 16,
  },
  empty: {
    fontSize: 13,
    color: '#8ea6c0',
    textAlign: 'center',
    marginTop: 24,
  },
  rating: {
    fontWeight: '800',
  },
  footer: {
    gap: 8,
  },
  legend: {
    fontSize: 11,
    color: '#8ea6c0',
    lineHeight: 16,
    marginTop: 6,
  },
});
