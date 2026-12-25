import type { Solde } from '../credits';
import { dirhams } from '../format';
import type { Zone } from '../types';

/** Seuils d'alerte, en % du crédit consommé (engagé + réglé) */
const SEUIL_ATTENTION = 80;
const SEUIL_CRITIQUE = 95;

/** Part consommée (engagé + réglé), en %, et alerte éventuelle : même règle dans la jauge et dans les listes compactes */
export function etatCredit(solde: Solde) {
  const credit = Number(solde.credit);
  const consomme = Number(solde.engage) + Number(solde.regle);
  const taux = credit > 0 ? (consomme / credit) * 100 : consomme > 0 ? 100 : 0;
  const alerte = credit === 0 ? null
    : Number(solde.disponible) <= 0 ? { texte: 'Crédit épuisé', classe: 'bg-red-100 text-red-700' }
    : taux >= SEUIL_CRITIQUE ? { texte: 'Presque épuisé', classe: 'bg-red-100 text-red-700' }
    : taux >= SEUIL_ATTENTION ? { texte: 'À surveiller', classe: 'bg-amber-100 text-amber-800' }
    : null;
  return { taux, alerte };
}

/** Crédit annuel d'un régime : barre de consommation et montants. La couleur est toujours accompagnée d'un texte. */
export default function JaugeCredit({ zone, solde, cloture = false }: { zone: Zone; solde: Solde; /** Exercice terminé : plus rien à surveiller, pas d'alerte */ cloture?: boolean }) {
  const credit = Number(solde.credit);
  const { taux, alerte } = etatCredit(solde);
  const largeur = (m: string) => `${credit > 0 ? Math.min(100, (Number(m) / credit) * 100) : 0}%`;

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">Indemnités {zone === 'interieur' ? 'intérieures' : 'étrangères'}</p>
        {alerte && !cloture && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${alerte.classe}`}>{alerte.texte}</span>}
      </div>
      <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
        {dirhams(solde.disponible)} <span className="text-sm font-medium text-slate-500">DH disponibles</span>
      </p>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-slate-100" role="img"
        aria-label={`${Math.round(taux)} % du crédit consommé`}>
        <span className="bg-cdc-600" style={{ width: largeur(solde.regle) }} />
        <span className="bg-or-500" style={{ width: largeur(solde.engage) }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div><dt className="text-slate-500">Crédit</dt><dd className="font-mono font-semibold text-slate-800">{dirhams(solde.credit)}</dd></div>
        <div><dt className="flex items-center gap-1 text-slate-500"><span className="h-2 w-2 rounded-full bg-cdc-600" /> Réglé</dt><dd className="font-mono font-semibold text-slate-800">{dirhams(solde.regle)}</dd></div>
        <div><dt className="flex items-center gap-1 text-slate-500"><span className="h-2 w-2 rounded-full bg-or-500" /> Engagé</dt><dd className="font-mono font-semibold text-slate-800">{dirhams(solde.engage)}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-slate-500">{taux.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % consommé</p>
    </div>
  );
}
