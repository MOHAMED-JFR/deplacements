import { PAS_MINUTES, REGLES_TAUX } from './regles-taux.js';

/**
 * Calcul des taux et des jours entre un départ et un retour.
 *
 * Les dates sont des heures "murales" marocaines sans fuseau, au format
 * "AAAA-MM-JJTHH:mm". On ne passe jamais par l'objet Date pour l'heure,
 * ce qui évite tout décalage de fuseau horaire (heure d'été, Ramadan...).
 */

export interface ResultatTaux {
  /** date (AAAA-MM-JJ) → nombre de taux (0 à 3) */
  tauxParJour: Record<string, number>;
  nbTaux: number;
  /** Jours ayant au moins 1 taux (magistrats, intérieur) */
  joursAvecTaux: number;
  /** Tous les jours du départ au retour inclus (étranger) */
  joursCalendaires: number;
}

export class ErreurCalcul extends Error {}

const FORMAT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const FIN_DE_JOURNEE = 24 * 60;

interface MomentLocal {
  date: string; // AAAA-MM-JJ
  minutes: number; // minutes depuis minuit
}

function enMinutes(heure: string): number {
  const [h, m] = heure.split(':').map(Number);
  return h * 60 + m;
}

function lire(valeur: string, champ: string): MomentLocal {
  const m = FORMAT.exec(valeur);
  if (!m) throw new ErreurCalcul(`${champ} : format attendu AAAA-MM-JJTHH:mm.`);

  const [, a, mo, j, h, mi] = m.map(Number);
  const verif = new Date(Date.UTC(a, mo - 1, j));
  if (verif.getUTCFullYear() !== a || verif.getUTCMonth() !== mo - 1 || verif.getUTCDate() !== j) {
    throw new ErreurCalcul(`${champ} : date invalide.`);
  }
  if (h > 23 || mi > 59) throw new ErreurCalcul(`${champ} : heure invalide.`);
  if (mi % PAS_MINUTES !== 0) {
    throw new ErreurCalcul(`${champ} : les minutes doivent être 00, 15, 30 ou 45.`);
  }

  return { date: valeur.slice(0, 10), minutes: h * 60 + mi };
}

function jourSuivant(date: string): string {
  const [a, m, j] = date.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + 1)).toISOString().slice(0, 10);
}

function tauxDuJour(debut: number, fin: number): number {
  return REGLES_TAUX.filter(
    (r) => debut < enMinutes(r.departAvant) && fin >= enMinutes(r.retourMin),
  ).length;
}

export function calculerTaux(depart: string, retour: string): ResultatTaux {
  const d = lire(depart, 'Départ');
  const r = lire(retour, 'Retour');

  if (r.date < d.date || (r.date === d.date && r.minutes <= d.minutes)) {
    throw new ErreurCalcul('La date de retour doit être postérieure à la date de départ.');
  }

  const tauxParJour: Record<string, number> = {};
  let jour = d.date;
  let garde = 0;

  while (jour <= r.date) {
    if (++garde > 366) throw new ErreurCalcul('Un déplacement ne peut pas dépasser 1 an.');

    const debut = jour === d.date ? d.minutes : 0;
    const fin = jour === r.date ? r.minutes : FIN_DE_JOURNEE;
    tauxParJour[jour] = tauxDuJour(debut, fin);
    jour = jourSuivant(jour);
  }

  const valeurs = Object.values(tauxParJour);
  return {
    tauxParJour,
    nbTaux: valeurs.reduce((s, t) => s + t, 0),
    joursAvecTaux: valeurs.filter((t) => t > 0).length,
    joursCalendaires: valeurs.length,
  };
}
