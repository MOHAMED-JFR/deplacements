import type { ModeCalcul, Zone } from '../generated/prisma/enums.js';
import type { BaremeApplique } from './calcul-sejour.js';
import { calculerTaux, ErreurCalcul } from './calculateur-taux.js';
import { enCentimes, enDirhams } from './montants.js';

export interface EtapeACalculer {
  departLe: string; // AAAA-MM-JJTHH:mm
  retourLe: string;
  montantAnnexes: string; // DH, ex : "120.50"
}

export interface ResultatEtape {
  /** Taux comptés pour cette étape (après plafond de 3 par jour sur tout l'ordre) */
  nbTaux: number;
  /** Jours comptés pour cette étape (un jour n'est jamais compté deux fois) */
  nbJours: number;
  tauxParJour: Record<string, number>;
  montantSejour: string;
  montantAnnexes: string;
  total: string;
}

export interface ResultatOrdre {
  modeCalcul: ModeCalcul;
  montantUnitaire: string;
  etapes: ResultatEtape[];
  nbTaux: number;
  nbJours: number;
  totalSejour: string;
  totalAnnexes: string;
  totalNet: string;
}

const MAX_TAUX_PAR_JOUR = 3;

/**
 * Calcule un ordre de mission complet (une ou plusieurs étapes).
 *
 * Règles communes à tout l'ordre :
 *  - les étapes doivent se suivre sans se chevaucher ;
 *  - au plus 3 taux par jour, toutes étapes confondues ;
 *  - un jour n'est payé qu'une seule fois (ex : retour d'une étape et départ de la suivante le même jour).
 */
export function calculerOrdre(zone: Zone, bareme: BaremeApplique, etapes: EtapeACalculer[]): ResultatOrdre {
  if (etapes.length === 0) throw new ErreurCalcul('Ajoutez au moins un déplacement.');

  etapes.forEach((e, i) => {
    if (i > 0 && e.departLe < etapes[i - 1].retourLe) {
      throw new ErreurCalcul(
        `Déplacement n° ${i + 1} : le départ doit être après le retour du déplacement n° ${i}.`,
      );
    }
  });

  const unitaire = enCentimes(bareme.montant);
  const tauxUtilises = new Map<string, number>();
  const joursComptes = new Set<string>();

  const resultats = etapes.map((e, i) => {
    let r;
    try {
      r = calculerTaux(e.departLe, e.retourLe);
    } catch (err) {
      throw err instanceof ErreurCalcul ? new ErreurCalcul(`Déplacement n° ${i + 1} : ${err.message}`) : err;
    }

    const tauxParJour: Record<string, number> = {};
    let nbTaux = 0;
    let nbJours = 0;

    for (const [jour, taux] of Object.entries(r.tauxParJour)) {
      const deja = tauxUtilises.get(jour) ?? 0;
      const effectifs = Math.min(taux, MAX_TAUX_PAR_JOUR - deja);
      tauxUtilises.set(jour, deja + effectifs);
      tauxParJour[jour] = effectifs;
      nbTaux += effectifs;

      // Étranger : tous les jours du départ au retour ; intérieur : jours ayant au moins 1 taux
      const jourDu = zone === 'etranger' || taux > 0;
      if (jourDu && !joursComptes.has(jour)) {
        joursComptes.add(jour);
        nbJours++;
      }
    }

    const quantite = bareme.mode === 'par_taux' ? nbTaux : nbJours;
    const sejour = unitaire * quantite;
    const annexes = enCentimes(e.montantAnnexes || '0');

    return { nbTaux, nbJours, tauxParJour, sejour, annexes };
  });

  const totalSejour = resultats.reduce((s, r) => s + r.sejour, 0);
  const totalAnnexes = resultats.reduce((s, r) => s + r.annexes, 0);

  return {
    modeCalcul: bareme.mode,
    montantUnitaire: enDirhams(unitaire),
    etapes: resultats.map((r) => ({
      nbTaux: r.nbTaux,
      nbJours: r.nbJours,
      tauxParJour: r.tauxParJour,
      montantSejour: enDirhams(r.sejour),
      montantAnnexes: enDirhams(r.annexes),
      total: enDirhams(r.sejour + r.annexes),
    })),
    nbTaux: resultats.reduce((s, r) => s + r.nbTaux, 0),
    nbJours: resultats.reduce((s, r) => s + r.nbJours, 0),
    totalSejour: enDirhams(totalSejour),
    totalAnnexes: enDirhams(totalAnnexes),
    totalNet: enDirhams(totalSejour + totalAnnexes),
  };
}
