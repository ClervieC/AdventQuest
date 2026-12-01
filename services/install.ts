import { Platform } from 'react-native';
import { isIOS } from './push';

// Installer le site sur l'écran d'accueil (appli « PWA ») : plein écran, et notifications possibles sur iPhone.
// - Android (Chrome, Edge, Samsung Internet...) : le navigateur envoie « beforeinstallprompt » ; on le garde pour
//   afficher la vraie fenêtre d'installation quand le joueur touche notre bouton.
// - iPhone / iPad : pas de bouton possible, il faut passer par Partager → « Sur l'écran d'accueil » (petit guide).

export type InstallMode = 'prompt' | 'ios' | 'android-manual' | 'none';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

// Branché dès le chargement du module (importé par app/_layout) : l'événement arrive tôt, une seule fois
if (isWeb) {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // pas de bandeau automatique : on le propose au bon moment (après une victoire)
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

/** Appelle `onChange` quand l'installation devient possible (ou vient d'être faite) */
export function subscribeInstall(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** Ouvert depuis l'icône de l'écran d'accueil (déjà installé) */
export function isStandalone(): boolean {
  if (!isWeb) return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** Comment proposer l'installation sur cet appareil ('none' : appli native, ordinateur ou déjà installé) */
export function installMode(): InstallMode {
  if (!isWeb || isStandalone()) return 'none';
  if (deferred) return 'prompt';
  const device = { userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 };
  if (isIOS(device)) return 'ios';
  if (/Android/i.test(navigator.userAgent)) return 'android-manual';
  return 'none';
}

/** Android : ouvre la fenêtre d'installation du navigateur. true si le joueur a accepté. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  deferred = null; // l'événement ne sert qu'une fois
  await event.prompt();
  const { outcome } = await event.userChoice;
  notify();
  return outcome === 'accepted';
}

// « Plus tard » : on ne redemande pas avant quelques jours
const DISMISS_KEY = 'adventquest.installDismissedAt';
const DISMISS_DAYS = 3;

export function installDismissed(now: number = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    return at > 0 && now - at < DISMISS_DAYS * 24 * 3600 * 1000;
  } catch {
    return false;
  }
}

export function dismissInstall(now: number = Date.now()): void {
  try {
    localStorage.setItem(DISMISS_KEY, String(now));
  } catch {
    // stockage indisponible : la carte reviendra à la prochaine victoire
  }
}
