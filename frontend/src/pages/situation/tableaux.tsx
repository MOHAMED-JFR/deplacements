import type { ReactNode } from 'react';
import { Link } from 'react-router';
import BadgeStatut from '../../composants/BadgeStatut';
import { trierListe, type EtatTri } from '../../composants/EnTeteTri';
import { dateFr, dirhams, dirhamsComptable } from '../../format';
import { LIBELLE_STATUT } from '../../types';
import type { Cumul, LigneRegistre } from './PageSituation';

/**
 * Colonnes du registre de la situation, partagées par l'écran et le PDF :
 * l'utilisateur choisit celles qu'il veut voir, le PDF reprend le même choix.
 */

export type CleTriRegistre = 'numero' | 'periode' | 'agent' | 'juridiction' | 'destination' | 'jours' | 'sejour' | 'annexes' | 'net';

export type CleColonne =
  | 'numero' | 'tracabilite' | 'dateOrdre' | 'statut' | 'agent' | 'grade' | 'juridiction'
  | 'destination' | 'periode' | 'jours' | 'taux' | 'sejour' | 'annexes' | 'net';

/** « 2026-11-10T05:30 » → « 10/11/26 05h30 » (compact pour le tableau imprimé) */
export const dateCourte = (v: string) => {
  if (!v) return '—';
  const [d, h] = dateFr(v).split(' ');
  return `${d.slice(0, 6)}${d.slice(8)} ${h?.replace(':', 'h') ?? ''}`.trim();
};

const somme = (montants: string[]) => montants.reduce((t, m) => t + Math.round(Number(m) * 100), 0) / 100;

export interface Colonne {
  cle: CleColonne;
  libelle: string;
  /** Toujours affichée (sert à identifier la ligne) */
  obligatoire?: boolean;
  /** Affichée tant que l'utilisateur n'a rien choisi */
  parDefaut: boolean;
  tri?: CleTriRegistre;
  /** Premier sens au clic : décroissant pour les montants et les dates */
  premierSens?: 'asc' | 'desc';
  alignement?: 'centre' | 'droite';
  ecran: (l: LigneRegistre) => ReactNode;
  imprime: (l: LigneRegistre) => ReactNode;
  /** Classes de la cellule imprimée (police, retour à la ligne) */
  classeImprime?: string;
  /** Total en pied de tableau */
  total?: (lignes: LigneRegistre[]) => { ecran: ReactNode; imprime: ReactNode };
}

const corps = (l: LigneRegistre) => (l.corps === 'magistrat' ? 'Magistrat' : 'Fonctionnaire');
const taux = (lignes: LigneRegistre[]) => lignes.reduce((t, l) => t + (l.modeCalcul === 'par_taux' ? l.nbTaux : 0), 0);

function totalMontant(champ: 'sejour' | 'annexes' | 'net') {
  return (lignes: LigneRegistre[]) => {
    const v = somme(lignes.map((l) => l[champ]));
    return { ecran: dirhams(v), imprime: dirhamsComptable(v) };
  };
}

