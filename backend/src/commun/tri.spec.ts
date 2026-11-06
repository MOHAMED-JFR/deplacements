import { comparer } from './tri.js';

describe('comparer (tri des colonnes)', () => {
  it('trie les numéros d’ordre dans l’ordre naturel (2 avant 10)', () => {
    const numeros = ['10/2026-CRC-CASA', '2/2026-CRC-CASA', '1/2026-CRC-CASA'];
    expect([...numeros].sort((a, b) => comparer(a, b, 'asc'))).toEqual(['1/2026-CRC-CASA', '2/2026-CRC-CASA', '10/2026-CRC-CASA']);
  });

  it('ignore les accents et la casse', () => {
    expect(['Zahra', 'élise', 'Ahmed'].sort((a, b) => comparer(a, b, 'asc'))).toEqual(['Ahmed', 'élise', 'Zahra']);
  });

  it('trie les nombres et inverse en sens décroissant', () => {
    expect([5, 100, 20].sort((a, b) => comparer(a, b, 'desc'))).toEqual([100, 20, 5]);
  });

  it('met les valeurs vides à la fin, dans les deux sens', () => {
    expect(['b', null, 'a'].sort((a, b) => comparer(a, b, 'asc'))).toEqual(['a', 'b', null]);
    expect(['b', null, 'a'].sort((a, b) => comparer(a, b, 'desc'))).toEqual(['b', 'a', null]);
  });
});
