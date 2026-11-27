import { Platform } from 'react-native';
import { supabase } from './supabase';

// Notifications push web (« ta case est ouverte », rappel de série) : abonnement de l'appareil au service push
// du navigateur, enregistré dans Supabase (push_subscriptions). L'envoi est fait par api/daily-push.ts.
// - Android, ordi : dans le navigateur.
// - iPhone / iPad (iOS 16.4+) : seulement une fois le site ajouté à l'écran d'accueil et ouvert depuis l'icône.

export type PushState =
  | 'unavailable' // appli native, clé VAPID absente, ou pas de service worker (en local)
  | 'unsupported' // navigateur sans notifications push
  | 'install' // iPhone : ajouter d'abord le site à l'écran d'accueil
  | 'denied' // notifications bloquées dans les réglages
  | 'off'
  | 'on';

export const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';

/** Clé VAPID (base64url) → octets attendus par pushManager.subscribe */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

interface DeviceInfo {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean; // ouvert depuis l'icône de l'écran d'accueil
}

/** iPhone / iPad (y compris l'iPad qui se présente comme un Mac) */
export function isIOS({ userAgent, maxTouchPoints }: Pick<DeviceInfo, 'userAgent' | 'maxTouchPoints'>): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/** Sur iPhone, le push n'existe que pour un site ajouté à l'écran d'accueil */
export function needsInstall(device: DeviceInfo): boolean {
  return isIOS(device) && !device.standalone;
}

function device(): DeviceInfo {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true,
  };
}

const isWeb = () => Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';

/** Le service worker du site (public/sw.js, enregistré dans app/+html.tsx ; pas en local) */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  return (await reg?.pushManager?.getSubscription()) ?? null;
}

async function save(subscription: PushSubscription, locale: string): Promise<void> {
  const json = subscription.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh ?? '',
    p_auth: json.keys?.auth ?? '',
    p_locale: locale,
  });
  if (error) throw error;
}

/**
 * État des notifications sur cet appareil. Déjà abonné : l'abonnement est réenregistré au passage
 * (clés à jour, langue, et rattaché au compte connecté).
 */
export async function getPushState(locale: string): Promise<PushState> {
  if (!isWeb() || !VAPID_PUBLIC_KEY) return 'unavailable';
  if (needsInstall(device())) return 'install';
  if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return 'unsupported';
  if (!(await registration())) return 'unavailable';
  if (Notification.permission === 'denied') return 'denied';
  const subscription = Notification.permission === 'granted' ? await currentSubscription() : null;
  if (!subscription) return 'off';
  await save(subscription, locale).catch(() => {});
  return 'on';
}

/** Demande l'autorisation, abonne l'appareil et l'enregistre */
export async function enablePush(locale: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'denied';
  if (permission !== 'granted') return 'off';
  const reg = await registration();
  if (!reg) return 'unavailable';
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
  await save(subscription, locale);
  return 'on';
}

/** Désabonne cet appareil (aussi à la déconnexion : l'appareil ne doit plus recevoir celles de l'ancien compte) */
export async function disablePush(): Promise<void> {
  if (!isWeb()) return;
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
  await subscription.unsubscribe().catch(() => false);
}

/** Admin : envoie une notification de test sur ses propres appareils */
export async function sendTestPush(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return false;
  const response = await fetch('/api/daily-push?test=1', { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) return false;
  const result = (await response.json()) as { sent?: number };
  return (result.sent ?? 0) > 0;
}
