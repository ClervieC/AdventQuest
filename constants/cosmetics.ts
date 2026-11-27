import type { Localized } from '../services/i18n';
import type { BadgeId } from './badges';

// Avatars et titres affichés à côté du pseudo dans les classements. Chacun se débloque avec un badge
// (sauf ceux de départ). Le serveur ne garde que la clé (ex. 'elf') : l'appli la traduit en emoji / texte.

export interface Avatar {
  id: string;
  emoji: string;
  badge?: BadgeId; // badge qui le débloque (aucun = disponible dès le départ)
}

export interface Title {
  id: string;
  label: Localized;
  badge?: BadgeId;
}

export const AVATARS: Avatar[] = [
  { id: 'santa', emoji: '🎅' },
  { id: 'snowman', emoji: '☃️' },
  { id: 'elf', emoji: '🧝', badge: 'first_shard' },
  { id: 'reindeer', emoji: '🦌', badge: 'streak_3' },
  { id: 'tree', emoji: '🎄', badge: 'zone_village' },
  { id: 'fox', emoji: '🦊', badge: 'zone_forest' },
  { id: 'penguin', emoji: '🐧', badge: 'zone_caves' },
  { id: 'dragon', emoji: '🐉', badge: 'zone_citadel' },
  { id: 'eagle', emoji: '🦅', badge: 'zone_bridge' },
  { id: 'crown', emoji: '👑', badge: 'zone_heart' },
  { id: 'star', emoji: '🌟', badge: 'perfect' },
  { id: 'rocket', emoji: '🚀', badge: 'bonus_max' },
  { id: 'turtle', emoji: '🐢', badge: 'persistent' },
  { id: 'owl', emoji: '🦉', badge: 'night_owl' },
  { id: 'ninja', emoji: '🥷', badge: 'challenger' },
  { id: 'polar_bear', emoji: '🐻‍❄️', badge: 'weekend' },
  { id: 'angel', emoji: '😇', badge: 'shards_24' },
];

export const TITLES: Title[] = [
  { id: 'apprentice', label: { fr: 'Apprenti lutin', en: 'Apprentice elf' } },
  { id: 'explorer', label: { fr: 'Explorateur', en: 'Explorer' }, badge: 'shards_6' },
  { id: 'elf_chief', label: { fr: 'Lutin en chef', en: 'Head elf' }, badge: 'shards_12' },
  { id: 'flame', label: { fr: 'Flamme éternelle', en: 'Eternal flame' }, badge: 'streak_7' },
  { id: 'unstoppable', label: { fr: 'Tempête de neige', en: 'Snowstorm' }, badge: 'streak_12' },
  { id: 'sharpshooter', label: { fr: 'Tireur d’élite', en: 'Sharpshooter' }, badge: 'first_try_5' },
  { id: 'perfectionist', label: { fr: 'Perfectionniste', en: 'Perfectionist' }, badge: 'perfect' },
  { id: 'stubborn', label: { fr: 'Tête de mule', en: 'Stubborn mule' }, badge: 'persistent' },
  { id: 'night', label: { fr: 'Créature de la nuit', en: 'Creature of the night' }, badge: 'night_owl' },
  { id: 'duelist', label: { fr: 'Duelliste', en: 'Duelist' }, badge: 'challenge_won' },
  { id: 'champion', label: { fr: 'Champion du week-end', en: 'Weekend champion' }, badge: 'weekend' },
  { id: 'collector', label: { fr: 'Collectionneur', en: 'Collector' }, badge: 'points_20k' },
  { id: 'guardian', label: { fr: 'Gardien des Fêtes', en: 'Keeper of the Holidays' }, badge: 'shards_24' },
];

export const avatarEmoji = (id: string | null | undefined): string | null => AVATARS.find((a) => a.id === id)?.emoji ?? null;
export const titleLabel = (id: string | null | undefined): Localized | null => TITLES.find((t) => t.id === id)?.label ?? null;

/** Débloqué si sans badge requis, ou si le badge est obtenu */
export const isUnlocked = (item: { badge?: BadgeId }, earned: readonly string[]): boolean => !item.badge || earned.includes(item.badge);
