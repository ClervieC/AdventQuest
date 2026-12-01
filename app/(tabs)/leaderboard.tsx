import { useCallback, useEffect, useRef, useState } from 'react';
import { PullIndicator, usePullToRefresh } from '../../hooks/use-pull-to-refresh';
import { sharedRanks } from '../../constants/ranking';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { Podium } from '../../components/Podium';
import { AnimatedTitle } from '../../components/ui/AnimatedTitle';
import { SegmentedTabs } from '../../components/ui/SegmentedTabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageColumn } from '../../constants/layout';
import { PlayerName } from '../../components/PlayerName';
import { getDayConfig } from '../../constants/days';
import { useGameStore } from '../../store/gameStore';
import {
  fetchDayLeaderboard,
  fetchFollowingIds,
  fetchLeaderboard,
  fetchLeaderboardFor,
  followUser,
  getMyUserId,
  LeaderboardEntry,
  RankedPlayer,
  searchUsers,
  subscribeLeaderboard,
  unfollowUser,
  UserSearchResult,
} from '../../services/api';
import { useI18n } from '../../services/i18n';

// Tous / Amis : classement de la saison ; Aujourd'hui : les meilleurs scores de la case du jour
type Scope = 'all' | 'friends' | 'today';

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();
  const { tr, locale } = useI18n();
  const [scope, setScope] = useState<Scope>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [todayEntries, setTodayEntries] = useState<RankedPlayer[] | null>(null);
  const currentDay = useGameStore((state) => state.currentDay);
  const currentDayRef = useRef(currentDay);
  currentDayRef.current = currentDay;
  const { l } = useI18n();
  const todayConfig = getDayConfig(currentDay);
  const [myId, setMyId] = useState<string | null>(null);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [error, setError] = useState(false);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const load = useCallback(async () => {
    try {
      const [me, followingIds] = await Promise.all([getMyUserId(), fetchFollowingIds()]);
      setMyId(me);
      setFollowing(new Set(followingIds));
      if (scopeRef.current === 'today') {
        const day = currentDayRef.current;
        setTodayEntries(day >= 1 && day <= 24 ? await fetchDayLeaderboard(day) : []);
        setEntries([]);
        setError(false);
        return;
      }
      const rows =
        scopeRef.current === 'all'
          ? await fetchLeaderboard()
          : await fetchLeaderboardFor([...followingIds, ...(me ? [me] : [])]);
      setEntries(rows);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    setEntries(null);
    setTodayEntries(null);
    load();
  }, [scope, currentDay, load]);

  // Temps réel : dès qu'un joueur termine une partie, on recharge le classement
  useEffect(() => subscribeLeaderboard(load), [load]);

  // Actualiser : tirer la liste vers le bas, comme sur une page normale (appli et site)
  const { pull, indicator } = usePullToRefresh(load);
  // Même score = même rang (1, 2, 2, 4) ; l'ordre des ex æquo vient du serveur
  const ranks = sharedRanks((entries ?? []).map((e) => e.total_score));
  const todayRanks = sharedRanks((todayEntries ?? []).map((e) => e.score));
  const pullLabels = { pull: tr('Tire pour actualiser', 'Pull to refresh'), release: tr('Relâche pour actualiser', 'Release to refresh') };

  // Suivre / ne plus suivre, avec mise à jour immédiate de l'affichage
  const toggleFollow = async (userId: string) => {
    const isFollowed = following.has(userId);
    setFollowing((current) => {
      const next = new Set(current);
      if (isFollowed) next.delete(userId);
      else next.add(userId);
      return next;
    });
    try {
      if (isFollowed) await unfollowUser(userId);
      else await followUser(userId);
      if (scopeRef.current === 'friends') load();
    } catch {
      load(); // échec : on se recale sur le serveur
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 16 }]}>
      {/* En-tête centré à la largeur du calendrier ; la liste défile sur toute la largeur de l'écran */}
      <View style={styles.column}>
      <AnimatedTitle icon="🏆" title={tr('Classement', 'Leaderboard')} />
      {entries?.some((e) => e.is_tester) && <Text style={styles.legend}>{tr('🧪 = testeur : une partie de ses points vient de jours testés en avance', '🧪 = tester: some of their points come from days tested early')}</Text>}

      <SegmentedTabs<Scope>
        value={scope}
        onChange={setScope}
        style={styles.segmentedTabs}
        options={[
          { value: 'all', label: tr('🌍 Tous', '🌍 Everyone') },
          { value: 'friends', label: `${tr('👥 Amis', '👥 Friends')}${following.size > 0 ? ` (${following.size})` : ''}` },
          { value: 'today', label: tr('📅 Aujourd’hui', '📅 Today') },
        ]}
      />

      {scope === 'friends' && <UserSearch following={following} onToggleFollow={toggleFollow} />}

      {entries === null && !error && <ActivityIndicator style={styles.loader} color="#7c3aed" />}

      {error && (
        <View style={styles.centered}>
          <Text style={styles.empty}>{tr('Classement indisponible pour le moment.', 'Leaderboard unavailable right now.')}</Text>
          <Pressable style={styles.retry} onPress={load}>
            <Text style={styles.retryText}>{tr('↻ Réessayer', '↻ Try again')}</Text>
          </Pressable>
        </View>
      )}
      </View>

      {scope === 'today' && todayEntries && <PullIndicator {...indicator} labels={pullLabels} />}
      {scope === 'today' && todayEntries && (
        <FlatList
          data={todayEntries.slice(3)}
          keyExtractor={(item) => item.user_id}
          contentContainerStyle={[styles.list, styles.column]}
          {...pull}
          ListHeaderComponent={
            <>
              {todayConfig ? (
              <Text style={styles.todayHeader}>
                {tr(`Jour ${currentDay}`, `Day ${currentDay}`)} · {todayConfig.fragmentIcon} {l(todayConfig.fragmentName)}
                {'\n'}
                <Text style={styles.todayHint}>
                  {tr('Les meilleurs scores de la case du jour : une nouvelle course chaque jour !', 'Best scores on today’s door: a new race every day!')}
                </Text>
              </Text>
            ) : null}
              <Podium locale={locale} entries={todayEntries.slice(0, 3).map((e, i) => ({ id: e.user_id, username: e.username, avatar: e.avatar, score: e.score, rank: todayRanks[i], isMe: e.is_me }))} />
            </>
          }
          ListEmptyComponent={
            todayEntries.length > 0 ? null : (
            <Text style={styles.empty}>
              {currentDay < 1 || currentDay > 24
                ? tr('Pas de case aujourd’hui.', 'No door today.')
                : tr('Personne n’a encore gagné la case du jour. À toi de jouer !', 'Nobody has won today’s door yet. Your turn!')}
            </Text>
            )
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={rowEntering(index)} style={[styles.row, item.is_me && styles.rowMe]}>
              <Text style={styles.rank}>{todayRanks[index + 3]}</Text>
              <View style={styles.player}>
                <PlayerName username={item.username} avatar={item.avatar} title={item.title} isMe={item.is_me} isTester={item.is_tester} />
              </View>
              <Text style={styles.score}>{item.score.toLocaleString(locale)}</Text>
            </Animated.View>
          )}
        />
      )}

      {scope !== 'today' && entries && <PullIndicator {...indicator} labels={pullLabels} />}
      {scope !== 'today' && entries && (
        <FlatList
          data={entries.slice(3)}
          ListHeaderComponent={
            <Podium
              locale={locale}
              entries={entries.slice(0, 3).map((e, i) => ({
                id: e.user_id,
                username: e.username,
                avatar: e.avatar,
                score: e.total_score,
                rank: ranks[i],
                isMe: e.user_id === myId,
                action: e.user_id !== myId ? <FollowButton followed={following.has(e.user_id)} onPress={() => toggleFollow(e.user_id)} small /> : undefined,
              }))}
            />
          }
          keyExtractor={(item) => item.user_id}
          contentContainerStyle={[styles.list, styles.column]}
          {...pull}
          ListEmptyComponent={
            entries.length > 0 ? null : (
            <Text style={styles.empty}>
              {scope === 'friends'
                ? tr('Tu ne suis encore personne. Cherche le pseudo d’un ami ci-dessus.', 'You’re not following anyone yet. Search for a friend’s username above.')
                : tr('Personne n’a encore joué. Sois le premier !', 'Nobody has played yet. Be the first!')}
            </Text>
            )
          }
          renderItem={({ item, index }) => {
            const isMe = item.user_id === myId;
            return (
              <Animated.View entering={rowEntering(index)} style={[styles.row, isMe && styles.rowMe]}>
                <Text style={styles.rank}>{ranks[index + 3]}</Text>
                <View style={styles.player}>
                  <PlayerName username={item.username} avatar={item.avatar} title={item.title} isMe={isMe} isTester={item.is_tester} />
                  <Text style={styles.details}>
                    ✦ {item.fragments_count} {tr(item.fragments_count > 1 ? 'fragments' : 'fragment', item.fragments_count === 1 ? 'shard' : 'shards')}
                    {item.streak >= 2 ? `  ·  🔥 ${tr(`${item.streak} jours d'affilée`, `${item.streak}-day streak`)}` : ''}
                  </Text>
                </View>
                <View style={styles.right}>
                  <Text style={styles.score}>{item.total_score.toLocaleString(locale)}</Text>
                  {!isMe && (
                    <FollowButton followed={following.has(item.user_id)} onPress={() => toggleFollow(item.user_id)} small />
                  )}
                </View>
              </Animated.View>
            );
          }}
        />
      )}
    </View>
  );
}

