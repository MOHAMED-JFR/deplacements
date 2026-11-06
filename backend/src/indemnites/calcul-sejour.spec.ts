import { calculerSejour } from './calcul-sejour.js';

describe('calculerSejour (barème × taux ou jours)', () => {
  it.each([
    // [cas, zone, mode, montant, départ, retour, quantité, total]
    ['Échelle 6, 3 taux', 'interieur', 'par_taux', '40', '2026-04-11T05:00', '2026-04-11T21:00', 3, '120.00'],
    ['Échelle 8/9/10, 09h→14h = 1 taux', 'interieur', 'par_taux', '60', '2026-04-11T09:00', '2026-04-11T14:00', 1, '60.00'],
    ['Échelle 11, 4 jours (10 taux)', 'interieur', 'par_taux', '80', '2026-10-13T08:00', '2026-10-16T19:00', 10, '800.00'],
    ['Directeur, 1 taux', 'interieur', 'par_taux', '100', '2026-04-11T13:00', '2026-04-11T21:00', 1, '100.00'],
    ['Magistrat principal, 1 jour', 'interieur', 'par_jour', '500', '2026-04-11T05:00', '2026-04-11T21:00', 1, '500.00'],
    ['Magistrat 2e grade, 3 jours', 'interieur', 'par_jour', '400', '2026-09-10T08:00', '2026-09-12T19:00', 3, '1200.00'],
    ['Magistrat, 0 taux = 0 jour', 'interieur', 'par_jour', '400', '2026-04-11T22:00', '2026-04-11T23:00', 0, '0.00'],
    ['Étranger échelle 8, 2 jours', 'etranger', 'par_jour', '900', '2026-05-01T08:00', '2026-05-02T22:00', 2, '1800.00'],
    ['Étranger, retour à 02h00 : le jour du retour compte', 'etranger', 'par_jour', '1500', '2026-05-01T08:00', '2026-05-02T02:00', 2, '3000.00'],
    ['Étranger magistrat exceptionnel, 1 jour', 'etranger', 'par_jour', '1600', '2026-05-01T08:00', '2026-05-01T22:00', 1, '1600.00'],
    ['Montant à centimes', 'interieur', 'par_taux', '33.33', '2026-04-11T05:00', '2026-04-11T21:00', 3, '99.99'],
  ] as const)('%s', (_, zone, mode, montant, depart, retour, quantite, total) => {
    const r = calculerSejour(zone, { mode, montant }, depart, retour);
    expect(r.quantite).toBe(quantite);
    expect(r.montantSejour).toBe(total);
  });
});
