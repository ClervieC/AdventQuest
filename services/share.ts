import { Platform, Share } from 'react-native';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'error';

/** Adresse publique du site (liens partagés depuis l'appli native) */
export const SITE_URL = 'https://advent-quest.vercel.app';

/** Adresse du site pour les liens partagés : celle de la page sur le web, l'adresse publique dans l'appli native */
export function siteUrl(): string | null {
  return Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : SITE_URL;
}

/**
 * Partage un texte : menu de partage du téléphone (WhatsApp, SMS...) quand il existe,
 * sinon copie dans le presse-papiers (ordi).
 * `url` : lien partagé à part (champ « url » du menu de partage) pour qu'il reste cliquable dans toutes les applis.
 */
export async function shareText(text: string, title = 'AdventQuest', url?: string): Promise<ShareOutcome> {
  const full = url ? `${text}\n${url}` : text;
  try {
    if (Platform.OS !== 'web') {
      const result = await Share.share({ message: full, title });
      return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
    }
    const nav = navigator as Navigator & { share?: (data: { text: string; title?: string; url?: string }) => Promise<void> };
    if (nav.share) {
      await nav.share(url ? { title, text, url } : { title, text });
      return 'shared';
    }
    await navigator.clipboard.writeText(full);
    return 'copied';
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
    return 'error';
  }
}

/**
 * Défi reçu par lien (`?defi=1850&de=Clervie`) : le lien vient de l'extérieur, on le valide
 * (score entier raisonnable, pseudo court sans caractères de contrôle). null si le lien n'est pas un défi valable.
 */
export function parseChallenge(score: unknown, from: unknown): { score: number; from: string } | null {
  const value = typeof score === 'string' && /^\d{1,8}$/.test(score) ? Number(score) : NaN;
  if (!Number.isFinite(value) || value <= 0) return null;
  const name = typeof from === 'string' ? from.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20) : '';
  return { score: value, from: name }; // pseudo vide : l'écran affiche « Un ami »
}
