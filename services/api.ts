// Accès au serveur Supabase. Toutes les écritures passent par des fonctions RPC côté serveur
// (voir supabase/migrations) : l'app ne peut pas tricher en écrivant directement dans les tables.
import { Platform } from 'react-native';
import { supabase } from './supabase';

export interface ServerProgress {
  day: number;
  fragment_won: boolean;
  best_score: number;
  attempts: number;
}

export type Role = 'player' | 'tester' | 'admin';

export interface PlayerProfile {
  id: string;
  username: string;
  timezone: string;
  role?: Role;
  tester_days?: number[]; // jours qu'un testeur peut ouvrir en avance
  avatar?: string | null; // clé d'avatar (voir constants/cosmetics.ts)
  title?: string | null; // clé de titre
}

export interface PlayerState {
  profile: PlayerProfile | null;
  current_day: number; // 0 = saison pas commencée, 1..24 = jour jouable, 25 = saison terminée
  hints: number;
  progress: ServerProgress[];
}

export interface AttemptResult {
  progress: ServerProgress;
  hints: number;
  current_day: number;
  streak?: number; // série en cours après cette partie
  streak_reward?: boolean; // un palier de série vient de rapporter un hint
}

export interface LeaderboardEntry {
  user_id: string;
  username: string;
  total_score: number;
  fragments_count: number;
  streak: number;
  is_tester?: boolean; // testeur ou admin : une partie de son score vient de parties de test (🧪)
  avatar?: string | null;
  title?: string | null;
}

// Codes d'erreur levés par les fonctions SQL (raise exception '...')
export type ApiErrorCode =
  | 'not_authenticated'
  | 'no_profile'
  | 'profile_exists'
  | 'invalid_username'
  | 'username_taken'
  | 'day_not_playable'
  | 'boss_locked'
  | 'no_hint_boss'
  | 'no_hint_left'
  | 'invalid_credentials'
  | 'weak_password'
  | 'email_confirmation_enabled'
  | 'not_admin'
  | 'not_tester'
  | 'empty_feedback'
  | 'too_much_feedback'
  | 'empty_survey'
  | 'survey_closed'
  | 'network';

const KNOWN_CODES: ApiErrorCode[] = [
  'not_authenticated', 'no_profile', 'profile_exists', 'invalid_username', 'username_taken',
  'day_not_playable', 'boss_locked', 'no_hint_boss', 'no_hint_left',
  'invalid_credentials', 'weak_password', 'email_confirmation_enabled', 'not_admin', 'not_tester', 'empty_feedback', 'too_much_feedback', 'empty_survey', 'survey_closed',
];

export class ApiError extends Error {
  constructor(public code: ApiErrorCode, message: string) {
    super(message);
  }
}

function toApiError(error: { message?: string; code?: string } | null | undefined): ApiError {
  const message = error?.message ?? 'Erreur inconnue';
  // Codes d'erreur de Supabase Auth traduits dans nos codes
  if (error?.code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return new ApiError('invalid_credentials', message);
  }
  if (error?.code === 'weak_password' || /password should be/i.test(message)) {
    return new ApiError('weak_password', message);
  }
  if (/error sending|confirmation/i.test(message)) {
    return new ApiError('email_confirmation_enabled', message);
  }
  const code = KNOWN_CODES.find((c) => message.includes(c)) ?? 'network';
  return new ApiError(code, message);
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw toApiError(error);
  return data as T;
}

/** Ouvre (ou reprend) une session anonyme : le joueur n'a ni e-mail ni mot de passe */
export async function ensureSession(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw toApiError(error);
}

/** true si le joueur a protégé son compte (pseudo + mot de passe), false s'il est encore anonyme */
export async function hasProtectedAccount(): Promise<boolean> {
  const { data } = await supabase.auth.getUser();
  return !!data.user && !data.user.is_anonymous;
}

async function loginEmailFor(username: string): Promise<string | null> {
  return rpc<string | null>('get_login_email', { p_username: username });
}

/**
 * Ajoute un mot de passe au joueur anonyme actuel : c'est le même joueur, sa progression est gardée.
 * Supabase exige un e-mail : on utilise l'adresse technique du joueur (jamais montrée, aucun e-mail envoyé).
 */
