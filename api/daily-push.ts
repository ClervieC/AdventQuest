import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { buildMessage, PushMessage, PushTarget, sameSecret, Slot, testMessage } from './_push';

// Envoi des notifications push (fonction Vercel, appelée par les crons de vercel.json) :
// - /api/daily-push?slot=morning (8 h, Paris) : « 🎁 Jour N : ta case est ouverte ! »
// - /api/daily-push?slot=evening (19 h, Paris) : « 🔥 Ne perds pas ta série ! » pour ceux qui n'ont pas encore gagné
// - /api/daily-push?test=1 avec la session d'un admin : une notification de test sur ses appareils
// Les abonnements expirés (appareil réinstallé, notifications retirées...) sont supprimés au passage.
//
// Variables d'environnement Vercel : EXPO_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY (clé secrète / service_role),
// EXPO_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET, et VAPID_SUBJECT (facultatif : mailto:... ou https://...).

export const maxDuration = 60;

const json = (data: unknown, status = 200) => Response.json(data, { status });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!supabaseUrl || !secretKey || !publicKey || !privateKey) return json({ error: 'not_configured' }, 500);

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null;
  const admin = createClient(supabaseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const isCron = sameSecret(token, process.env.CRON_SECRET);

  // Notification de test : réservée à un admin connecté, envoyée seulement sur ses propres appareils
  let testUser: string | null = null;
  if (!isCron) {
    if (url.searchParams.get('test') !== '1' || !token) return json({ error: 'unauthorized' }, 401);
    const { data } = await admin.auth.getUser(token);
    const userId = data.user?.id;
    if (!userId) return json({ error: 'unauthorized' }, 401);
    const { data: profile } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
    if (profile?.role !== 'admin') return json({ error: 'forbidden' }, 403);
    testUser = userId;
  }

  webpush.setVapidDetails(process.env.VAPID_SUBJECT || `https://${url.host}`, publicKey, privateKey);

  const { data: targets, error } = await admin.rpc('push_targets');
  if (error) return json({ error: error.message }, 500);

  const slot: Slot = url.searchParams.get('slot') === 'evening' ? 'evening' : 'morning';
  const jobs: { target: PushTarget; message: PushMessage }[] = [];
  for (const target of (targets ?? []) as PushTarget[]) {
    if (testUser) {
      if (target.user_id === testUser) jobs.push({ target, message: testMessage(target.locale) });
      continue;
    }
    const message = buildMessage(target, slot);
    if (message) jobs.push({ target, message });
  }

  let sent = 0;
  const expired: string[] = [];
  const ttl = slot === 'evening' ? 4 * 3600 : 10 * 3600; // une notification plus d'actualité ne sert à rien
  // Par paquets de 50 pour ne pas ouvrir des milliers de connexions à la fois
  for (let i = 0; i < jobs.length; i += 50) {
    await Promise.all(
      jobs.slice(i, i + 50).map(async ({ target, message }) => {
        try {
          await webpush.sendNotification(
            { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
            JSON.stringify(message),
            { TTL: testUser ? 600 : ttl, urgency: 'normal' }
          );
          sent += 1;
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) expired.push(target.id); // abonnement révoqué ou expiré : on l'oublie
        }
      })
    );
  }
  if (expired.length > 0) await admin.from('push_subscriptions').delete().in('id', expired);

  return json({ slot: testUser ? 'test' : slot, targets: jobs.length, sent, expired: expired.length });
}
