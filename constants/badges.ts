import type { Localized } from '../services/i18n';
import { ZONES, ZoneId } from './zones';

// Badges : calculés à partir de la progression (fragments, scores, essais) et de quelques actions mémorisées sur
// l'appareil (jouer après minuit, défier un ami...). Ils débloquent des avatars et des titres (constants/cosmetics.ts).

export interface DayProgressLike {
  fragmentWon: boolean;
  bestScore: number;
  attempts: number;
}

/** Actions mémorisées sur l'appareil (voir store/achievementsStore.ts) */
export type AchievementFlag = 'night_owl' | 'challenger' | 'challenge_won' | 'weekend';

export interface BadgeContext {
  days: Record<number, DayProgressLike>;
  currentDay: number;
  flags: Partial<Record<AchievementFlag, boolean>>;
}

export type BadgeId =
  | 'first_shard'
  | 'shards_6'
  | 'shards_12'
  | 'shards_24'
  | 'first_try_5'
  | 'perfect'
  | 'bonus_max'
  | 'persistent'
  | 'streak_3'
  | 'streak_7'
  | 'streak_12'
  | `zone_${ZoneId}`
  | 'points_20k'
  | AchievementFlag;

export interface Badge {
  id: BadgeId;
  icon: string;
  name: Localized;
  description: Localized;
  earned: (ctx: BadgeContext) => boolean;
}

const won = (ctx: BadgeContext) => Object.values(ctx.days).filter((d) => d.fragmentWon);

/**
 * Série en cours : jours gagnés d'affilée en remontant depuis aujourd'hui (ou hier, si aujourd'hui n'est pas encore
 * gagné). Même calcul que le serveur (refresh_leaderboard).
 */
