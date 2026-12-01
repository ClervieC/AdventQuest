import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CountUp } from '../../components/Celebrate';
import { PressableScale } from '../../components/ui/PressableScale';
import { SegmentedTabs } from '../../components/ui/SegmentedTabs';
import { currentStreak } from '../../constants/badges';
import { LanguageToggle } from '../../components/LanguageToggle';
import { LegalLinks } from '../../components/Legal';
import { BadgesSection, LookPicker } from '../../components/Badges';
import { FeedbackForm } from '../../components/FeedbackForm';
import { PushSettings } from '../../components/PushSettings';
import { avatarEmoji, titleLabel } from '../../constants/cosmetics';
import { RecapInvite } from '../../components/RecapInvite';
import { SurveyInvite } from '../../components/SurveyInvite';
import { TesterInfoModal } from '../../components/TesterWelcome';
import { WelcomeInfoModal } from '../../components/WelcomeIntro';
import { ApiError, googleSignInAvailable } from '../../services/api';
import { Localized, useI18n } from '../../services/i18n';
import { pageColumn } from '../../constants/layout';
import { FRAGMENT_THRESHOLD, useGameStore } from '../../store/gameStore';

const MIN_PASSWORD_LENGTH = 6;

type ProfileTab = 'badges' | 'look' | 'settings';

// Onglet choisi, gardé pendant la visite (et au retour de Google après la liaison du compte)
const TAB_KEY = 'adventquest.profileTab';
function savedTab(): ProfileTab | null {
  try {
    const value = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TAB_KEY) : null;
    return value === 'badges' || value === 'look' || value === 'settings' ? value : null;
  } catch {
    return null;
  }
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { tr } = useI18n();
  const { role, oauthError } = useGameStore();
  const [testerInfoOpen, setTesterInfoOpen] = useState(false);
  const [welcomeInfoOpen, setWelcomeInfoOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [tab, setTab] = useState<ProfileTab>(() => savedTab() ?? (oauthError ? 'settings' : 'badges'));

  const changeTab = (value: ProfileTab) => {
    setTab(value);
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(TAB_KEY, value);
    } catch {
      // stockage indisponible (navigation privée...) : on reviendra simplement sur Badges
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.container, pageColumn(16), { paddingTop: insets.top + 16 }]}>
      <ProfileHero />

      {/* Raccourcis : comment ça marche, mode testeur, administration */}
      <Animated.View entering={FadeInDown.duration(400).delay(250)} style={styles.quickRow}>
        <QuickAction icon="❓" label={tr('Comment ça marche', 'How it works')} onPress={() => setWelcomeInfoOpen(true)} />
        <QuickAction icon="💬" label={tr('Ton avis', 'Feedback')} onPress={() => setFeedbackOpen((open) => !open)} />
        {role === 'tester' && <QuickAction icon="🧪" label={tr('Mode testeur', 'Tester mode')} onPress={() => setTesterInfoOpen(true)} />}
        {role === 'admin' && <QuickAction icon="🛠️" label={tr('Administration', 'Admin')} onPress={() => router.push('/admin')} accent />}
      </Animated.View>
      {/* Retour général sur le site (bug, idée...), envoyé à l'admin */}
      {feedbackOpen && (
        <Animated.View entering={FadeInDown.duration(300)}>
          <FeedbackForm day={0} />
        </Animated.View>
      )}
      <TesterInfoModal visible={testerInfoOpen} onClose={() => setTesterInfoOpen(false)} />
      <WelcomeInfoModal visible={welcomeInfoOpen} onClose={() => setWelcomeInfoOpen(false)} />

      {/* Récap (à partir du 25 décembre) et sondage de fin de saison : seulement quand ils existent */}
      <View style={styles.invites}>
        <RecapInvite place="profile" />
        <SurveyInvite place="profile" />
      </View>

      <Animated.View entering={FadeInDown.duration(400).delay(350)}>
        <SegmentedTabs<ProfileTab>
          value={tab}
          onChange={changeTab}
          options={[
            { value: 'badges', label: tr('🏅 Badges', '🏅 Badges') },
            { value: 'look', label: tr('🎭 Look', '🎭 Look') },
            { value: 'settings', label: tr('⚙️ Réglages', '⚙️ Settings') },
          ]}
        />
      </Animated.View>

      {/* Le contenu de l'onglet arrive en glissant à chaque changement */}
      <Animated.View key={tab} entering={FadeInDown.duration(300)}>
        {tab === 'badges' && <BadgesSection />}
        {tab === 'look' && <LookPicker />}
        {tab === 'settings' && <SettingsTab />}
      </Animated.View>
    </ScrollView>
  );
}

