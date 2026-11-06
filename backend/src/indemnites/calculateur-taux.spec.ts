import { calculerTaux, ErreurCalcul } from './calculateur-taux.js';

describe('calculerTaux', () => {
  describe('exemples du cahier des charges (même jour)', () => {
    it.each([
      ['05:00', '21:00', 3],
      ['00:00', '03:00', 0],
      ['09:00', '21:00', 2],
      ['09:00', '14:00', 1],
      ['13:00', '21:00', 1],
      ['22:00', '23:00', 0],
      // Limites
      ['05:45', '21:00', 3], // dernier quart d'heure avant 06h00 : 1er taux compté
      ['06:00', '21:00', 2], // 06h00 pile : 1er taux perdu
      ['11:45', '12:00', 1], // taux du milieu
      ['12:00', '20:45', 0], // départ à 12h00 : pas de taux du milieu
      ['05:00', '20:45', 2], // retour avant 21h00 : pas de 3e taux
      ['21:00', '23:45', 0], // départ à 21h00 : pas de 3e taux
    ])('%s → %s = %i taux', (depart, retour, attendu) => {
      const r = calculerTaux(`2026-04-11T${depart}`, `2026-04-11T${retour}`);
      expect(r.nbTaux).toBe(attendu);
      expect(r.joursCalendaires).toBe(1);
    });
  });

  it('plusieurs jours : jours intermédiaires = 3 taux', () => {
    const r = calculerTaux('2026-10-13T08:00', '2026-10-16T19:00');
    expect(r.tauxParJour).toEqual({
      '2026-10-13': 2,
      '2026-10-14': 3,
      '2026-10-15': 3,
      '2026-10-16': 2,
    });
    expect(r.nbTaux).toBe(10);
    expect(r.joursAvecTaux).toBe(4);
    expect(r.joursCalendaires).toBe(4);
  });

  it('le jour du retour compte dans les jours calendaires (étranger)', () => {
    // Retour le lendemain à 02h00 : 0 taux ce jour-là, mais le jour compte quand même
    const r = calculerTaux('2026-05-01T08:00', '2026-05-02T02:00');
    expect(r.joursAvecTaux).toBe(1);
    expect(r.joursCalendaires).toBe(2);
  });

  it('passe correctement les fins de mois et années bissextiles', () => {
    const r = calculerTaux('2028-02-28T08:00', '2028-03-01T10:00');
    expect(Object.keys(r.tauxParJour)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
  });

  it.each([
    ['2026-10-13T18:00', '2026-10-13T09:00', 'postérieure'],
    ['2026-10-13T18:00', '2026-10-13T18:00', 'postérieure'],
    ['2026-10-13T08:10', '2026-10-13T18:00', '00, 15, 30 ou 45'],
    ['2026-02-30T08:00', '2026-03-01T18:00', 'date invalide'],
    ['13/10/2026 08:00', '2026-10-13T18:00', 'format'],
  ])('refuse %s → %s', (depart, retour, message) => {
    expect(() => calculerTaux(depart, retour)).toThrow(ErreurCalcul);
    expect(() => calculerTaux(depart, retour)).toThrow(message);
  });
});
