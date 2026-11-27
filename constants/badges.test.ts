/// <reference types="jest" />
import { formatRemaining, msUntilMidnight } from '../services/countdown';
import { BADGES, bestStreak, currentStreak, daysToNextStreakReward, earnedBadges, isZoneComplete } from './badges';
import { AVATARS, isUnlocked, TITLES } from './cosmetics';

const win = (score = 1500, attempts = 1) => ({ fragmentWon: true, bestScore: score, attempts });
const lose = (attempts = 1) => ({ fragmentWon: false, bestScore: 0, attempts });

describe('Séries', () => {
  test('série en cours : depuis aujourd’hui, ou hier si aujourd’hui pas encore gagné', () => {
    const days = { 1: win(), 2: win(), 3: win() };
    expect(currentStreak(days, 3)).toBe(3);
    expect(currentStreak(days, 4)).toBe(3); // aujourd'hui (4) pas encore joué
    expect(currentStreak(days, 5)).toBe(0); // hier (4) raté
    expect(currentStreak({ 1: win(), 2: lose(), 3: win() }, 3)).toBe(1);
  });

  test('meilleure série de la saison', () => {
    expect(bestStreak({ 1: win(), 2: win(), 3: lose(), 4: win(), 5: win(), 6: win() })).toBe(3);
  });

  test('jours avant le prochain hint de série', () => {
    expect(daysToNextStreakReward(0)).toBe(5);
    expect(daysToNextStreakReward(3)).toBe(2);
    expect(daysToNextStreakReward(5)).toBe(5);
  });
});

describe('Badges', () => {
  const ctx = (days: Record<number, ReturnType<typeof win>>, flags = {}) => ({ days, currentDay: 24, flags });

  test('aucun badge au départ', () => {
    expect(earnedBadges(ctx({}))).toEqual([]);
  });

  test('fragments, premier coup, perfection, persévérance', () => {
    const days: Record<number, ReturnType<typeof win>> = {};
    for (let d = 1; d <= 6; d++) days[d] = win(1500, 1);
    days[7] = win(2000, 6);
    const earned = earnedBadges(ctx(days));
    expect(earned).toEqual(expect.arrayContaining(['first_shard', 'shards_6', 'first_try_5', 'perfect', 'persistent', 'streak_3', 'streak_7', 'zone_village']));
    expect(earned).not.toContain('shards_12');
    expect(earned).not.toContain('bonus_max');
  });

  test('zone terminée seulement si tous ses jours sont gagnés', () => {
    expect(isZoneComplete({ 1: win(), 2: win(), 3: win(), 4: win(), 5: win() }, 'village')).toBe(true);
    expect(isZoneComplete({ 1: win(), 2: win(), 3: win(), 4: win() }, 'village')).toBe(false);
    expect(isZoneComplete({ 24: win() }, 'heart')).toBe(true);
  });

  test('badges d’actions mémorisées sur l’appareil', () => {
    expect(earnedBadges(ctx({}, { night_owl: true, weekend: true }))).toEqual(['night_owl', 'weekend']);
  });

  test('chaque avatar et titre se débloque avec un badge qui existe', () => {
    const ids = BADGES.map((b) => b.id as string);
    [...AVATARS, ...TITLES].forEach((item) => {
      if (item.badge) expect(ids).toContain(item.badge);
    });
    expect(isUnlocked(AVATARS[0], [])).toBe(true);
    expect(isUnlocked({ badge: 'perfect' }, [])).toBe(false);
    expect(isUnlocked({ badge: 'perfect' }, ['perfect'])).toBe(true);
  });

  test('clés d’avatar et de titre valides pour le serveur (minuscules, chiffres, _)', () => {
    [...AVATARS, ...TITLES].forEach((item) => expect(item.id).toMatch(/^[a-z0-9_]{1,24}$/));
  });
});

describe('Compte à rebours', () => {
  test('heures seulement au-delà d’une heure, puis minutes', () => {
    expect(formatRemaining(5 * 3600e3 + 59 * 60e3)).toBe('5 h');
    expect(formatRemaining(3600e3)).toBe('1 h');
    expect(formatRemaining(59 * 60e3 + 10e3)).toBe('60 min');
    expect(formatRemaining(42 * 60e3)).toBe('42 min');
    expect(formatRemaining(5e3)).toBe('1 min');
  });

  test('temps jusqu’à minuit dans le fuseau du joueur', () => {
    // 1er décembre 2026, 22:30:00 à Paris (UTC+1) = 21:30 UTC → 1 h 30 avant minuit
    const now = Date.UTC(2026, 11, 1, 21, 30, 0);
    expect(msUntilMidnight('Europe/Paris', now)).toBe(90 * 60e3);
    // Même instant à New York (UTC-5) : 16:30 → 7 h 30 avant minuit
    expect(msUntilMidnight('America/New_York', now)).toBe(7.5 * 3600e3);
  });
});
