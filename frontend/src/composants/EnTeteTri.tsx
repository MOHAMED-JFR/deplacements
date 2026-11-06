import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';

export type SensTri = 'asc' | 'desc';

export interface EtatTri<K extends string> {
  cle: K | null;
  sens: SensTri;
}

/**
 * Tri d'un tableau : un clic sur une colonne trie selon cette colonne,
 * un second clic inverse le sens.
 * `premierSens` : sens du premier clic (décroissant pour les montants et les dates, en général).
 */
export function useTri<K extends string>(initial: EtatTri<K> = { cle: null, sens: 'asc' }) {
  const [tri, setTri] = useState<EtatTri<K>>(initial);
  const basculer = (cle: K, premierSens: SensTri = 'asc') =>
    setTri((t) => (t.cle === cle ? { cle, sens: t.sens === 'asc' ? 'desc' : 'asc' } : { cle, sens: premierSens }));
  /** Choix direct (liste « Trier par » de la vue en cartes) */
  const definir = (cle: K | null, sens: SensTri) => setTri({ cle, sens });
  return { tri, basculer, definir };
}

/** Ajoute tri et sens à des paramètres d'adresse (rien si aucun tri choisi) */
export function avecTri<K extends string>(p: URLSearchParams, tri: EtatTri<K>) {
  if (tri.cle) {
    p.set('tri', tri.cle);
    p.set('sens', tri.sens);
  }
  return p;
}

/** En-tête de colonne cliquable (flèches ↑ ↓) */
export function EnTeteTri<K extends string>({
  cle,
  tri,
  onTri,
  premierSens = 'asc',
  droite = false,
  className = '',
  children,
}: {
  cle: K;
  tri: EtatTri<K>;
  onTri: (cle: K, premierSens: SensTri) => void;
  premierSens?: SensTri;
  /** Colonne alignée à droite (montants) */
  droite?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const actif = tri.cle === cle;
  const Icone = !actif ? ArrowUpDown : tri.sens === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className={`${className} ${droite ? 'text-right' : ''}`} aria-sort={actif ? (tri.sens === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onTri(cle, premierSens)}
        className={`inline-flex items-center gap-1 uppercase hover:text-slate-800 ${droite ? 'flex-row-reverse' : ''} ${actif ? 'text-cdc-700' : ''}`}
        title={actif ? `Trié ${tri.sens === 'asc' ? 'croissant' : 'décroissant'} — cliquer pour inverser` : 'Cliquer pour trier'}
      >
        {children}
        <Icone className={`no-print h-3.5 w-3.5 shrink-0 ${actif ? '' : 'opacity-40'}`} aria-hidden="true" />
      </button>
    </th>
  );
}

/** Trie une liste complète déjà chargée (tableaux de cumuls) */
export function trierListe<T>(liste: T[], valeur: (x: T) => string | number | null, sens: SensTri): T[] {
  return [...liste].sort((a, b) => {
    const va = valeur(a);
    const vb = valeur(b);
    if (va === vb) return 0;
    if (va === null || va === '') return 1;
    if (vb === null || vb === '') return -1;
    const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr', { numeric: true, sensitivity: 'base' });
    return sens === 'asc' ? r : -r;
  });
}
