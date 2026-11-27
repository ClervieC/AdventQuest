import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GameWrapper } from '../../components/GameWrapper';
import { FriendsRecords } from '../../components/FriendsRecords';
import { ARCADE_GAMES, arcadeRecord, arcadeRecordKey, arcadeRecordKeys, getArcadeGame, SUDOKU_LEVELS, SudokuLevel } from '../../constants/arcade';
import { TUTORIALS } from '../../constants/tutorials';
import { GAME_COMPONENTS, PRELOADED_GAMES } from '../../games/registry';
import { WeekendBoard, useWeekendChallenge } from '../../components/WeekendChallenge';
import { submitWeekendScore } from '../../services/api';
import { useI18n } from '../../services/i18n';
import { parseChallenge } from '../../services/share';
import { useAchievementsStore } from '../../store/achievementsStore';
import { useGameStore } from '../../store/gameStore';
import { useRecordsStore } from '../../store/recordsStore';

// Un jeu de l'onglet Jeux : partie sans fin (ou par niveaux), rejouable à l'infini, record personnel.
// Sudoku : ?level=easy|medium|hard|very_hard · défi d'un ami : ?defi=<score>&de=<pseudo> · défi du week-end : ?weekend=1
export async function generateStaticParams(): Promise<{ id: string }[]> {
  return ARCADE_GAMES.map((g) => ({ id: g.id }));
}

export default function ArcadeGameScreen() {
  const { id, level, defi, de, weekend } = useLocalSearchParams<{ id: string; level?: string; defi?: string; de?: string; weekend?: string }>();
  const challenge = parseChallenge(defi, de);
  // Défi du week-end : seulement si ce jeu est bien le jeu du défi en cours
  const { challenge: weekendChallenge } = useWeekendChallenge();
  const isWeekend = weekend === '1' && weekendChallenge?.game === id;
  const setFlag = useAchievementsStore((state) => state.setFlag);
  const { tr, l } = useI18n();
  const days = useGameStore((state) => state.days);
  const records = useRecordsStore((state) => state.records);
  const game = getArcadeGame(id);

  if (!game) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>{tr('Jeu introuvable.', 'Game not found.')}</Text>
        <Pressable style={styles.backButton} onPress={() => (router.canGoBack() ? router.back() : router.replace('/games'))}>
          <Text style={styles.backButtonText}>{tr('Retour aux jeux', 'Back to the games')}</Text>
        </Pressable>
      </View>
    );
  }

  const sudokuLevel = game.game === 'sudoku' ? SUDOKU_LEVELS.find((s) => s.level === level) ?? SUDOKU_LEVELS[1] : undefined;
  const levelId: SudokuLevel | undefined = sudokuLevel?.level;
  const GameComponent = GAME_COMPONENTS[game.game];
  const name = l(game.name) + (sudokuLevel ? ` · ${l(sudokuLevel.label)}` : '');
  const calendarRecord = arcadeRecord(game, records, (day) => days[day]?.bestScore ?? 0, levelId);

  return (
    <GameWrapper
      day={game.unlockDay}
      fragmentName={name}
      fragmentIcon={game.icon}
      storyIntro={l(game.description)}
      tutorial={TUTORIALS[game.game]}
      arcade
      recordKey={arcadeRecordKey(game.id, levelId)}
      recordFloor={calendarRecord}
      introExtra={
        <>
          {isWeekend && weekendChallenge && (
            <View style={styles.weekendBox}>
              <Text style={styles.weekendTitle}>
                {weekendChallenge.preview ? tr('🧪 Défi du week-end (aperçu)', '🧪 Weekend challenge (preview)') : tr('🏁 Défi du week-end', '🏁 Weekend challenge')}
              </Text>
              <WeekendBoard weekKey={weekendChallenge.week_key} />
            </View>
          )}
          <FriendsRecords recordKeys={arcadeRecordKeys(game, levelId)} />
        </>
      }
      challenge={challenge}
      challengePath={`/arcade/${game.id}`}
      onResult={(result) => {
        // Défi du week-end : chaque partie est envoyée (le serveur garde la meilleure) ; pas en aperçu
        if (!isWeekend || !weekendChallenge || weekendChallenge.preview || result.score <= 0) return;
        setFlag('weekend');
        submitWeekendScore(weekendChallenge.week_key, result.score).catch(() => {});
      }}
    >
      {(gameProps) =>
        PRELOADED_GAMES.has(game.game) || gameProps.isStarted ? (
          <GameComponent
            {...gameProps}
            arcade
            difficulty={levelId ?? game.difficulty}
            saveId={levelId ? `arcade-${game.id}-${levelId}` : `arcade-${game.id}`}
          />
        ) : null
      }
    </GameWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0c1521',
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    color: '#b7c8da',
    fontSize: 13,
    textAlign: 'center',
  },
  weekendBox: {
    marginTop: 14,
    backgroundColor: '#2a1608',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fbbf24',
    padding: 12,
    gap: 8,
  },
  weekendTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#fbbf24',
  },
  backButton: {
    backgroundColor: '#243a5a',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 24,
  },
  backButtonText: {
    color: '#b7c8da',
    fontSize: 14,
    fontWeight: '600',
  },
});
