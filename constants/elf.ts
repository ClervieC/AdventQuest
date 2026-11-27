import type { Localized } from '../services/i18n';
import { currentStreak, DayProgressLike, daysToNextStreakReward } from './badges';
import { DAYS_CONFIG } from './days';
import { getZoneForDay, ZoneId } from './zones';

// Grelot, le lutin narrateur : le seul lutin resté fidèle au Cœur de Noël quand Grimnoir a ensorcelé les autres.
// Il raconte l'histoire sur l'accueil, présente chaque jeu et réagit aux résultats.
// Ici : seulement ses répliques (fonctions pures, testées dans elf.test.ts).

export const ELF_NAME: Localized = { fr: 'Grelot', en: 'Jingle' };

export type ElfMood = 'happy' | 'cheer' | 'sad' | 'think';

export interface ElfLine {
  text: Localized;
  mood: ElfMood;
}

export interface HomeContext {
  currentDay: number; // 0 = pas commencé, 1..24, 25 = fini
  days: Record<number, DayProgressLike>;
  username: string | null;
  newZone: boolean; // première visite du joueur dans la zone du jour : Grelot commence par la raconter
}

const FRAGMENT_THRESHOLD = 12;

const both = (fr: string, en: string): Localized => ({ fr, en });

/** Les tirades de Grelot sur l'accueil, la plus importante d'abord (toucher Grelot passe à la suivante) */
export function homeLines({ currentDay, days, username, newZone }: HomeContext): ElfLine[] {
  const name = username ?? '';
  const hello = both(name ? `Salut ${name} ! ` : 'Salut ! ', name ? `Hi ${name}! ` : 'Hi! ');
  const fragments = Object.values(days).filter((d) => d.fragmentWon).length;
  const lines: ElfLine[] = [];

  if (currentDay < 1) {
    lines.push({
      mood: 'happy',
      text: both(
        `${hello.fr}Moi, c’est Grelot, le dernier lutin resté fidèle au Cœur de Noël. Grimnoir l’a brisé en 24 fragments… Rendez-vous le 1er décembre à minuit pour partir à leur recherche !`,
        `${hello.en}I’m Jingle, the last elf still loyal to the Heart of Christmas. Grimnoir shattered it into 24 shards… Meet me on 1 December at midnight to go looking for them!`
      ),
    });
    lines.push({
      mood: 'think',
      text: both(
        'Chaque jour, une case s’ouvrira avec un mini-jeu. Gagne-le et le fragment est à toi !',
        'Every day, a door will open with a mini-game. Win it and the shard is yours!'
      ),
    });
    return lines;
  }

  if (currentDay > 24) {
    lines.push(
      fragments >= 24
        ? {
            mood: 'cheer',
            text: both(
              'Les 24 fragments ! Le Cœur de Noël brille à nouveau, et c’est grâce à toi. Merci, Gardien !',
              'All 24 shards! The Heart of Christmas shines again, and it’s all thanks to you. Thank you, Keeper!'
            ),
          }
        : {
            mood: 'happy',
            text: both(
              `L’Avent est terminé ! Tu as rapporté ${fragments} fragment${fragments > 1 ? 's' : ''} au Cœur de Noël. Merci d’avoir été notre Gardien !`,
              `Advent is over! You brought ${fragments} shard${fragments === 1 ? '' : 's'} back to the Heart of Christmas. Thank you for being our Keeper!`
            ),
          }
    );
    lines.push({
      mood: 'think',
      text: both('Tu peux rejouer toutes les cases pour t’entraîner, et les jeux restent dans l’onglet Jeux.', 'You can replay every door for practice, and the games stay in the Games tab.'),
    });
    return lines;
  }

  const config = DAYS_CONFIG.find((c) => c.day === currentDay);
  const zone = getZoneForDay(currentDay);
  const today = days[currentDay];
  const zoneLine: ElfLine = {
    mood: currentDay === 24 ? 'think' : 'happy',
    text: both(`${zone.icon} ${zone.name.fr} · ${zone.banner.fr}`, `${zone.icon} ${zone.name.en} · ${zone.banner.en}`),
  };

  // Arrivée dans une nouvelle zone : l'histoire d'abord
  if (newZone) lines.push(zoneLine);

  if (today?.fragmentWon) {
    lines.push(
      currentDay === 24
        ? {
            mood: 'cheer',
            text: both(`${hello.fr}Tu as vaincu Grimnoir ! Le Cœur de Noël bat de nouveau. Tu es un vrai Gardien des Fêtes !`, `${hello.en}You defeated Grimnoir! The Heart of Christmas is beating again. You’re a true Keeper of the Holidays!`),
          }
        : {
            mood: 'cheer',
            text: both(
              `${hello.fr}Fragment du jour récupéré : ${config?.fragmentIcon ?? '✨'} ${config?.fragmentName.fr ?? ''} ! Reviens demain à minuit pour la case ${currentDay + 1}.`,
              `${hello.en}Today’s shard recovered: ${config?.fragmentIcon ?? '✨'} ${config?.fragmentName.en ?? ''}! Come back tomorrow at midnight for door ${currentDay + 1}.`
            ),
          }
    );
  } else if (today && today.attempts > 0) {
    lines.push({
      mood: 'think',
      text: both(
        `${hello.fr}Le jour ${currentDay} te résiste ? Pas de panique : tu peux réessayer autant que tu veux jusqu’à minuit. Tu ne perds rien à rater !`,
        `${hello.en}Day ${currentDay} giving you trouble? Don’t panic: you can try again as often as you like until midnight. Failing costs you nothing!`
      ),
    });
  } else if (currentDay === 24) {
    lines.push({
      mood: 'think',
      text:
        fragments >= FRAGMENT_THRESHOLD
          ? both(`${hello.fr}C’est le grand jour : Grimnoir t’attend dans la Salle du Cœur. Tu as ${fragments} fragments, le portail s’ouvrira pour toi !`, `${hello.en}This is the big day: Grimnoir awaits you in the Hall of the Heart. You have ${fragments} shards, the portal will open for you!`)
          : both(`${hello.fr}C’est le grand jour… mais le portail de Grimnoir ne s’ouvre qu’avec ${FRAGMENT_THRESHOLD} fragments, et tu en as ${fragments}.`, `${hello.en}This is the big day… but Grimnoir’s portal only opens with ${FRAGMENT_THRESHOLD} shards, and you have ${fragments}.`),
    });
  } else {
    lines.push({
      mood: 'happy',
      text: both(
        `${hello.fr}La case ${currentDay} est ouverte ! ${config?.fragmentIcon ?? '🎁'} ${config?.fragmentName.fr ?? ''} t’attend. Touche-la vite !`,
        `${hello.en}Door ${currentDay} is open! ${config?.fragmentIcon ?? '🎁'} ${config?.fragmentName.en ?? ''} is waiting for you. Tap it quick!`
      ),
    });
  }

  const streak = currentStreak(days, currentDay);
  if (streak >= 2) {
    const left = daysToNextStreakReward(streak);
    lines.push({
      mood: 'cheer',
      text: both(
        `🔥 ${streak} jours gagnés d’affilée ! Encore ${left} et je te glisse un hint en cadeau.`,
        `🔥 ${streak} days won in a row! ${left} more and I’ll slip you a free hint.`
      ),
    });
  }

  if (!newZone) lines.push(zoneLine);

  if (currentDay < 24 && fragments < FRAGMENT_THRESHOLD) {
    lines.push({
      mood: 'think',
      text: both(
        `Tu as ${fragments} fragment${fragments > 1 ? 's' : ''} sur 24. Avec ${FRAGMENT_THRESHOLD}, tu pourras affronter Grimnoir le jour 24.`,
        `You have ${fragments} shard${fragments === 1 ? '' : 's'} out of 24. With ${FRAGMENT_THRESHOLD}, you’ll be able to face Grimnoir on day 24.`
      ),
    });
  }

  lines.push(TIPS[currentDay % TIPS.length]);
  return lines;
}