export async function protectAccount(username: string, password: string): Promise<void> {
  const email = await loginEmailFor(username);
  if (!email) throw new ApiError('no_profile', 'Profil introuvable');

  const withEmail = await supabase.auth.updateUser({ email });
  if (withEmail.error) throw toApiError(withEmail.error);
  // Si « Confirm email » est encore activé dans Supabase, l'adresse reste en attente de confirmation
  if (withEmail.data.user?.email !== email) {
    throw new ApiError('email_confirmation_enabled', 'Désactiver « Confirm email » dans Supabase');
  }
  const withPassword = await supabase.auth.updateUser({ password });
  if (withPassword.error) throw toApiError(withPassword.error);
}

/** Connexion sur un autre appareil avec pseudo + mot de passe (remplace la session anonyme locale) */
export async function loginWithUsername(username: string, password: string): Promise<void> {
  const email = await loginEmailFor(username);
  if (!email) throw new ApiError('invalid_credentials', 'Pseudo inconnu');
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw toApiError(error);
}

export async function logout(): Promise<void> {
  await supabase.auth.signOut();
}

export function fetchPlayerState(): Promise<PlayerState> {
  return rpc<PlayerState>('get_player_state');
}

export function createProfile(username: string, timezone: string): Promise<PlayerState> {
  return rpc<PlayerState>('create_profile', { p_username: username, p_timezone: timezone });
}

export function submitAttempt(day: number, score: number, success: boolean): Promise<AttemptResult> {
  return rpc<AttemptResult>('submit_attempt', { p_day: day, p_score: Math.round(score), p_success: success });
}

/** Consomme un hint côté serveur ; renvoie le nombre restant */
export function consumeHint(): Promise<number> {
  return rpc<number>('use_hint');
}

const LEADERBOARD_COLUMNS = 'user_id, username, total_score, fragments_count, streak, is_tester';
// Avatar et titre : colonnes ajoutées par la migration 20261126000000_gamification.sql
const LEADERBOARD_COLUMNS_FULL = `${LEADERBOARD_COLUMNS}, avatar, title`;
let cosmeticsColumnsMissing = false;
// Départage des égalités : colonne ajoutée par la migration 20261201000001_leaderboard_tiebreak.sql
let tieBreakMissing = false;

/**
 * Ordre du classement : score total, puis fragments, puis série 🔥, puis celui qui a atteint ce score en premier
 * (puis l'identifiant, pour un ordre toujours identique d'une actualisation à l'autre)
 */
function orderLeaderboard<Q extends { order(column: string, options: { ascending: boolean }): Q }>(query: Q): Q {
  const ordered = query
    .order('total_score', { ascending: false })
    .order('fragments_count', { ascending: false })
    .order('streak', { ascending: false });
  return (tieBreakMissing ? ordered : ordered.order('score_reached_at', { ascending: true })).order('user_id', { ascending: true });
}

/**
 * Lit le classement. Si une migration n'est pas encore passée (avatars, départage des égalités),
 * on relit sans la colonne manquante plutôt que d'afficher une erreur.
 */
async function selectLeaderboard(build: (columns: string) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>): Promise<LeaderboardEntry[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await build(cosmeticsColumnsMissing ? LEADERBOARD_COLUMNS : LEADERBOARD_COLUMNS_FULL);
    if (!error) return (data as LeaderboardEntry[] | null) ?? [];
    const message = error.message ?? '';
    if (!tieBreakMissing && /score_reached_at/.test(message)) tieBreakMissing = true;
    else if (!cosmeticsColumnsMissing && (error.code === '42703' || /avatar|title/.test(message))) cosmeticsColumnsMissing = true;
    else throw toApiError(error);
  }
  throw new ApiError('network', 'leaderboard unavailable');
}

export async function fetchLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
  return selectLeaderboard((columns) => orderLeaderboard(supabase.from('leaderboard').select(columns)).limit(limit));
}