/** En-tête : avatar (anneau doré qui tourne), pseudo, titre, rôle, chiffres clés et route vers le boss */
function ProfileHero() {
  const { tr, l, locale } = useI18n();
  const { username, hints, days, totalFragments, role, testerDays, avatar, title, currentDay } = useGameStore();
  const reduceMotion = useReducedMotion();
  const fragments = totalFragments();
  const totalScore = Object.values(days).reduce((sum, day) => sum + day.bestScore, 0);
  const streak = currentStreak(days, currentDay);
  const myTitle = titleLabel(title);
  const emoji = avatarEmoji(avatar);
  const bossProgress = Math.min(1, fragments / FRAGMENT_THRESHOLD);
  const bossOpen = fragments >= FRAGMENT_THRESHOLD;

  const spin = useSharedValue(0);
  const glow = useSharedValue(0.5);
  const bar = useSharedValue(0);

  // Anneau doré qui tourne lentement, halo qui respire
  useEffect(() => {
    if (reduceMotion) return;
    spin.value = withRepeat(withTiming(360, { duration: 14000, easing: Easing.linear }), -1);
    glow.value = withRepeat(withSequence(withTiming(0.95, { duration: 1600 }), withTiming(0.45, { duration: 1600 })), -1);
    return () => {
      cancelAnimation(spin);
      cancelAnimation(glow);
    };
  }, [reduceMotion, spin, glow]);

  // La barre vers le portail se remplit
  useEffect(() => {
    bar.value = reduceMotion ? bossProgress : withDelay(400, withTiming(bossProgress, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [bossProgress, reduceMotion, bar]);

  const ringStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  const barStyle = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));

  return (
    <Animated.View entering={FadeInDown.duration(450)} style={styles.hero}>
      <View style={styles.heroTop}>
        <Animated.View entering={ZoomIn.duration(500).delay(100)} style={styles.avatarWrap}>
          <Animated.View style={[styles.avatarGlow, glowStyle]} />
          <Animated.View style={[styles.avatarRing, ringStyle]} />
          <View style={styles.avatar}>
            {emoji ? (
              <Text style={styles.avatarEmoji}>{emoji}</Text>
            ) : (
              <Image source={require('../../assets/images/logo.png')} style={styles.avatarLogo} resizeMode="contain" />
            )}
          </View>
        </Animated.View>
        <View style={styles.identity}>
          <Text style={styles.name} numberOfLines={1}>
            {username ?? tr('Gardien des Fêtes', 'Keeper of the Holidays')}
          </Text>
          {myTitle && (
            <View style={styles.titleChip}>
              <Text style={styles.titleChipText}>{l(myTitle)}</Text>
            </View>
          )}
          {role !== 'player' && (
            <Text style={styles.roleText}>
              {role === 'admin'
                ? tr('🛠️ Administrateur', '🛠️ Administrator')
                : tr(
                    `🧪 Testeur · ${testerDays.length} jour${testerDays.length > 1 ? 's' : ''} en avance`,
                    `🧪 Tester · ${testerDays.length} day${testerDays.length === 1 ? '' : 's'} early`
                  )}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.stats}>
        <Stat index={0} icon="✦" value={<CountUp value={fragments} style={styles.statValue} />} suffix="/24" label={tr('fragments', 'shards')} />
        <Stat index={1} icon="⭐" value={<CountUp value={totalScore} style={styles.statValue} duration={1200} locale={locale} />} label="points" />
        <Stat index={2} icon="💡" value={<Text style={styles.statValue}>{hints}</Text>} label="hints" />
        <Stat index={3} icon="🔥" value={<Text style={styles.statValue}>{streak}</Text>} label={tr('série', 'streak')} />
      </View>

      {/* Route vers le portail de Grimnoir (12 fragments) */}
      <View style={styles.boss}>
        <View style={styles.bossHeader}>
          <Text style={styles.bossLabel}>{tr('🏰 Portail de Grimnoir', '🏰 Grimnoir’s portal')}</Text>
          <Text style={[styles.bossValue, bossOpen && styles.bossOpen]}>
            {bossOpen ? tr('✅ ouvert le jour 24', '✅ opens on day 24') : `${fragments} / ${FRAGMENT_THRESHOLD}`}
          </Text>
        </View>
        <View style={styles.bossTrack}>
          <Animated.View style={[styles.bossFill, bossOpen && styles.bossFillOpen, barStyle]} />
        </View>
        {!bossOpen && (
          <Text style={styles.bossHint}>
            {tr(
              `Encore ${FRAGMENT_THRESHOLD - fragments} fragment${FRAGMENT_THRESHOLD - fragments > 1 ? 's' : ''} pour affronter Grimnoir le jour 24.`,
              `${FRAGMENT_THRESHOLD - fragments} more shard${FRAGMENT_THRESHOLD - fragments === 1 ? '' : 's'} to face Grimnoir on day 24.`
            )}
          </Text>
        )}
      </View>
    </Animated.View>
  );
}

function Stat({ icon, value, suffix, label, index }: { icon: string; value: React.ReactNode; suffix?: string; label: string; index: number }) {
  return (
    <Animated.View entering={FadeInDown.duration(350).delay(150 + index * 70)} style={styles.stat}>
      <Text style={styles.statIcon}>{icon}</Text>
      <View style={styles.statValueRow}>
        {value}
        {suffix ? <Text style={styles.statSuffix}>{suffix}</Text> : null}
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </Animated.View>
  );
}

function QuickAction({ icon, label, onPress, accent }: { icon: string; label: string; onPress: () => void; accent?: boolean }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" style={[styles.quick, accent && styles.quickAccent]}>
      <Text style={styles.quickIcon}>{icon}</Text>
      <Text style={[styles.quickText, accent && styles.quickTextAccent]} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Réglages : notifications, langue, compte, puis suppression et pages légales tout en bas */
function SettingsTab() {
  const { tr } = useI18n();
  const timezone = useGameStore((state) => state.timezone);
  return (
    <View style={styles.settings}>
      <PushSettings />

      <View style={styles.settingCard}>
        <Text style={styles.settingTitle}>{tr('🌍 Langue', '🌍 Language')}</Text>
        <LanguageToggle />
      </View>

      <AccountSection />

      {timezone && (
        <Text style={styles.detail}>
          {tr(`🕛 Une nouvelle case s'ouvre chaque jour à minuit (${timezone}).`, `🕛 A new door opens every day at midnight (${timezone}).`)}
        </Text>
      )}
      <DeleteAccountSection />
      <LegalLinks onOpen={(kind) => router.push(`/legal/${kind}`)} />
    </View>
  );
}

const ACCOUNT_ERRORS: Partial<Record<string, Localized>> = {
  weak_password: {
    fr: `Mot de passe trop faible : au moins ${MIN_PASSWORD_LENGTH} caractères.`,
    en: `Password too weak: at least ${MIN_PASSWORD_LENGTH} characters.`,
  },
  email_confirmation_enabled: {
    fr: 'La protection des comptes n’est pas encore activée sur le serveur (réglage « Confirm email » à désactiver dans Supabase).',
    en: 'Account protection isn’t enabled on the server yet (the “Confirm email” setting must be turned off in Supabase).',
  },
};

// Compte : protéger par un mot de passe (pour jouer sur plusieurs appareils), ou se déconnecter
function AccountSection() {
  const { username, hasAccount, passwordSetupFailed, protectAccount, logout, authProvider, linkGoogle, oauthError } = useGameStore();
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const { tr, l } = useI18n();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const mismatch = confirmation.length > 0 && password !== confirmation;
  const canProtect = password.length >= MIN_PASSWORD_LENGTH && password === confirmation && !busy;

  const handleProtect = async () => {
    if (!canProtect) return;
    setBusy(true);
    setError(null);
    try {
      await protectAccount(password);
      setPassword('');
      setConfirmation('');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'network';
      const known = ACCOUNT_ERRORS[code];
      setError(known ? l(known) : tr('Impossible d’enregistrer le mot de passe, vérifie ta connexion.', 'Couldn’t save the password, check your connection.'));
    }
    setBusy(false);
  };

  // Lier un compte Google à ce compte pseudo + mot de passe (départ vers Google, retour sur le Profil)
  const handleLinkGoogle = async () => {
    setLinking(true);
    setLinkError(false);
    try {
      await linkGoogle();
    } catch {
      setLinkError(true);
      setLinking(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    await logout();
  };

  if (hasAccount) {
    return (
      <View style={styles.accountCard}>
        <Text style={styles.accountTitle}>{tr('🔒 Compte protégé', '🔒 Protected account')}</Text>
        <Text style={styles.accountText}>
          {authProvider === 'google'
            ? tr(
                'Connecté avec Google. Sur un autre téléphone ou ordinateur, touche « Continuer avec Google » avec le même compte Google.',
                'Signed in with Google. On another phone or computer, tap “Continue with Google” with the same Google account.'
              )
            : authProvider === 'linked'
            ? tr(
                `Compte lié à Google ✅ Sur un autre appareil, touche « Continuer avec Google », ou connecte-toi avec le pseudo « ${username} » et ton mot de passe.`,
                `Account linked to Google ✅ On another device, tap “Continue with Google”, or log in with the username “${username}” and your password.`
              )
            : tr(
                `Sur un autre téléphone ou ordinateur, choisis « J’ai déjà un compte » et connecte-toi avec le pseudo « ${username} » et ton mot de passe.`,
                `On another phone or computer, choose “I already have an account” and log in with the username “${username}” and your password.`
              )}
        </Text>
        {/* Compte pseudo + mot de passe : lier Google pour se connecter en un clic (même joueur, même progression) */}
        {authProvider === 'password' && googleSignInAvailable && (
          <View style={styles.linkBox}>
            <Text style={styles.accountText}>
              {tr(
                'Lie ton compte Google pour te connecter en un clic, sans retenir ton mot de passe. Ta progression ne change pas.',
                'Link your Google account to sign in with one tap, without remembering your password. Your progress stays the same.'
              )}
            </Text>
            <Pressable style={styles.googleButton} onPress={handleLinkGoogle} disabled={linking} accessibilityRole="button">
              {linking ? (
                <ActivityIndicator color="#1f2937" />
              ) : (
                <Text style={styles.googleButtonText}>{tr('🔗 Lier mon compte Google', '🔗 Link my Google account')}</Text>
              )}
            </Pressable>
            {(linkError || oauthError) && (
              <Text style={styles.error}>
                {oauthError && /already|exist/i.test(oauthError)
                  ? tr('Ce compte Google est déjà utilisé par un autre joueur.', 'This Google account is already used by another player.')
                  : tr('Impossible de lier le compte Google, réessaie.', 'Couldn’t link the Google account, try again.')}
              </Text>
            )}
          </View>
        )}
        {!confirmLogout ? (
          <Pressable style={styles.secondaryButton} onPress={() => setConfirmLogout(true)}>
            <Text style={styles.secondaryButtonText}>{tr('Se déconnecter', 'Log out')}</Text>
          </Pressable>
        ) : (
          <View style={styles.confirmRow}>
            <Pressable style={[styles.secondaryButton, styles.flex]} onPress={() => setConfirmLogout(false)} disabled={busy}>
              <Text style={styles.secondaryButtonText}>{tr('Annuler', 'Cancel')}</Text>
            </Pressable>
            <Pressable style={[styles.dangerButton, styles.flex]} onPress={handleLogout} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{tr('Oui, me déconnecter', 'Yes, log me out')}</Text>}
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.accountCard}>
      <Text style={styles.accountTitle}>{tr('🔓 Protéger mon compte', '🔓 Protect my account')}</Text>
      {passwordSetupFailed && (
        <Text style={styles.error}>
          {tr('Ton mot de passe n’a pas pu être enregistré à l’inscription : choisis-le à nouveau ici.', 'Your password couldn’t be saved when you signed up: choose it again here.')}
        </Text>
      )}
      <Text style={styles.accountText}>
        {tr(
          'Pour l’instant, ta progression n’existe que sur cet appareil. Choisis un mot de passe pour jouer sur ton téléphone et ton ordinateur, ou changer de téléphone sans rien perdre.',
          'For now, your progress only exists on this device. Choose a password to play on your phone and your computer, or switch phones without losing anything.'
        )}
      </Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder={tr(`Mot de passe (${MIN_PASSWORD_LENGTH} caractères min.)`, `Password (at least ${MIN_PASSWORD_LENGTH} characters)`)}
        placeholderTextColor="#8ea6c0"
        secureTextEntry
        autoCapitalize="none"
        style={styles.input}
      />
      <TextInput
        value={confirmation}
        onChangeText={setConfirmation}
        onSubmitEditing={handleProtect}
        placeholder={tr('Confirme le mot de passe', 'Confirm your password')}
        placeholderTextColor="#8ea6c0"
        secureTextEntry
        autoCapitalize="none"
        style={styles.input}
      />
      {mismatch && <Text style={styles.error}>{tr('Les deux mots de passe ne sont pas identiques.', 'The two passwords don’t match.')}</Text>}
      {error && <Text style={styles.error}>{error}</Text>}
      <Pressable style={[styles.primaryButton, !canProtect && styles.disabled]} onPress={handleProtect} disabled={!canProtect}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{tr('🔒 Protéger mon compte', '🔒 Protect my account')}</Text>}
      </Pressable>
      <Text style={styles.accountHint}>{tr('Retiens bien ton mot de passe : sans e-mail, il ne peut pas être récupéré.', 'Remember your password well: without an email, it can’t be recovered.')}</Text>
    </View>
  );
}

// Suppression définitive du compte : il faut retaper son pseudo pour confirmer
function DeleteAccountSection() {
  const { username, deleteAccount } = useGameStore();
  const { tr } = useI18n();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matches = !!username && typed.trim().toLowerCase() === username.toLowerCase();

  const handleDelete = async () => {
    if (!matches || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
    } catch {
      setError(tr('Suppression impossible, vérifie ta connexion et réessaie.', 'Couldn’t delete, check your connection and try again.'));
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Pressable style={styles.deleteLink} onPress={() => setOpen(true)}>
        <Text style={styles.deleteLinkText}>{tr('Supprimer mon compte', 'Delete my account')}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.accountCard, styles.dangerCard]}>
      <Text style={[styles.accountTitle, styles.dangerTitle]}>{tr('🗑️ Supprimer mon compte', '🗑️ Delete my account')}</Text>
      <Text style={styles.accountText}>
        {tr(
          `Ton profil, tes fragments, tes scores et tes amis seront effacés définitivement. Cette action est irréversible. Pour confirmer, tape ton pseudo « ${username} ».`,
          `Your profile, shards, scores and friends will be permanently erased. This can’t be undone. To confirm, type your username “${username}”.`
        )}
      </Text>
      <TextInput
        value={typed}
        onChangeText={setTyped}
        placeholder={username ?? ''}
        placeholderTextColor="#8ea6c0"
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
      {error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.confirmRow}>
        <Pressable style={[styles.secondaryButton, styles.flex]} onPress={() => { setOpen(false); setTyped(''); }} disabled={busy}>
          <Text style={styles.secondaryButtonText}>{tr('Annuler', 'Cancel')}</Text>
        </Pressable>
        <Pressable style={[styles.dangerButton, styles.flex, !matches && styles.disabled]} onPress={handleDelete} disabled={!matches || busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{tr('Supprimer', 'Delete')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0c1521',
  },
  container: {
    paddingBottom: 40,
    gap: 14,
  },
  // En-tête
  hero: {
    backgroundColor: '#1a1240',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#5b45a0',
    padding: 16,
    gap: 16,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarWrap: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlow: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(251, 191, 36, 0.22)',
    shadowColor: '#fbbf24',
    shadowOpacity: 0.9,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
  },
  avatarRing: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#fbbf24',
  },
  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#0c1521',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarEmoji: {
    fontSize: 38,
  },
  avatarLogo: {
    width: 62,
    height: 62,
  },
  identity: {
    flex: 1,
    gap: 6,
    alignItems: 'flex-start',
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    color: '#fff',
  },
  titleChip: {
    backgroundColor: '#2e1a5c',
    borderWidth: 1,
    borderColor: '#7c3aed',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  titleChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  roleText: {
    fontSize: 12,
    color: '#a78bfa',
    fontWeight: '600',
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
  },
  stat: {
    flex: 1,
    backgroundColor: 'rgba(12, 21, 33, 0.6)',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  statIcon: {
    fontSize: 15,
    color: '#fbbf24',
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#fff',
  },
  statSuffix: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8ea6c0',
  },
  statLabel: {
    fontSize: 10,
    color: '#8ea6c0',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  boss: {
    gap: 6,
  },
  bossHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bossLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#e2e8f0',
  },
  bossValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fbbf24',
  },
  bossOpen: {
    color: '#34d399',
  },
  bossTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0c1521',
    overflow: 'hidden',
  },
  bossFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#fbbf24',
  },
  bossFillOpen: {
    backgroundColor: '#34d399',
  },
  bossHint: {
    fontSize: 11,
    color: '#8ea6c0',
  },
  // Raccourcis
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16233a',
    borderWidth: 1,
    borderColor: '#2c4262',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  quickAccent: {
    backgroundColor: '#2e1a5c',
    borderColor: '#7c3aed',
  },
  quickIcon: {
    fontSize: 14,
  },
  quickText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#c4b5fd',
  },
  quickTextAccent: {
    color: '#fff',
  },
  invites: {
    gap: 10,
  },
  // Réglages
  settings: {
    gap: 14,
  },
  settingCard: {
    backgroundColor: '#16233a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2c4262',
    padding: 14,
    gap: 10,
    alignItems: 'center',
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  detail: {
    fontSize: 11,
    color: '#8ea6c0',
    textAlign: 'center',
  },
  deleteLink: {
    alignSelf: 'center',
    paddingVertical: 8,
  },
  deleteLinkText: {
    color: '#f87171',
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  dangerCard: {
    borderColor: '#7f1d1d',
  },
  dangerTitle: {
    color: '#f87171',
  },
  accountCard: {
    alignSelf: 'stretch',
    backgroundColor: '#16233a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#5b45a0',
    padding: 16,
    gap: 10,
  },
  linkBox: {
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
  },
  googleButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  googleButtonText: {
    color: '#1f2937',
    fontSize: 14,
    fontWeight: '700',
  },
  accountTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  accountText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#b7c8da',
  },
  accountHint: {
    fontSize: 11,
    color: '#8ea6c0',
    textAlign: 'center',
  },
  input: {
    backgroundColor: '#0c1521',
    borderWidth: 1,
    borderColor: '#3a5a82',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#fff',
  },
  error: {
    fontSize: 12,
    color: '#f87171',
  },
  primaryButton: {
    backgroundColor: '#7c3aed',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.4,
  },
  secondaryButton: {
    backgroundColor: '#243a5a',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#b7c8da',
    fontSize: 14,
    fontWeight: '600',
  },
  dangerButton: {
    backgroundColor: '#991b1b',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flex: {
    flex: 1,
  },
});
