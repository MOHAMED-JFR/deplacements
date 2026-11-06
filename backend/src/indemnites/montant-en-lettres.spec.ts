import { entierEnLettres, montantEnLettres } from './montant-en-lettres.js';

describe('entierEnLettres', () => {
  it.each([
    [0, 'zéro'],
    [1, 'un'],
    [16, 'seize'],
    [17, 'dix-sept'],
    [21, 'vingt et un'],
    [22, 'vingt-deux'],
    [60, 'soixante'],
    [70, 'soixante-dix'],
    [71, 'soixante et onze'],
    [77, 'soixante-dix-sept'],
    [80, 'quatre-vingts'],
    [81, 'quatre-vingt-un'],
    [90, 'quatre-vingt-dix'],
    [91, 'quatre-vingt-onze'],
    [99, 'quatre-vingt-dix-neuf'],
    [100, 'cent'],
    [101, 'cent un'],
    [200, 'deux cents'],
    [201, 'deux cent un'],
    [985, 'neuf cent quatre-vingt-cinq'],
    [1000, 'mille'],
    [1001, 'mille un'],
    [1600, 'mille six cents'],
    [2000, 'deux mille'],
    [80_000, 'quatre-vingt mille'],
    [200_000, 'deux cent mille'],
    [221_247, 'deux cent vingt et un mille deux cent quarante-sept'],
    [1_000_000, 'un million'],
    [2_500_000, 'deux millions cinq cent mille'],
  ])('%i → %s', (n, attendu) => {
    expect(entierEnLettres(n)).toBe(attendu);
  });

  it('refuse les montants négatifs ou décimaux', () => {
    expect(() => entierEnLettres(-1)).toThrow(RangeError);
    expect(() => entierEnLettres(1.5)).toThrow(RangeError);
  });
});

describe('montantEnLettres', () => {
  it.each([
    ['985.50', 'Neuf cent quatre-vingt-cinq dirhams et cinquante centimes'],
    ['1200.00', 'Mille deux cents dirhams'],
    ['1.00', 'Un dirham'],
    ['0.01', 'Zéro dirham et un centime'],
    ['60', 'Soixante dirhams'],
    ['3000.5', 'Trois mille dirhams et cinquante centimes'],
    ['1000000.00', 'Un million de dirhams'],
  ])('%s → %s', (montant, attendu) => {
    expect(montantEnLettres(montant)).toBe(attendu);
  });
});
