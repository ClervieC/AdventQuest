import { create } from 'zustand';
import {
  ApiError,
  consumeHint,
  createProfile,
  deleteMyAccount,
  ensureSession,
  AuthProvider,
  completeOAuthRedirect,
  fetchPlayerState,
  getAuthProvider,
  getDeviceTimezone,
  hasProtectedAccount,
  loginWithUsername,
  logout as apiLogout,
  PlayerState,
  protectAccount as apiProtectAccount,
  linkGoogleAccount,
  signInWithGoogle as apiSignInWithGoogle,
  Role,
  setCosmetics as apiSetCosmetics,
  submitAttempt,
} from '../services/api';
import { getI18n } from '../services/i18n';
import { clearLastState, loadLastState, saveLastState } from '../services/offlineState';
import { loadPendingAttempts, PendingAttempt, savePendingAttempts } from '../services/pendingAttempts';
import { disablePush } from '../services/push';

export interface DayState {
  fragmentWon: boolean;
  bestScore: number;
  attempts: number;
}

// loading : connexion au serveur · needs_profile : choisir un pseudo · ready : on joue · error : serveur injoignable
export type SyncStatus = 'loading' | 'needs_profile' | 'ready' | 'error';

interface GameStore {
  status: SyncStatus;
  errorMessage: string | null;
  username: string | null;
  timezone: string | null;
  role: Role;
  testerDays: number[];
  hasAccount: boolean; // true = protégé par un mot de passe ou Google (connectable sur d'autres appareils)
  authProvider: AuthProvider | null; // comment le joueur est connecté
  oauthError: string | null; // retour de Google refusé (affiché sur l'écran de connexion)
  offline: boolean; // serveur injoignable : on joue sur le dernier état connu, les parties partiront plus tard
  passwordSetupFailed: boolean; // le mot de passe choisi à l'inscription n'a pas pu être enregistré
  currentDay: number; // 0 = saison pas commencée, 1..24, 25 = saison terminée (vient du serveur)
  hints: number;
  days: Record<number, DayState>;
  avatar: string | null; // avatar choisi (clé de constants/cosmetics.ts)
  title: string | null; // titre choisi
  streakRewards: number; // nombre de hints de série gagnés depuis l'ouverture (pour afficher un message)

  // Lecture
  canPlay: (day: number) => boolean;
  isLocked: (day: number) => boolean;
  totalFragments: () => number;
  bossUnlocked: () => boolean;
  canTest: (day: number) => boolean; // testeur/admin : peut ouvrir ce jour en avance (mode test)

  // Serveur
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  createGoogleProfile: (username: string) => Promise<void>; // 1re connexion Google : choisir son pseudo
  linkGoogle: () => Promise<void>; // compte pseudo + mot de passe : lier un compte Google
  protectAccount: (password: string) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;

  // Actions de jeu
  finishAttempt: (day: number, score: number, success: boolean) => void;
  useHint: () => void;
  setCurrentDay: (day: number) => void;
  setCosmetics: (avatar: string | null, title: string | null) => Promise<void>;
}

export const FRAGMENT_THRESHOLD = 12;
export const BOSS_DAY = 24;

function toDays(progress: PlayerState['progress']): Record<number, DayState> {
  const days: Record<number, DayState> = {};
  for (const p of progress) {
    days[p.day] = { fragmentWon: p.fragment_won, bestScore: p.best_score, attempts: p.attempts };
  }
  return days;
}

// Renvoie au serveur les parties jouées hors ligne. Garde seulement celles qui ont échoué pour cause de réseau.
async function flushPendingAttempts(): Promise<void> {
  const pending = await loadPendingAttempts();
  if (pending.length === 0) return;
  const stillPending: PendingAttempt[] = [];
  for (const attempt of pending) {
    try {
      await submitAttempt(attempt.day, attempt.score, attempt.success);
    } catch (error) {
      // Refus du serveur (jour passé, boss verrouillé...) : la partie est abandonnée, c'est la règle
      if (error instanceof ApiError && error.code === 'network') stillPending.push(attempt);
    }
  }
  await savePendingAttempts(stillPending);
}

