import { calculerOrdre } from './calcul-ordre.js';
import { ErreurCalcul } from './calculateur-taux.js';

const etape = (departLe: string, retourLe: string, montantAnnexes = '0') => ({ departLe, retourLe, montantAnnexes });

describe('calculerOrdre (ordre complet, plusieurs étapes)', () => {
  it('une seule étape = même résultat que le calcul simple', () => {
    const r = calculerOrdre('interieur', { mode: 'par_taux', montant: '60' }, [
      etape('2026-10-13T08:00', '2026-10-16T19:00', '210'),
    ]);
    expect(r.nbTaux).toBe(10);
    expect(r.totalSejour).toBe('600.00');
    expect(r.totalAnnexes).toBe('210.00');
    expect(r.totalNet).toBe('810.00');
  });

  it('deux étapes le même jour se complètent : 3 taux au total', () => {
    // Étape 1 : 05h00→11h45 = taux 1 ; étape 2 : 11h45→21h00 = taux 2 + 3 → total 3
    const r = calculerOrdre('interieur', { mode: 'par_taux', montant: '100' }, [
      etape('2026-04-11T05:00', '2026-04-11T11:45'),
      etape('2026-04-11T11:45', '2026-04-11T21:00'),
    ]);
    expect(r.etapes.map((e) => e.nbTaux)).toEqual([1, 2]);
    expect(r.nbTaux).toBe(3);
    expect(r.totalSejour).toBe('300.00');
  });

  it('retour à 12h00 puis départ à 12h00 : le taux du milieu n’est compté qu’une fois', () => {
    // Étape 1 : 05h→12h = taux 1 + 2 ; étape 2 : 12h→21h = taux 3 (et taux 2 refusé : départ 12h)
    const r = calculerOrdre('interieur', { mode: 'par_taux', montant: '40' }, [
      etape('2026-04-11T05:00', '2026-04-11T12:00'),
      etape('2026-04-11T12:00', '2026-04-11T23:00'),
    ]);
    expect(r.nbTaux).toBe(3);
  });

  it('magistrat : le jour de transition entre deux étapes est payé une seule fois', () => {
    // Rabat→Fès 10/09 08h → 11/09 12h, puis Fès→Oujda 11/09 14h → 12/09 19h : 3 jours, pas 4
    const r = calculerOrdre('interieur', { mode: 'par_jour', montant: '400' }, [
      etape('2026-09-10T08:00', '2026-09-11T12:00'),
      etape('2026-09-11T14:00', '2026-09-12T19:00'),
    ]);
    expect(r.etapes.map((e) => e.nbJours)).toEqual([2, 1]);
    expect(r.nbJours).toBe(3);
    expect(r.totalSejour).toBe('1200.00');
  });

  it('étranger : jours calendaires sans double comptage entre étapes', () => {
    // Paris 01/05→03/05, puis Bruxelles 03/05→05/05 : 5 jours (01 au 05)
    const r = calculerOrdre('etranger', { mode: 'par_jour', montant: '1300' }, [
      etape('2026-05-01T08:00', '2026-05-03T10:00'),
      etape('2026-05-03T14:00', '2026-05-05T02:00', '1500.50'),
    ]);
    expect(r.nbJours).toBe(5);
    expect(r.totalSejour).toBe('6500.00');
    expect(r.totalNet).toBe('8000.50');
  });

  it('refuse des étapes qui se chevauchent', () => {
    expect(() =>
      calculerOrdre('interieur', { mode: 'par_taux', montant: '60' }, [
        etape('2026-04-11T05:00', '2026-04-11T15:00'),
        etape('2026-04-11T14:00', '2026-04-11T21:00'),
      ]),
    ).toThrow(/n° 2 : le départ doit être après le retour/);
  });

  it('indique le numéro de l’étape en erreur', () => {
    expect(() =>
      calculerOrdre('interieur', { mode: 'par_taux', montant: '60' }, [
        etape('2026-04-11T05:00', '2026-04-11T15:00'),
        etape('2026-04-12T08:10', '2026-04-12T21:00'),
      ]),
    ).toThrow(/Déplacement n° 2 : .*00, 15, 30 ou 45/);
  });

  it('refuse un ordre sans étape', () => {
    expect(() => calculerOrdre('interieur', { mode: 'par_taux', montant: '60' }, [])).toThrow(ErreurCalcul);
  });
});
