/// <reference types="jest" />
import { parseChallenge } from './share';

describe('Lien de défi', () => {
  test('score et pseudo valides', () => {
    expect(parseChallenge('1850', 'Clervie')).toEqual({ score: 1850, from: 'Clervie' });
  });
  test('liens invalides ignorés', () => {
    expect(parseChallenge(undefined, 'Clervie')).toBeNull();
    expect(parseChallenge('abc', 'x')).toBeNull();
    expect(parseChallenge('-5', 'x')).toBeNull();
    expect(parseChallenge('0', 'x')).toBeNull();
    expect(parseChallenge('123456789', 'x')).toBeNull();
  });
  test('pseudo nettoyé et raccourci (vide si absent)', () => {
    expect(parseChallenge('100', 'Un\u0000nom\ntrès très très très long')?.from).toBe('Unnomtrès très très ');
    expect(parseChallenge('100', undefined)?.from).toBe('');
  });
});
