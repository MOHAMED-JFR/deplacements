import type { ModeCalcul, Zone } from '../generated/prisma/enums.js';
import { calculerTaux, type ResultatTaux } from './calculateur-taux.js';
import { enCentimes, enDirhams } from './montants.js';

export interface BaremeApplique {
  mode: ModeCalcul;
  /** Montant unitaire en DH (par taux ou par jour), en texte pour éviter les erreurs d'arrondi */
  montant: string;
}

export interface ResultatSejour extends ResultatTaux {
  modeCalcul: ModeCalcul;
  /** Quantité facturée : nombre de taux ou nombre de jours */
  quantite: number;
  montantUnitaire: string;
  montantSejour: string;
}

/**
 * Indemnité de séjour d'un déplacement isolé.
 *  - Intérieur, par taux (fonctionnaires)  : nombre de taux × montant
 *  - Intérieur, par jour (magistrats)      : jours ayant au moins 1 taux × montant
 *  - Étranger (tous, par jour)             : jours du départ au retour inclus × montant
 * Pour un ordre à plusieurs étapes, utiliser calculerOrdre (évite de payer deux fois le même jour).
 */
export function calculerSejour(
  zone: Zone,
  bareme: BaremeApplique,
  depart: string,
  retour: string,
): ResultatSejour {
  const r = calculerTaux(depart, retour);

  const quantite =
    bareme.mode === 'par_taux'
      ? r.nbTaux
      : zone === 'etranger'
        ? r.joursCalendaires
        : r.joursAvecTaux;

  return {
    ...r,
    modeCalcul: bareme.mode,
    quantite,
    montantUnitaire: enDirhams(enCentimes(bareme.montant)),
    montantSejour: enDirhams(enCentimes(bareme.montant) * quantite),
  };
}
