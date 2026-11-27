import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../../services/i18n';
import { disablePush, enablePush, getPushState, PushState, sendTestPush } from '../../services/push';
import { useGameStore } from '../../store/gameStore';

// Profil : « 🔔 Me prévenir quand ma case s'ouvre » (notification à 8 h, rappel à 19 h si la série est en jeu).
// Sur iPhone, explique d'abord comment ajouter le site à l'écran d'accueil (sinon pas de notifications).
export function PushSettings() {
  const { tr, lang } = useI18n();
  const role = useGameStore((state) => state.role);
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [test, setTest] = useState<'idle' | 'sent' | 'failed'>('idle');

  // État au chargement (et langue des notifications mise à jour si on change de langue)
  useEffect(() => {
    let cancelled = false;
    getPushState(lang)
      .then((value) => !cancelled && setState(value))
      .catch(() => !cancelled && setState('unavailable'));
    return () => {
      cancelled = true;
    };
  }, [lang]);

  if (!state || state === 'unavailable') return null;

  const run = async (action: () => Promise<PushState>) => {
    setBusy(true);
    setError(false);
    try {
      setState(await action());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const enable = () => run(() => enablePush(lang));
  const disable = () =>
    run(async () => {
      await disablePush();
      return 'off';
    });
  const sendTest = async () => {
    setTest('idle');
    setTest((await sendTestPush().catch(() => false)) ? 'sent' : 'failed');
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{tr('🔔 Notifications', '🔔 Notifications')}</Text>

      {state === 'off' && (
        <>
          <Text style={styles.text}>
            {tr(
              'Une notification chaque matin à 8 h quand ta case s’ouvre, et un rappel à 19 h si ta série est en jeu.',
              'A notification every morning at 8am when your door opens, and a reminder at 7pm if your streak is at stake.'
            )}
          </Text>
          <Pressable style={styles.button} onPress={enable} disabled={busy} accessibilityRole="button">
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>{tr('🔔 Me prévenir quand ma case s’ouvre', '🔔 Notify me when my door opens')}</Text>
            )}
          </Pressable>
        </>
      )}

      {state === 'on' && (
        <>
          <Text style={styles.on}>{tr('✅ Notifications activées sur cet appareil', '✅ Notifications on for this device')}</Text>
          <Text style={styles.text}>
            {tr('8 h : ta case est ouverte · 19 h : rappel si ta série est en jeu.', '8am: your door is open · 7pm: reminder if your streak is at stake.')}
          </Text>
          {role === 'admin' && (
            <Pressable onPress={sendTest} hitSlop={8} accessibilityRole="button">
              <Text style={styles.link}>{tr('🧪 M’envoyer une notification de test', '🧪 Send me a test notification')}</Text>
            </Pressable>
          )}
          {test === 'sent' && <Text style={styles.on}>{tr('Envoyée !', 'Sent!')}</Text>}
          {test === 'failed' && (
            <Text style={styles.error}>
              {tr('Échec de l’envoi (variables Vercel configurées ?)', 'Sending failed (Vercel variables set up?)')}
            </Text>
          )}
          <Pressable onPress={disable} disabled={busy} hitSlop={8} accessibilityRole="button">
            <Text style={styles.muted}>{tr('Désactiver', 'Turn off')}</Text>
          </Pressable>
        </>
      )}

      {state === 'install' && (
        <Text style={styles.text}>
          {tr(
            'Sur iPhone, les notifications marchent quand AdventQuest est sur ton écran d’accueil : touche Partager ⬆️ puis « Sur l’écran d’accueil », ouvre AdventQuest depuis la nouvelle icône et reviens ici.',
            'On iPhone, notifications work once AdventQuest is on your home screen: tap Share ⬆️ then “Add to Home Screen”, open AdventQuest from the new icon and come back here.'
          )}
        </Text>
      )}

      {state === 'denied' && (
        <Text style={styles.text}>
          {tr(
            'Les notifications sont bloquées pour ce site. Autorise-les dans les réglages du navigateur (ou du téléphone), puis reviens ici.',
            'Notifications are blocked for this site. Allow them in your browser (or phone) settings, then come back here.'
          )}
        </Text>
      )}

      {state === 'unsupported' && (
        <Text style={styles.text}>
          {tr('Ce navigateur ne gère pas les notifications.', 'This browser doesn’t support notifications.')}
        </Text>
      )}

      {error && <Text style={styles.error}>{tr('Impossible d’activer les notifications. Réessaie.', 'Couldn’t turn on notifications. Try again.')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    marginTop: 20,
    backgroundColor: '#16233a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2c4262',
    padding: 14,
    gap: 10,
    alignItems: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  text: {
    fontSize: 13,
    color: '#b7c8da',
    textAlign: 'center',
    lineHeight: 19,
  },
  button: {
    alignSelf: 'stretch',
    backgroundColor: '#7c3aed',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  on: {
    fontSize: 14,
    fontWeight: '700',
    color: '#34d399',
    textAlign: 'center',
  },
  link: {
    fontSize: 13,
    color: '#fbbf24',
    fontWeight: '600',
  },
  muted: {
    fontSize: 13,
    color: '#8ea6c0',
    textDecorationLine: 'underline',
  },
  error: {
    fontSize: 13,
    color: '#f87171',
    textAlign: 'center',
  },
});
