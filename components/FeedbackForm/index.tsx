import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError, submitFeedback } from '../../services/api';
import { useI18n } from '../../services/i18n';

interface FeedbackFormProps {
  /** 1 à 24 : avis sur le jeu de ce jour · 0 : retour général sur le site (profil) */
  day: number;
  /** Testeur : formulaire déplié et titre « avis de testeur » · joueur : simple bouton qui déplie le formulaire */
  tester?: boolean;
}

/** Avis après une partie (ou retour général) : une note, ce qui a plu, ce qui peut changer. Envoyé à l'admin. */
export function FeedbackForm({ day, tester = false }: FeedbackFormProps) {
  const { tr } = useI18n();
  const general = day === 0;
  const [open, setOpen] = useState(tester || general);
  const [rating, setRating] = useState<number | null>(null);
  const [liked, setLiked] = useState('');
  const [toChange, setToChange] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error' | 'limit'>('idle');

  const canSend = (rating !== null || liked.trim() !== '' || toChange.trim() !== '') && status !== 'sending';

  const handleSend = async () => {
    if (!canSend) return;
    setStatus('sending');
    try {
      await submitFeedback(day, liked, toChange, rating);
      setStatus('sent');
    } catch (error) {
      setStatus(error instanceof ApiError && error.code === 'too_much_feedback' ? 'limit' : 'error');
    }
  };

  const title = general
    ? tr('💬 Un retour sur AdventQuest ?', '💬 Any feedback on AdventQuest?')
    : tester
    ? tr('🧪 Ton avis de testeur', '🧪 Your tester feedback')
    : tr('💬 Ton avis sur ce jeu', '💬 Your opinion on this game');

  if (!open) {
    return (
      <Pressable style={styles.toggle} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityState={{ expanded: false }}>
        <Text style={styles.toggleText}>{tr('💬 Donner mon avis sur ce jeu', '💬 Rate this game')}</Text>
      </Pressable>
    );
  }

  if (status === 'sent') {
    return (
      <View style={styles.card}>
        <Text style={styles.sent}>{tr('✅ Merci ! Ton retour a bien été envoyé.', '✅ Thanks! Your feedback has been sent.')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {general && (
        <Text style={styles.intro}>
          {tr(
            'Un bug, une idée, un jeu que tu aimerais voir, ce qui te plaît ou t’agace : tout nous aide à améliorer le site.',
            'A bug, an idea, a game you’d like to see, what you love or what annoys you: it all helps us improve the site.'
          )}
        </Text>
      )}
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(rating === n ? null : n)} hitSlop={6} accessibilityLabel={tr(`${n} étoile${n > 1 ? 's' : ''}`, `${n} star${n > 1 ? 's' : ''}`)}>
            <Text style={[styles.star, rating !== null && n <= rating && styles.starOn]}>★</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={liked}
        onChangeText={setLiked}
        placeholder={general ? tr('Ce que tu aimes sur le site', 'What you like about the site') : tr('Ce qui t’a plu', 'What you liked')}
        placeholderTextColor="#8ea6c0"
        multiline
        maxLength={2000}
        style={styles.input}
      />
      <TextInput
        value={toChange}
        onChangeText={setToChange}
        placeholder={
          general
            ? tr('Un bug, une idée, ce qui peut être amélioré', 'A bug, an idea, what could be improved')
            : tr('Ce qui peut être changé ou amélioré', 'What could be changed or improved')
        }
        placeholderTextColor="#8ea6c0"
        multiline
        maxLength={2000}
        style={styles.input}
      />
      {status === 'limit' && (
        <Text style={styles.error}>{tr('Tu as déjà envoyé beaucoup d’avis aujourd’hui : réessaie demain. Merci !', 'You’ve already sent a lot of feedback today: try again tomorrow. Thanks!')}</Text>
      )}
      {status === 'error' && <Text style={styles.error}>{tr('Envoi impossible, vérifie ta connexion et réessaie.', 'Couldn’t send, check your connection and try again.')}</Text>}
      <Pressable style={[styles.button, !canSend && styles.disabled]} onPress={handleSend} disabled={!canSend}>
        {status === 'sending' ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{tr('Envoyer mon retour', 'Send my feedback')}</Text>}
      </Pressable>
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
    borderColor: '#5b45a0',
    padding: 14,
    gap: 10,
  },
  toggle: {
    marginTop: 20,
    alignSelf: 'center',
    backgroundColor: '#16233a',
    borderWidth: 1,
    borderColor: '#5b45a0',
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  intro: {
    fontSize: 12,
    lineHeight: 17,
    color: '#b7c8da',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#c4b5fd',
  },
  stars: {
    flexDirection: 'row',
    gap: 6,
  },
  star: {
    fontSize: 26,
    color: '#3a5a82',
  },
  starOn: {
    color: '#fbbf24',
  },
  input: {
    minHeight: 60,
    backgroundColor: '#0c1521',
    borderWidth: 1,
    borderColor: '#3a5a82',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#fff',
    textAlignVertical: 'top',
  },
  error: {
    fontSize: 12,
    color: '#f87171',
  },
  button: {
    backgroundColor: '#7c3aed',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.4,
  },
  sent: {
    fontSize: 13,
    color: '#34d399',
    textAlign: 'center',
  },
});
