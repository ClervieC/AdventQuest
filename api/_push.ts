// Contenu des notifications push (partagé par api/daily-push.ts, testé dans _push.test.ts).
// Les fichiers commençant par « _ » ne sont pas des adresses Vercel : seulement du code importé.

export type Slot = 'morning' | 'evening';

/** Un abonnement et l'avancée du joueur, tels que renvoyés par la fonction SQL push_targets() */
export interface PushTarget {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: string;
  day: number;
  won_today: boolean;
  streak: number;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Série à partir de laquelle on parle de « série » (1 jour, ce n'en est pas vraiment une) */
export const STREAK_MIN = 2;

const plural = (n: number, fr: boolean) => (n > 1 ? 's' : fr ? '' : '');

/**
 * Message à envoyer à un joueur, ou null s'il n'y a rien à lui dire :
 * - matin (8 h) : la case du jour est ouverte (et sa série en cours, s'il en a une) ;
 * - soir (19 h) : rappel s'il a une série et n'a pas encore gagné le jour.
 * Rien hors saison (jour 0 ou 25) ni si le jour est déjà gagné.
 */
export function buildMessage(target: PushTarget, slot: Slot): PushMessage | null {
  const { day, streak } = target;
  if (day < 1 || day > 24 || target.won_today) return null;
  const fr = target.locale !== 'en';
  const url = `/game/${day}`;
  const tag = `day-${day}`; // le rappel du soir remplace la notification du matin
  const hasStreak = streak >= STREAK_MIN;

  if (slot === 'morning') {
    const title = fr ? `🎁 Jour ${day} : ta case est ouverte !` : `🎁 Day ${day}: your door is open!`;
    let body: string;
    if (hasStreak) {
      body = fr
        ? `🔥 Série de ${streak} jours en cours : ne la perds pas !`
        : `🔥 ${streak}-day streak going: don’t lose it!`;
    } else if (day === 24) {
      body = fr ? 'Dernier jour : le portail de Grimnoir est ouvert !' : 'Last day: Grimnoir’s portal is open!';
    } else {
      body = fr ? 'Un nouveau mini-jeu t’attend dans le calendrier.' : 'A new mini-game is waiting in the calendar.';
    }
    return { title, body, url, tag };
  }

  if (!hasStreak) return null;
  return {
    title: fr ? `🔥 Ne perds pas ta série de ${streak} jour${plural(streak, true)} !` : `🔥 Don’t lose your ${streak}-day streak!`,
    body: fr ? `Il te reste jusqu’à minuit pour gagner le jour ${day}.` : `You have until midnight to win day ${day}.`,
    url,
    tag,
  };
}

/** Notification de test (bouton réservé à l'admin dans le profil) */
export function testMessage(locale: string): PushMessage {
  const fr = locale !== 'en';
  return {
    title: fr ? '🔔 Notification de test' : '🔔 Test notification',
    body: fr ? 'Les notifications AdventQuest marchent sur cet appareil.' : 'AdventQuest notifications work on this device.',
    url: '/profile',
    tag: 'test',
  };
}

/** Comparaison en temps constant (secret du cron) */
export function sameSecret(received: string | null | undefined, expected: string | undefined): boolean {
  if (!received || !expected || received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < received.length; i++) diff |= received.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