/** Appelle `onChange` à chaque modification du classement (temps réel). Renvoie la fonction de désabonnement. */
export function subscribeLeaderboard(onChange: () => void): () => void {
  const channel = supabase
    .channel('leaderboard-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'leaderboard' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/** Appelle `onChange` quand mon profil change (rôle, jours de test donnés par l'admin). Renvoie la fonction de désabonnement. */
export function subscribeMyProfile(userId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`profile-${userId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/** Fuseau horaire du téléphone (ex. "Europe/Paris"), figé côté serveur à la création du profil */
export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  } catch {
    return 'Europe/Paris';
  }
}

// ---------- Amis ----------

export interface UserSearchResult {
  user_id: string;
  username: string;
  is_followed: boolean;
}

export function searchUsers(query: string): Promise<UserSearchResult[]> {
  return rpc<UserSearchResult[]>('search_users', { p_query: query });
}

export function followUser(userId: string): Promise<void> {
  return rpc<void>('follow_user', { p_user: userId });
}

export function unfollowUser(userId: string): Promise<void> {
  return rpc<void>('unfollow_user', { p_user: userId });
}

/** Identifiants des joueurs que je suis */
export async function fetchFollowingIds(): Promise<string[]> {
  const { data, error } = await supabase.from('follows').select('followee_id');
  if (error) throw toApiError(error);
  return (data ?? []).map((row: { followee_id: string }) => row.followee_id);
}

/** Classement limité à certains joueurs (moi + mes amis) */
export async function fetchLeaderboardFor(userIds: string[]): Promise<LeaderboardEntry[]> {
  if (userIds.length === 0) return [];
  return selectLeaderboard((columns) => orderLeaderboard(supabase.from('leaderboard').select(columns).in('user_id', userIds)));
}

export async function getMyUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

// ---------- Avis des joueurs (day 1 à 24 : un jeu du calendrier ; 0 : retour général depuis le profil) ----------

export function submitFeedback(day: number, liked: string, toChange: string, rating: number | null): Promise<void> {
  return rpc<void>('submit_feedback', { p_day: day, p_liked: liked, p_to_change: toChange, p_rating: rating });
}

// ---------- Administration ----------

export interface AdminUser {
  user_id: string;
  username: string;
  role: Role;
  tester_days: number[];
  fragments_count: number;
  total_score: number;
  has_password: boolean;
  created_at: string;
}

export interface FeedbackEntry {
  id: number;
  user_id: string | null;
  username: string;
  day: number;
  liked: string;
  to_change: string;
  rating: number | null;
  created_at: string;
  resolved_at: string | null; // null = à traiter, sinon date à laquelle l'admin l'a marqué traité
}

export function adminListUsers(): Promise<AdminUser[]> {
  return rpc<AdminUser[]>('admin_list_users');
}

export function adminSetRole(userId: string, role: Role): Promise<void> {
  return rpc<void>('admin_set_role', { p_user: userId, p_role: role });
}

export function adminSetTesterDays(userId: string, days: number[]): Promise<void> {
  return rpc<void>('admin_set_tester_days', { p_user: userId, p_days: days });
}

export function adminDeleteUser(userId: string): Promise<void> {
  return rpc<void>('admin_delete_user', { p_user: userId });
}

/** Efface la progression d'un joueur (ex. scores de test avant le lancement) */
export function adminResetProgress(userId: string): Promise<void> {
  return rpc<void>('admin_reset_progress', { p_user: userId });
}

/** Nouvelle saison : efface la progression de tous, les testeurs redeviennent joueurs. Renvoie le nombre de comptes. */
export function adminResetSeason(): Promise<number> {
  return rpc<number>('admin_reset_season');
}

// ---------- Records personnels (onglet Jeux) ----------

export interface ArcadeRecordRow {
  record_key: string;
  score: number;
}

export interface FriendRecord {
  user_id: string;
  username: string;
  score: number;
  is_me: boolean;
}

export function submitArcadeRecord(key: string, score: number): Promise<void> {
  return rpc<void>('submit_arcade_record', { p_key: key, p_score: Math.round(score) });
}

export async function fetchMyArcadeRecords(): Promise<ArcadeRecordRow[]> {
  return (await rpc<ArcadeRecordRow[] | null>('my_arcade_records')) ?? [];
}

/** Classement d'un jeu entre moi et les joueurs que je suis (meilleur score parmi les clés données) */
export async function fetchFriendsArcadeRecords(keys: string[]): Promise<FriendRecord[]> {
  return (await rpc<FriendRecord[] | null>('friends_arcade_records', { p_keys: keys })) ?? [];
}

export function adminDeleteFeedback(id: number): Promise<void> {
  return rpc<void>('admin_delete_feedback', { p_id: id });
}

/** Marque un retour comme traité (archivé) ou le remet à traiter */
export function adminSetFeedbackResolved(id: number, resolved: boolean): Promise<void> {
  return rpc<void>('admin_set_feedback_resolved', { p_id: id, p_resolved: resolved });
}

export function adminListFeedback(): Promise<FeedbackEntry[]> {
  return rpc<FeedbackEntry[]>('admin_list_feedback');
}

// ---------- Suppression de son compte ----------

/** Supprime définitivement le compte et toutes ses données, puis ferme la session */
export async function deleteMyAccount(): Promise<void> {
  await rpc<void>('delete_my_account');
  await supabase.auth.signOut();
}

// ---------- Sondage de fin de saison ----------

export type ComeBack = 'yes' | 'maybe' | 'no';

export interface SeasonSurveyAnswers {
  rating: number | null;
  favoriteGames: string[];
  liked: string;
  wishes: string[];
  nextYear: string;
  comeBack: ComeBack | null;
}

export interface SeasonSurveyEntry {
  user_id: string;
  username: string;
  rating: number | null;
  favorite_games: string[];
  liked: string;
  wishes: string[];
  next_year: string;
  come_back: ComeBack | null;
  created_at: string;
  updated_at: string;
}

export function submitSeasonSurvey(answers: SeasonSurveyAnswers): Promise<void> {
  return rpc<void>('submit_season_survey', {
    p_rating: answers.rating,
    p_favorite_games: answers.favoriteGames,
    p_liked: answers.liked,
    p_wishes: answers.wishes,
    p_next_year: answers.nextYear,
    p_come_back: answers.comeBack,
  });
}

export interface SeasonSurveyStatus {
  open: boolean; // ouvert à partir du 24 décembre 18 h (toujours pour testeurs et admins)
  answered: boolean;
}

export function fetchSeasonSurveyStatus(): Promise<SeasonSurveyStatus> {
  return rpc<SeasonSurveyStatus>('season_survey_status');
}

export function adminListSeasonSurveys(): Promise<SeasonSurveyEntry[]> {
  return rpc<SeasonSurveyEntry[]>('admin_list_season_surveys');
}

// ---------- Gamification : avatar et titre, classement du jour, défi du week-end ----------

/** Avatar et titre affichés à côté du pseudo (clés de constants/cosmetics.ts, null = aucun) */
export function setCosmetics(avatar: string | null, title: string | null): Promise<void> {
  return rpc<void>('set_cosmetics', { p_avatar: avatar, p_title: title });
}

export interface RankedPlayer {
  user_id: string;
  username: string;
  avatar: string | null;
  title: string | null;
  score: number;
  is_me: boolean;
  is_tester?: boolean;
}

/** Meilleurs scores d'une case (jours gagnés seulement) */
export function fetchDayLeaderboard(day: number): Promise<RankedPlayer[]> {
  return rpc<RankedPlayer[]>('day_leaderboard', { p_day: day });
}

export interface WeekendChallenge {
  week_key: string; // samedi du week-end (AAAA-MM-JJ)
  game: string; // identifiant du jeu de l'onglet Jeux
  starts_at: string;
  ends_at: string;
  preview: boolean; // testeurs / admin : prochain défi en aperçu (scores non enregistrés)
  my_score: number | null;
}

/** Défi du week-end en cours (null s'il n'y en a pas) */
export function fetchWeekendChallenge(): Promise<WeekendChallenge | null> {
  return rpc<WeekendChallenge | null>('current_weekend_challenge');
}

export function submitWeekendScore(weekKey: string, score: number): Promise<{ best: number; rank: number } | null> {
  return rpc<{ best: number; rank: number } | null>('submit_weekend_score', { p_week: weekKey, p_score: Math.round(score) });
}

export function fetchWeekendLeaderboard(weekKey: string): Promise<RankedPlayer[]> {
  return rpc<RankedPlayer[]>('weekend_leaderboard', { p_week: weekKey });
}

// ---------- Connexion avec Google (web) ----------

// linked : compte pseudo + mot de passe auquel un compte Google a été lié (les deux connexions marchent)
export type AuthProvider = 'google' | 'password' | 'linked' | 'anonymous';

/** Comment le joueur est connecté : Google, pseudo + mot de passe, les deux, ou session anonyme (pas encore de compte) */
export async function getAuthProvider(): Promise<AuthProvider | null> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;
  if (user.is_anonymous) return 'anonymous';
  const providers = new Set((user.identities ?? []).map((identity) => identity.provider));
  if (providers.has('google')) return providers.has('email') ? 'linked' : 'google';
  return 'password';
}

/** La connexion Google n'est proposée que sur le site (pas de retour configuré dans l'appli native) */
export const googleSignInAvailable = Platform.OS === 'web';

// Google ramène toujours sur l'accueil : la page d'où on est parti (un lien de défi, par exemple) est gardée
// le temps de l'aller-retour, puis rouverte une fois connecté (StartupGate)
const RETURN_TO_KEY = 'adventquest.returnTo';
const RETURN_TO_PATTERN = /^\/(game|arcade)\/[\w-]+(\?[\w=&%.~+-]*)?$/;

function saveReturnTo(): void {
  try {
    const path = `${window.location.pathname}${window.location.search}`;
    if (RETURN_TO_PATTERN.test(path)) sessionStorage.setItem(RETURN_TO_KEY, path);
  } catch {
    // stockage indisponible (navigation privée...) : on reviendra simplement sur l'accueil
  }
}

/** Page à rouvrir après le retour de Google (une seule fois), ou null */
export function takeReturnTo(): string | null {
  if (Platform.OS !== 'web' || typeof sessionStorage === 'undefined') return null;
  try {
    const path = sessionStorage.getItem(RETURN_TO_KEY);
    sessionStorage.removeItem(RETURN_TO_KEY);
    return path && RETURN_TO_PATTERN.test(path) ? path : null;
  } catch {
    return null;
  }
}

/** Part vers Google ; au retour, la page d'accueil termine la connexion (completeOAuthRedirect) */
export async function signInWithGoogle(): Promise<void> {
  saveReturnTo();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw toApiError(error);
}

/**
 * Compte pseudo + mot de passe existant : lie un compte Google (même joueur, même progression). Départ vers Google ;
 * au retour, completeOAuthRedirect termine. Il faut activer « Allow manual linking » dans Supabase.
 */
export async function linkGoogleAccount(): Promise<void> {
  const { error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/profile`, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw toApiError(error);
}

/**
 * Retour de Google : échange le code (`?code=...`) contre une session, puis retire les paramètres de l'adresse.
 * Renvoie le message d'erreur si Google ou Supabase a refusé, null sinon (ou s'il n'y avait rien à faire).
 */
export async function completeOAuthRedirect(): Promise<string | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error_description') ?? url.searchParams.get('error');
  if (!code && !error) return null;
  ['code', 'state', 'error', 'error_code', 'error_description'].forEach((param) => url.searchParams.delete(param));
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  if (error) return error;
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code!);
  return exchangeError ? exchangeError.message : null;
}

// ---------- Statistiques (admin) ----------

export interface DayStats {
  day: number;
  players: number; // joueurs ayant joué ce jour
  winners: number;
  attempts: number;
  avg_attempts: number;
  avg_score: number; // score moyen des gagnants
}

export interface AdminStats {
  players: number;
  active_players: number;
  google_players: number;
  avg_fragments: number;
  current_day: number;
  days: DayStats[];
}

export function fetchAdminStats(): Promise<AdminStats> {
  return rpc<AdminStats>('admin_stats');
}

/** Avis des joueurs par jour (0 = retours généraux) : nombre d'avis, de notes et note moyenne sur 5 */
export interface FeedbackRating {
  day: number;
  feedback_count: number;
  ratings_count: number;
  avg_rating: number | null;
}

export async function fetchFeedbackRatings(): Promise<FeedbackRating[]> {
  const rows = await rpc<(Omit<FeedbackRating, 'avg_rating'> & { avg_rating: number | string | null })[]>('admin_feedback_ratings');
  // numeric arrive en texte depuis Postgres
  return (rows ?? []).map((row) => ({ ...row, avg_rating: row.avg_rating === null ? null : Number(row.avg_rating) }));
}
