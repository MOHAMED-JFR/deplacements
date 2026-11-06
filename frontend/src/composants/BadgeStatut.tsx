import { CheckCheck, FileClock, Lock, Stamp } from 'lucide-react';
import { LIBELLE_STATUT, type StatutOrdre } from '../types';

const STYLE: Record<StatutOrdre, { classe: string; icone: typeof Lock }> = {
  brouillon: { classe: 'border-slate-300 bg-slate-100 text-slate-700', icone: FileClock },
  enregistre: { classe: 'border-sky-200 bg-sky-50 text-sky-800', icone: Lock },
  vise: { classe: 'border-amber-200 bg-amber-50 text-amber-800', icone: Stamp },
  regle: { classe: 'border-cdc-100 bg-cdc-50 text-cdc-700', icone: CheckCheck },
};

export default function BadgeStatut({ statut }: { statut: StatutOrdre }) {
  const { classe, icone: Icone } = STYLE[statut];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classe}`}>
      <Icone className="h-3.5 w-3.5" />
      {LIBELLE_STATUT[statut]}
      {statut === 'regle' && ' (Trésor)'}
    </span>
  );
}