// Les premières lignes du classement arrivent l'une après l'autre (les suivantes, au défilement, sans attendre)
const rowEntering = (index: number) => (index < 15 ? FadeInRight.duration(320).delay(350 + index * 45) : undefined);

function FollowButton({ followed, onPress, small }: { followed: boolean; onPress: () => void; small?: boolean }) {
  const { tr } = useI18n();
  return (
    <Pressable onPress={onPress} hitSlop={6} style={[styles.followButton, followed && styles.followButtonOn, small && styles.followButtonSmall]}>
      <Text style={[styles.followText, followed && styles.followTextOn]}>{followed ? tr('✓ Suivi', '✓ Following') : tr('+ Suivre', '+ Follow')}</Text>
    </Pressable>
  );
}

// Recherche d'un joueur par pseudo (dès 2 lettres), pour le suivre
function UserSearch({ following, onToggleFollow }: { following: Set<string>; onToggleFollow: (userId: string) => void }) {
  const { tr } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    // Petite attente pour ne pas interroger le serveur à chaque lettre tapée
    const timer = setTimeout(() => {
      searchUsers(trimmed)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <View style={styles.search}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={tr('🔎 Rechercher un joueur par pseudo', '🔎 Search for a player by username')}
        placeholderTextColor="#8ea6c0"
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.searchInput}
      />
      {searching && <ActivityIndicator style={styles.searchLoader} color="#7c3aed" size="small" />}
      {!searching && query.trim().length >= 2 && results.length === 0 && (
        <Text style={styles.searchEmpty}>{tr('Aucun joueur trouvé.', 'No player found.')}</Text>
      )}
      {results.map((user) => (
        <View key={user.user_id} style={styles.searchRow}>
          <Text style={styles.searchName} numberOfLines={1}>
            {user.username}
          </Text>
          <FollowButton followed={following.has(user.user_id)} onPress={() => onToggleFollow(user.user_id)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0c1521',
  },
  column: pageColumn(16),
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
  },
  legend: {
    fontSize: 10,
    color: '#8ea6c0',
    marginTop: 4,
  },
  segmentedTabs: {
    marginBottom: 12,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#16233a',
    borderRadius: 12,
    padding: 4,
    marginTop: 12,
    marginBottom: 12,
    gap: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: '#2e1a5c',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8ea6c0',
  },
  segmentTextActive: {
    color: '#c4b5fd',
  },
  search: {
    marginBottom: 12,
    gap: 6,
  },
  searchInput: {
    backgroundColor: '#16233a',
    borderWidth: 1,
    borderColor: '#3a5a82',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#fff',
  },
  searchLoader: {
    marginVertical: 6,
  },
  searchEmpty: {
    fontSize: 12,
    color: '#8ea6c0',
    textAlign: 'center',
    marginVertical: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#16233a',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 10,
  },
  searchName: {
    flex: 1,
    fontSize: 14,
    color: '#fff',
    fontWeight: '600',
  },
  loader: {
    marginTop: 40,
  },
  centered: {
    alignItems: 'center',
    marginTop: 40,
  },
  list: {
    gap: 8,
    paddingBottom: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16233a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2c4262',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 12,
  },
  rowMe: {
    borderColor: '#7c3aed',
    backgroundColor: '#221647',
  },
  rank: {
    width: 28,
    fontSize: 16,
    fontWeight: '700',
    color: '#b7c8da',
    textAlign: 'center',
  },
  player: {
    flex: 1,
  },
  todayHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  todayHint: {
    fontSize: 11,
    fontWeight: '400',
    color: '#8ea6c0',
  },
  details: {
    fontSize: 11,
    color: '#8ea6c0',
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end',
    gap: 6,
  },
  score: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fbbf24',
  },
  followButton: {
    borderWidth: 1,
    borderColor: '#7c3aed',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  followButtonSmall: {
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  followButtonOn: {
    backgroundColor: '#2e1a5c',
    borderColor: '#5b45a0',
  },
  followText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#a78bfa',
  },
  followTextOn: {
    color: '#b7c8da',
  },
  empty: {
    fontSize: 13,
    color: '#8ea6c0',
    textAlign: 'center',
    marginTop: 24,
  },
  retry: {
    marginTop: 12,
    backgroundColor: '#243a5a',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  retryText: {
    color: '#b7c8da',
    fontWeight: '600',
  },
});
