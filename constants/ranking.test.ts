/// <reference types="jest" />
import { rankLabel, sharedRanks } from './ranking';

describe('Rangs du classement', () => {
  test('sans égalité : 1, 2, 3', () => {
    expect(sharedRanks([300, 200, 100])).toEqual([1, 2, 3]);
  });
  test('même score = même rang, puis on saute les places partagées', () => {
    expect(sharedRanks([500, 400, 400, 300])).toEqual([1, 2, 2, 4]);
    expect(sharedRanks([500, 500, 500, 100])).toEqual([1, 1, 1, 4]);
    expect(sharedRanks([10, 9, 8, 8])).toEqual([1, 2, 3, 3]);
  });
  test('liste vide', () => {
    expect(sharedRanks([])).toEqual([]);
  });
  test('médailles pour les 3 premiers rangs', () => {
    expect(rankLabel(1)).toBe('🥇');
    expect(rankLabel(3)).toBe('🥉');
    expect(rankLabel(4)).toBe('4');
  });
});
