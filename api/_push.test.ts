import { buildMessage, PushTarget, sameSecret, testMessage } from './_push';

const target = (over: Partial<PushTarget> = {}): PushTarget => ({
  id: 's1',
  user_id: 'u1',
  endpoint: 'https://push.example/1',
  p256dh: 'k',
  auth: 'a',
  locale: 'fr',
  day: 7,
  won_today: false,
  streak: 0,
  ...over,
});

describe('buildMessage', () => {
  it('matin : la case du jour est ouverte, lien vers le jeu', () => {
    expect(buildMessage(target(), 'morning')).toEqual({
      title: '🎁 Jour 7 : ta case est ouverte !',
      body: 'Un nouveau mini-jeu t’attend dans le calendrier.',
      url: '/game/7',
      tag: 'day-7',
    });
  });

  it('matin avec une série : on la rappelle', () => {
    expect(buildMessage(target({ streak: 6 }), 'morning')?.body).toBe('🔥 Série de 6 jours en cours : ne la perds pas !');
  });

  it('matin du jour 24 : le boss', () => {
    expect(buildMessage(target({ day: 24 }), 'morning')?.body).toMatch(/Grimnoir/);
  });

  it('en anglais', () => {
    const m = buildMessage(target({ locale: 'en', streak: 3 }), 'morning');
    expect(m?.title).toBe('🎁 Day 7: your door is open!');
    expect(m?.body).toBe('🔥 3-day streak going: don’t lose it!');
  });

  it('soir : rappel seulement avec une série d’au moins 2 jours', () => {
    expect(buildMessage(target({ streak: 1 }), 'evening')).toBeNull();
    expect(buildMessage(target({ streak: 4 }), 'evening')).toEqual({
      title: '🔥 Ne perds pas ta série de 4 jours !',
      body: 'Il te reste jusqu’à minuit pour gagner le jour 7.',
      url: '/game/7',
      tag: 'day-7',
    });
  });

  it('rien si le jour est déjà gagné ou hors saison', () => {
    expect(buildMessage(target({ won_today: true, streak: 5 }), 'morning')).toBeNull();
    expect(buildMessage(target({ won_today: true, streak: 5 }), 'evening')).toBeNull();
    expect(buildMessage(target({ day: 0 }), 'morning')).toBeNull();
    expect(buildMessage(target({ day: 25 }), 'morning')).toBeNull();
  });
});

describe('testMessage', () => {
  it('dans la langue de l’abonnement', () => {
    expect(testMessage('fr').title).toBe('🔔 Notification de test');
    expect(testMessage('en').title).toBe('🔔 Test notification');
  });
});

describe('sameSecret', () => {
  it('compare les secrets', () => {
    expect(sameSecret('abc', 'abc')).toBe(true);
    expect(sameSecret('abd', 'abc')).toBe(false);
    expect(sameSecret('ab', 'abc')).toBe(false);
    expect(sameSecret(null, 'abc')).toBe(false);
    expect(sameSecret('abc', undefined)).toBe(false);
  });
});