export function currentStreak(days: Record<number, DayProgressLike>, currentDay: number): number {
  let day = Math.min(currentDay, 24);
  if (day >= 1 && !days[day]?.fragmentWon) day -= 1;
  let streak = 0;
  while (day >= 1 && days[day]?.fragmentWon) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

/** Meilleure série de la saison : la plus longue suite de jours gagnés */
export function bestStreak(days: Record<number, DayProgressLike>): number {
  let best = 0;
  let run = 0;
  for (let day = 1; day <= 24; day++) {
    run = days[day]?.fragmentWon ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Palier de série qui rapporte un hint (voir submit_attempt côté serveur) */
export const STREAK_REWARD_EVERY = 5;

/** Jours qu'il reste à gagner d'affilée avant le prochain hint de série */
export function daysToNextStreakReward(streak: number): number {
  return STREAK_REWARD_EVERY - (streak % STREAK_REWARD_EVERY);
}

/** Une zone est terminée quand tous ses jours sont gagnés */
export function isZoneComplete(days: Record<number, DayProgressLike>, zoneId: ZoneId): boolean {
  const zone = ZONES.find((z) => z.id === zoneId);
  if (!zone) return false;
  for (let day = zone.firstDay; day <= zone.lastDay; day++) if (!days[day]?.fragmentWon) return false;
  return true;
}

const shards = (n: number, icon: string, name: Localized): Badge => ({
  id: (n === 1 ? 'first_shard' : `shards_${n}`) as BadgeId,
  icon,
  name,
  description: n === 1 ? { fr: 'Gagner ton premier fragment.', en: 'Win your first shard.' } : { fr: `Réunir ${n} fragments.`, en: `Collect ${n} shards.` },
  earned: (ctx) => won(ctx).length >= n,
});

const streakBadge = (n: number, icon: string, name: Localized): Badge => ({
  id: `streak_${n}` as BadgeId,
  icon,
  name,
  description: { fr: `Gagner ${n} jours d’affilée.`, en: `Win ${n} days in a row.` },
  earned: (ctx) => bestStreak(ctx.days) >= n,
});

const flagBadge = (id: AchievementFlag, icon: string, name: Localized, description: Localized): Badge => ({
  id,
  icon,
  name,
  description,
  earned: (ctx) => !!ctx.flags[id],
});

export const BADGES: Badge[] = [
  shards(1, '🌟', { fr: 'Premier fragment', en: 'First shard' }),
  shards(6, '✨', { fr: 'Bien parti', en: 'Off to a good start' }),
  shards(12, '🚪', { fr: 'Portail ouvert', en: 'Portal open' }),
  shards(24, '❤️‍🔥', { fr: 'Cœur réparé', en: 'Heart restored' }),
  {
    id: 'first_try_5',
    icon: '🎯',
    name: { fr: 'Du premier coup', en: 'First try' },
    description: { fr: 'Gagner 5 jours dès le premier essai.', en: 'Win 5 days on the first try.' },
    earned: (ctx) => won(ctx).filter((d) => d.attempts === 1).length >= 5,
  },
  {
    id: 'perfect',
    icon: '💯',
    name: { fr: 'Perfection', en: 'Perfection' },
    description: { fr: 'Faire 2 000 points sur un jour.', en: 'Score 2,000 points on a day.' },
    earned: (ctx) => won(ctx).some((d) => d.bestScore >= 2000),
  },
  {
    id: 'bonus_max',
    icon: '🚀',
    name: { fr: 'Au-delà du maximum', en: 'Beyond the max' },
    description: { fr: 'Faire 3 000 points sur un jour (bonus au maximum).', en: 'Score 3,000 points on a day (maximum bonus).' },
    earned: (ctx) => won(ctx).some((d) => d.bestScore >= 3000),
  },
  {
    id: 'persistent',
    icon: '💪',
    name: { fr: 'Persévérant', en: 'Persistent' },
    description: { fr: 'Gagner un jour après au moins 5 essais.', en: 'Win a day after at least 5 tries.' },
    earned: (ctx) => won(ctx).some((d) => d.attempts >= 5),
  },
  streakBadge(3, '🔥', { fr: 'En feu', en: 'On fire' }),
  streakBadge(7, '☄️', { fr: 'Une semaine parfaite', en: 'A perfect week' }),
  streakBadge(12, '🌋', { fr: 'Inarrêtable', en: 'Unstoppable' }),
  ...ZONES.map(
    (zone): Badge => ({
      id: `zone_${zone.id}`,
      icon: zone.icon,
      name: zone.name,
      description: { fr: `Terminer la zone « ${zone.name.fr} ».`, en: `Complete “${zone.name.en}”.` },
      earned: (ctx) => isZoneComplete(ctx.days, zone.id),
    })
  ),
  {
    id: 'points_20k',
    icon: '💰',
    name: { fr: 'Collectionneur', en: 'Collector' },
    description: { fr: 'Atteindre 20 000 points au classement.', en: 'Reach 20,000 leaderboard points.' },
    earned: (ctx) => Object.values(ctx.days).reduce((sum, d) => sum + d.bestScore, 0) >= 20000,
  },
  flagBadge('night_owl', '🦉', { fr: 'Noctambule', en: 'Night owl' }, { fr: 'Jouer la case du jour entre minuit et 1 h.', en: 'Play the day’s door between midnight and 1 am.' }),
  flagBadge('challenger', '⚔️', { fr: 'Provocateur', en: 'Challenger' }, { fr: 'Défier un ami.', en: 'Challenge a friend.' }),
  flagBadge('challenge_won', '🏅', { fr: 'Défi relevé', en: 'Challenge met' }, { fr: 'Battre le score d’un ami qui t’a défié.', en: 'Beat the score of a friend who challenged you.' }),
  flagBadge('weekend', '🏁', { fr: 'Guerrier du week-end', en: 'Weekend warrior' }, { fr: 'Participer à un défi du week-end.', en: 'Take part in a weekend challenge.' }),
];

export function earnedBadges(ctx: BadgeContext): BadgeId[] {
  return BADGES.filter((badge) => badge.earned(ctx)).map((badge) => badge.id);
}

export function getBadge(id: string): Badge | undefined {
  return BADGES.find((badge) => badge.id === id);
}
