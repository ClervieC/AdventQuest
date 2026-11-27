import { homeLines, isNewZone, resultLine } from './elf';

const won = (...list: number[]) => Object.fromEntries(list.map((day) => [day, { fragmentWon: true, bestScore: 1500, attempts: 1 }]));

describe('Grelot : répliques de l’accueil', () => {
  it('avant la saison : il se présente', () => {
    const lines = homeLines({ currentDay: 0, days: {}, username: 'Clervie', newZone: false });
    expect(lines[0].text.fr).toMatch(/^Salut Clervie ! Moi, c’est Grelot/);
    expect(lines[0].text.en).toMatch(/^Hi Clervie! I’m Jingle/);
  });

  it('nouvelle zone : il la raconte d’abord', () => {
    const lines = homeLines({ currentDay: 6, days: won(1, 2, 3, 4, 5), username: null, newZone: true });
    expect(lines[0].text.fr).toMatch(/La Forêt Gelée/);
    expect(lines[1].text.fr).toMatch(/La case 6 est ouverte/);
  });

  it('jour gagné : il félicite et annonce la case de demain', () => {
    const lines = homeLines({ currentDay: 7, days: won(5, 6, 7), username: null, newZone: false });
    expect(lines[0].mood).toBe('cheer');
    expect(lines[0].text.fr).toMatch(/Reviens demain à minuit pour la case 8/);
    // série de 3 : 2 jours avant le hint
    expect(lines.some((line) => /3 jours gagnés d’affilée ! Encore 2/.test(line.text.fr))).toBe(true);
  });

  it('jour raté : il rassure', () => {
    const lines = homeLines({ currentDay: 4, days: { 4: { fragmentWon: false, bestScore: 0, attempts: 2 } }, username: null, newZone: false });
    expect(lines[0].text.fr).toMatch(/te résiste/);
  });

  it('jour 24 : le portail selon les fragments', () => {
    expect(homeLines({ currentDay: 24, days: won(1, 2, 3), username: null, newZone: false })[0].text.fr).toMatch(/ne s’ouvre qu’avec 12 fragments/);
    const many = won(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12);
    expect(homeLines({ currentDay: 24, days: many, username: null, newZone: false })[0].text.fr).toMatch(/le portail s’ouvrira pour toi/);
  });

  it('après la saison : bilan', () => {
    expect(homeLines({ currentDay: 25, days: won(1, 2), username: null, newZone: false })[0].text.fr).toMatch(/2 fragments/);
  });
});

describe('Grelot : réactions', () => {
  it('victoire, défaite, record, boss', () => {
    const base = { day: 3, attempts: 1, newRecord: false, practice: false, boss: false };
    expect(resultLine({ ...base, success: true }).mood).toBe('cheer');
    expect(['sad', 'think']).toContain(resultLine({ ...base, success: false }).mood);
    expect(resultLine({ ...base, success: true, newRecord: true }).text.fr).toMatch(/Nouveau record/);
    expect(resultLine({ ...base, success: true, boss: true }).text.fr).toMatch(/GRIMNOIR EST VAINCU/);
  });
});

describe('isNewZone', () => {
  it('seulement pendant la saison, pour une zone pas encore racontée', () => {
    expect(isNewZone([], 1)).toBe(true);
    expect(isNewZone(['village'], 3)).toBe(false);
    expect(isNewZone(['village'], 6)).toBe(true);
    expect(isNewZone([], 0)).toBe(false);
    expect(isNewZone([], 25)).toBe(false);
  });
});
