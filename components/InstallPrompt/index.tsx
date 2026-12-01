import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../../services/i18n';
import { dismissInstall, installDismissed, installMode, InstallMode, promptInstall, subscribeInstall } from '../../services/install';

/**
 * Fin de partie gagnée, sur le site : propose d'installer AdventQuest sur l'écran d'accueil.
 * Android : vrai bouton « Installer » · iPhone : petit guide en 3 étapes · « Plus tard » : on redemande dans 3 jours.
 */
export function InstallPrompt() {
  const { tr } = useI18n();
  const [mode, setMode] = useState<InstallMode>(() => installMode());
  const [hidden, setHidden] = useState(() => installDismissed());
  const [installed, setInstalled] = useState(false);

  useEffect(() => subscribeInstall(() => setMode(installMode())), []);

  if (installed) {
    return (
      <View style={styles.card}>
        <Text style={styles.done}>{tr('✅ AdventQuest est sur ton écran d’accueil !', '✅ AdventQuest is on your home screen!')}</Text>
      </View>
    );
  }
  if (hidden || mode === 'none') return null;

  const later = () => {
    dismissInstall();
    setHidden(true);
  };

  const install = async () => {
    if (await promptInstall().catch(() => false)) setInstalled(true);
    else setMode(installMode());
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{tr('📲 Garde AdventQuest sous la main', '📲 Keep AdventQuest handy')}</Text>
      <Text style={styles.text}>
        {tr(
          'Ajoute-le à ton écran d’accueil : il s’ouvre comme une appli, en plein écran, et tu peux recevoir une notification chaque matin quand ta case s’ouvre.',
          'Add it to your home screen: it opens like an app, full screen, and you can get a notification every morning when your door opens.'
        )}
      </Text>

      {mode === 'prompt' && (
        <Pressable style={styles.button} onPress={install} accessibilityRole="button">
          <Text style={styles.buttonText}>{tr('📲 Installer AdventQuest', '📲 Install AdventQuest')}</Text>
        </Pressable>
      )}

      {mode === 'ios' && (
        <View style={styles.steps}>
          <Step n={1} text={tr('Dans Safari, touche Partager ⬆️ (selon ta version, il est dans le menu ⋯)', 'In Safari, tap Share ⬆️ (depending on your version, it’s in the ⋯ menu)')} />
          <Step n={2} text={tr('Choisis « Sur l’écran d’accueil » ➕', 'Choose “Add to Home Screen” ➕')} />
          <Step n={3} text={tr('Ouvre AdventQuest depuis la nouvelle icône, puis active les notifications dans Profil › Réglages', 'Open AdventQuest from the new icon, then turn on notifications in Profile › Settings')} />
        </View>
      )}

      {mode === 'android-manual' && (
        <View style={styles.steps}>
          <Step n={1} text={tr('Ouvre le menu du navigateur ⋮', 'Open the browser menu ⋮')} />
          <Step n={2} text={tr('Choisis « Ajouter à l’écran d’accueil » ou « Installer l’application »', 'Choose “Add to Home screen” or “Install app”')} />
        </View>
      )}

      <Pressable onPress={later} hitSlop={8} accessibilityRole="button" style={styles.later}>
        <Text style={styles.laterText}>{tr('Plus tard', 'Later')}</Text>
      </Pressable>
    </View>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={styles.step}>
      <Text style={styles.stepNumber}>{n}</Text>
      <Text style={styles.stepText}>{text}</Text>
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
    borderColor: '#3a5a82',
    padding: 14,
    gap: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#fff',
    textAlign: 'center',
  },
  text: {
    fontSize: 12,
    lineHeight: 17,
    color: '#b7c8da',
    textAlign: 'center',
  },
  button: {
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
  steps: {
    gap: 8,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepNumber: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#7c3aed',
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 22,
    overflow: 'hidden',
  },
  stepText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#dbe6f1',
  },
  later: {
    alignSelf: 'center',
  },
  laterText: {
    fontSize: 12,
    color: '#8ea6c0',
    textDecorationLine: 'underline',
  },
  done: {
    fontSize: 13,
    fontWeight: '700',
    color: '#34d399',
    textAlign: 'center',
  },
});