export const COLONNES: Colonne[] = [
  {
    cle: 'numero', libelle: 'N° ordre', obligatoire: true, parDefaut: true, tri: 'numero',
    ecran: (l) => <Link to={`/ordres/${l.uid}`} className="font-mono font-semibold whitespace-nowrap text-cdc-800 hover:underline">{l.numero}</Link>,
    imprime: (l) => l.numero, classeImprime: 'font-mono whitespace-nowrap',
  },
  {
    cle: 'tracabilite', libelle: 'N° traçabilité', parDefaut: false,
    ecran: (l) => <span className="font-mono text-xs whitespace-nowrap">{l.numeroTracabilite}</span>,
    imprime: (l) => l.numeroTracabilite, classeImprime: 'font-mono whitespace-nowrap',
  },
  {
    cle: 'dateOrdre', libelle: 'Date de l’ordre', parDefaut: false,
    ecran: (l) => <span className="font-mono text-xs whitespace-nowrap">{dateFr(l.dateOrdre)}</span>,
    imprime: (l) => dateFr(l.dateOrdre), classeImprime: 'font-mono whitespace-nowrap',
  },
  {
    cle: 'statut', libelle: 'Statut', parDefaut: true,
    ecran: (l) => <BadgeStatut statut={l.statut} />,
    imprime: (l) => LIBELLE_STATUT[l.statut], classeImprime: 'whitespace-nowrap',
  },
  {
    cle: 'agent', libelle: 'Bénéficiaire', parDefaut: true, tri: 'agent',
    ecran: (l) => <><p className="font-semibold text-slate-900">{l.agent}</p><p className="text-xs text-slate-500">PPR {l.ppr} • {corps(l)}</p></>,
    imprime: (l) => <><span className="font-semibold">{l.agent}</span><span className="block text-[7.5pt] text-slate-500">PPR {l.ppr} • {corps(l)}</span></>,
  },
  {
    cle: 'grade', libelle: 'Grade', parDefaut: false,
    ecran: (l) => <span className="text-xs">{l.grade}</span>,
    imprime: (l) => l.grade,
  },
  {
    cle: 'juridiction', libelle: 'Juridiction', parDefaut: true, tri: 'juridiction',
    ecran: (l) => <span className="text-xs whitespace-nowrap">{l.juridiction}</span>,
    imprime: (l) => l.juridiction, classeImprime: 'whitespace-nowrap',
  },
  {
    cle: 'destination', libelle: 'Itinéraire', parDefaut: true, tri: 'destination',
    ecran: (l) => <>{l.destinations}{l.pays && <span className="text-slate-500"> ({l.pays})</span>}</>,
    imprime: (l) => <>{l.destinations}{l.pays && ` (${l.pays})`}</>,
  },
  {
    cle: 'periode', libelle: 'Période', parDefaut: true, tri: 'periode', premierSens: 'desc',
    ecran: (l) => <span className="font-mono text-xs whitespace-nowrap">{dateFr(l.debut)}<br /><span className="text-slate-500">au {dateFr(l.fin)}</span></span>,
    imprime: (l) => <>{dateCourte(l.debut)}<br />{dateCourte(l.fin)}</>, classeImprime: 'font-mono text-[7.5pt] whitespace-nowrap',
  },
  {
    cle: 'jours', libelle: 'Jours', parDefaut: true, tri: 'jours', premierSens: 'desc', alignement: 'centre',
    ecran: (l) => <span className="font-mono">{l.nbJours}</span>,
    imprime: (l) => l.nbJours, classeImprime: 'font-mono',
    total: (lignes) => {
      const v = lignes.reduce((t, l) => t + l.nbJours, 0);
      return { ecran: v, imprime: v };
    },
  },
  {
    cle: 'taux', libelle: 'Taux', parDefaut: true, alignement: 'centre',
    ecran: (l) => <span className="font-mono">{l.modeCalcul === 'par_taux' ? l.nbTaux : '—'}</span>,
    imprime: (l) => (l.modeCalcul === 'par_taux' ? l.nbTaux : '—'), classeImprime: 'font-mono',
    total: (lignes) => ({ ecran: taux(lignes), imprime: taux(lignes) }),
  },
  {
    cle: 'sejour', libelle: 'Séjour (DH)', parDefaut: true, tri: 'sejour', premierSens: 'desc', alignement: 'droite',
    ecran: (l) => <span className="font-mono">{dirhams(l.sejour)}</span>,
    imprime: (l) => dirhamsComptable(l.sejour), classeImprime: 'font-mono whitespace-nowrap',
    total: totalMontant('sejour'),
  },
  {
    cle: 'annexes', libelle: 'Frais (DH)', parDefaut: true, tri: 'annexes', premierSens: 'desc', alignement: 'droite',
    ecran: (l) => <span className="font-mono">{dirhams(l.annexes)}</span>,
    imprime: (l) => dirhamsComptable(l.annexes), classeImprime: 'font-mono whitespace-nowrap',
    total: totalMontant('annexes'),
  },
  {
    cle: 'net', libelle: 'Total net (DH)', parDefaut: true, tri: 'net', premierSens: 'desc', alignement: 'droite',
    ecran: (l) => <span className="font-mono font-bold text-slate-900">{dirhams(l.net)}</span>,
    imprime: (l) => dirhamsComptable(l.net), classeImprime: 'font-mono font-bold whitespace-nowrap',
    total: totalMontant('net'),
  },
];

export const COLONNES_PAR_DEFAUT: CleColonne[] = COLONNES.filter((c) => c.parDefaut).map((c) => c.cle);

/** Garde les seules colonnes connues, dans l'ordre du registre, avec les obligatoires */
export function normaliserColonnes(cles: readonly string[]): CleColonne[] {
  const choisies = new Set(cles);
  return COLONNES.filter((c) => c.obligatoire || choisies.has(c.cle)).map((c) => c.cle);
}

export const estListeColonnes = (v: unknown): v is CleColonne[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string' && COLONNES.some((c) => c.cle === x));

/**
 * Pied de tableau : « Total » occupe les premières colonnes sans total,
 * puis chaque colonne chiffrée reçoit sa somme.
 */
export function cellulesTotal(colonnes: Colonne[]) {
  const premiere = colonnes.findIndex((c) => c.total);
  const etiquette = premiere === -1 ? colonnes.length : premiere;
  return { etiquette, suite: colonnes.slice(etiquette) };
}

export const classeAlignement = (c: Colonne) => (c.alignement === 'droite' ? 'text-right' : c.alignement === 'centre' ? 'text-center' : '');

// ───────────── Cumuls (par agent, juridiction, mois) ─────────────

export type CleTriCumul = 'libelle' | 'missions' | 'jours' | 'net' | 'regle' | 'encours';
export const TRIS_CUMUL: CleTriCumul[] = ['libelle', 'missions', 'jours', 'net', 'regle', 'encours'];

/** Même ordre à l'écran et dans le PDF ; sans tri choisi, l'ordre du serveur (montant décroissant ou mois) */
export function trierCumuls<T extends { texteTri: string; c: Cumul }>(lignes: T[], tri: EtatTri<CleTriCumul>): T[] {
  if (!tri.cle) return lignes;
  const valeur: Record<CleTriCumul, (l: T) => string | number> = {
    libelle: (l) => l.texteTri,
    missions: (l) => l.c.nbMissions,
    jours: (l) => l.c.nbJours,
    net: (l) => Number(l.c.totalNet),
    regle: (l) => Number(l.c.montantRegle),
    encours: (l) => Number(l.c.montantEnCours),
  };
  return trierListe(lignes, valeur[tri.cle], tri.sens);
}