const TIPS: ElfLine[] = [
  { mood: 'think', text: both('Astuce : un hint peut te sauver dans un jeu difficile. Tu en gagnes un à chaque fragment.', 'Tip: a hint can save you in a hard game. You earn one with every shard.') },
  { mood: 'happy', text: both('Après une partie, touche « ⚔️ Défier un ami » : je lui porterai ton score !', 'After a game, tap “⚔️ Challenge a friend”: I’ll deliver your score to them!') },
  { mood: 'happy', text: both('Dans l’onglet Jeux, tu peux rejouer les jeux déjà débloqués, juste pour le plaisir.', 'In the Games tab, you can replay the games you’ve unlocked, just for fun.') },
  { mood: 'think', text: both('Termine une zone entière pour gagner un avatar spécial au classement.', 'Finish a whole zone to win a special avatar for the leaderboard.') },
];

/** Réaction de Grelot à la fin d'une partie (variée, mais stable pour une même partie) */
export function resultLine(opts: { success: boolean; day: number; attempts: number; newRecord: boolean; practice: boolean; boss: boolean }): ElfLine {
  const pick = <T,>(list: T[]) => list[(opts.day + opts.attempts) % list.length];
  if (opts.success && opts.boss) {
    return { mood: 'cheer', text: both('GRIMNOIR EST VAINCU ! Le Cœur de Noël est sauvé, je n’en reviens pas !', 'GRIMNOIR IS DEFEATED! The Heart of Christmas is saved, I can’t believe it!') };
  }
  if (opts.success && opts.newRecord) {
    return { mood: 'cheer', text: both('Nouveau record ! Je l’écris tout de suite dans le grand livre des lutins.', 'New record! I’m writing it in the great elf ledger right away.') };
  }
  if (opts.success && opts.practice) {
    return pick([
      { mood: 'cheer', text: both('Joli ! Tu deviens redoutable.', 'Nice! You’re getting formidable.') },
      { mood: 'happy', text: both('Bien joué ! Encore une ?', 'Well played! One more?') },
    ]);
  }
  if (opts.success) {
    return pick([
      { mood: 'cheer', text: both('Youpi ! Un fragment de plus pour le Cœur de Noël !', 'Hooray! One more shard for the Heart of Christmas!') },
      { mood: 'cheer', text: both('Bravo, Gardien ! Grimnoir ne va pas aimer ça du tout.', 'Well done, Keeper! Grimnoir won’t like that one bit.') },
      { mood: 'cheer', text: both('Quel talent ! Je sens le Cœur de Noël se réchauffer.', 'What talent! I can feel the Heart of Christmas warming up.') },
    ]);
  }
  return pick([
    { mood: 'sad', text: both('Oh non… Mais ce n’est pas grave : rien de perdu, on réessaie ?', 'Oh no… But it’s okay: nothing lost, shall we try again?') },
    { mood: 'sad', text: both('Presque ! Respire un grand coup et retente ta chance.', 'Almost! Take a deep breath and give it another go.') },
    { mood: 'think', text: both('Grimnoir ricane… mais plus pour longtemps. Allez, encore un essai !', 'Grimnoir is sniggering… but not for long. Come on, one more try!') },
  ]);
}

/** Zones déjà racontées par Grelot (pour ne raconter l'arrivée qu'une fois) */
export function isNewZone(seen: ZoneId[], currentDay: number): boolean {
  if (currentDay < 1 || currentDay > 24) return false;
  return !seen.includes(getZoneForDay(currentDay).id);
}