export const useGameStore = create<GameStore>((set, get) => {
  const applyServerState = (state: PlayerState) =>
    set({
      status: state.profile ? 'ready' : 'needs_profile',
      errorMessage: null,
      username: state.profile?.username ?? null,
      timezone: state.profile?.timezone ?? null,
      role: state.profile?.role ?? 'player',
      testerDays: state.profile?.tester_days ?? [],
      currentDay: state.current_day,
      hints: state.hints,
      days: toDays(state.progress),
      avatar: state.profile?.avatar ?? null,
      title: state.profile?.title ?? null,
    });

  const sendAttempt = (attempt: PendingAttempt) => {
    submitAttempt(attempt.day, attempt.score, attempt.success)
      .then((result) => {
        // Le serveur fait foi : on remplace le calcul local par le sien
        set((state) => ({
          currentDay: result.current_day,
          hints: result.hints,
          streakRewards: state.streakRewards + (result.streak_reward ? 1 : 0),
          days: {
            ...state.days,
            [result.progress.day]: {
              fragmentWon: result.progress.fragment_won,
              bestScore: result.progress.best_score,
              attempts: result.progress.attempts,
            },
          },
        }));
      })
      .catch(async (error) => {
        if (error instanceof ApiError && error.code === 'network') {
          // Hors ligne : on garde la partie pour la renvoyer plus tard
          const pending = await loadPendingAttempts();
          await savePendingAttempts([...pending, attempt]);
        } else {
          // Refus du serveur (ex. minuit est passé) : on se recale sur son état
          get().refresh();
        }
      });
  };

  return {
    status: 'loading',
    errorMessage: null,
    username: null,
    timezone: null,
    role: 'player',
    testerDays: [],
    hasAccount: false,
    authProvider: null,
    oauthError: null,
    offline: false,
    passwordSetupFailed: false,
    currentDay: 0,
    hints: 0,
    days: {},
    avatar: null,
    title: null,
    streakRewards: 0,

    canPlay: (day) => day === get().currentDay,

    isLocked: (day) => day > get().currentDay,

    totalFragments: () => {
      return Object.values(get().days).filter((d) => d.fragmentWon).length;
    },

    bossUnlocked: () => get().totalFragments() >= FRAGMENT_THRESHOLD,

    canTest: (day) => {
      const { role, testerDays } = get();
      return role === 'admin' || (role === 'tester' && testerDays.includes(day));
    },

    init: async () => {
      set({ status: 'loading', errorMessage: null });
      try {
        // Retour de Google : la session Google remplace la session anonyme de l'appareil
        const oauthError = await completeOAuthRedirect();
        set({ oauthError });
        await ensureSession();
        await flushPendingAttempts();
        const state = await fetchPlayerState();
        applyServerState(state);
        const hasAccount = await hasProtectedAccount();
        set({ hasAccount, authProvider: await getAuthProvider(), offline: false });
        saveLastState(state, hasAccount);
      } catch (error) {
        // Pas de réseau : l'appli s'ouvre quand même sur le dernier état connu de ce joueur
        const isNetwork = !(error instanceof ApiError) || error.code === 'network';
        const snapshot = isNetwork ? await loadLastState() : null;
        if (snapshot) {
          applyServerState(snapshot.state);
          set({ hasAccount: snapshot.hasAccount, offline: true });
          return;
        }
        set({
          status: 'error',
          errorMessage: error instanceof Error ? error.message : getI18n().tr('Serveur injoignable', 'Server unreachable'),
        });
      }
    },

    // Recharge l'état sans écran de chargement (retour au premier plan, changement de jour à minuit...)
    refresh: async () => {
      if (get().status !== 'ready') return;
      try {
        await flushPendingAttempts();
        const state = await fetchPlayerState();
        applyServerState(state);
        set({ offline: false });
        saveLastState(state, get().hasAccount);
      } catch {
        // Pas de réseau : on garde l'état actuel, on réessaiera plus tard
        set({ offline: true });
      }
    },

    // Inscription : pseudo + mot de passe d'un coup (le compte est tout de suite utilisable sur d'autres appareils).
    // Les erreurs de pseudo (déjà pris...) remontent à l'écran d'inscription.
    register: async (username, password) => {
      const state = await createProfile(username, getDeviceTimezone());
      let passwordSaved = false;
      try {
        await apiProtectAccount(state.profile?.username ?? username, password);
        passwordSaved = true;
      } catch {
        // Le profil existe déjà : on laisse jouer, et le Profil proposera de choisir le mot de passe à nouveau
      }
      applyServerState(state);
      set({ hasAccount: passwordSaved, passwordSetupFailed: !passwordSaved });
    },

    // Connexion avec Google : départ vers Google, la suite se fait au retour (init)
    signInWithGoogle: async () => {
      set({ oauthError: null });
      await apiSignInWithGoogle();
    },

    // Lier Google à un compte pseudo + mot de passe : départ vers Google, la suite se fait au retour (init)
    linkGoogle: async () => {
      set({ oauthError: null });
      await linkGoogleAccount();
    },

    // Première connexion avec Google : le compte existe (Google), il ne manque que le pseudo
    createGoogleProfile: async (username) => {
      const state = await createProfile(username, getDeviceTimezone());
      applyServerState(state);
      set({ hasAccount: true, authProvider: 'google', passwordSetupFailed: false });
    },

    // Ajoute un mot de passe au joueur actuel (même joueur : la progression est gardée)
    protectAccount: async (password) => {
      const username = get().username;
      if (!username) return;
      await apiProtectAccount(username, password);
      set({ hasAccount: true, passwordSetupFailed: false });
    },

    // Connexion à un compte existant sur cet appareil, puis chargement de sa progression
    login: async (username, password) => {
      await loginWithUsername(username, password);
      await get().init();
    },

    // Déconnexion (seulement proposée pour un compte protégé) : repart sur un nouveau joueur anonyme
    logout: async () => {
      await disablePush().catch(() => {}); // cet appareil ne reçoit plus les notifications de l'ancien compte
      await apiLogout();
      set({ days: {}, hints: 0, username: null, timezone: null, role: 'player', testerDays: [], hasAccount: false, authProvider: null, offline: false });
      clearLastState(); // l'état gardé hors ligne était celui de l'ancien compte
      await get().init();
    },

    // Suppression définitive du compte (RGPD), puis retour à l'écran d'inscription
    deleteAccount: async () => {
      await disablePush().catch(() => {});
      await deleteMyAccount();
      set({ days: {}, hints: 0, username: null, timezone: null, role: 'player', testerDays: [], hasAccount: false, authProvider: null, offline: false });
      clearLastState(); // l'état gardé hors ligne était celui de l'ancien compte
      await get().init();
    },

    finishAttempt: (day, score, success) => {
      // Jour courant, ou jour de test pour un testeur / admin (le serveur vérifie aussi)
      if (day !== get().currentDay && !get().canTest(day)) return;
      set((state) => {
        const existing = state.days[day] || { fragmentWon: false, bestScore: 0, attempts: 0 };
        return {
          days: {
            ...state.days,
            [day]: {
              fragmentWon: success || existing.fragmentWon,
              bestScore: Math.max(existing.bestScore, score),
              attempts: existing.attempts + 1,
            },
          },
        };
      });
      sendAttempt({ day, score, success });
    },

    useHint: () => {
      set((state) => ({ hints: Math.max(0, state.hints - 1) }));
      consumeHint()
        .then((left) => set({ hints: left }))
        .catch(() => {
          // Hors ligne ou refus : le serveur recalera le compte au prochain chargement
        });
    },

    setCurrentDay: (day) => set({ currentDay: day }),

    // Avatar et titre : affichés tout de suite, puis enregistrés (en cas d'échec, on remet l'ancien choix)
    setCosmetics: async (avatar, title) => {
      const previous = { avatar: get().avatar, title: get().title };
      set({ avatar, title });
      try {
        await apiSetCosmetics(avatar, title);
      } catch (error) {
        set(previous);
        throw error;
      }
    },
  };
});
