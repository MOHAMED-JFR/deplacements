import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Stamp, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import Fenetre from '../../composants/Fenetre';
import { useNotifier } from '../../composants/Notifications';
import { CLE_CREDITS } from '../../credits';
import { dirhams } from '../../format';
import { LIBELLE_REGLEMENT, type OrdreMission, type StatutOrdre } from '../../types';

/** Même limite que le serveur (LotDto) */
const MAX_LOT = 100;

type Action = 'viser' | 'regler';

/** Action possible sur un ordre selon son statut ; droit nécessaire */
export const ACTIONS_LOT: Record<Action, { statut: StatutOrdre; permission: string; libelle: string; fait: string; icone: LucideIcon; classe: string }> = {
  viser: { statut: 'enregistre', permission: 'ordres.viser', libelle: 'Viser', fait: 'visé(s)', icone: Stamp, classe: 'bg-amber-600 hover:bg-amber-700' },
  regler: { statut: 'vise', permission: 'ordres.regler', libelle: 'Régler', fait: 'réglé(s)', icone: BadgeCheck, classe: 'bg-cdc-700 hover:bg-cdc-800' },
};

interface ResultatLot {
  faits: { uid: string; numero: string | null }[];
  refuses: { uid: string; numero: string | null; raison: string }[];
}

const total = (ordres: OrdreMission[]) => (ordres.reduce((s, o) => s + Math.round(Number(o.totalNet) * 100), 0) / 100).toFixed(2);

/** Barre affichée quand des ordres sont cochés dans la liste : viser ou régler toute la sélection. */
export default function ActionsGroupees({ selection, onVider, onTermine }: { selection: OrdreMission[]; onVider: () => void; onTermine: () => void }) {
  const client = useQueryClient();
  const notifier = useNotifier();
  const [action, setAction] = useState<Action | null>(null);
  const [resultat, setResultat] = useState<{ action: Action; r: ResultatLot } | null>(null);

  const pour = (a: Action) => selection.filter((o) => o.statut === ACTIONS_LOT[a].statut);
  const actifs = action ? pour(action) : [];

  const execution = useMutation({
    mutationFn: ({ a, uids }: { a: Action; uids: string[] }) => api.post<ResultatLot>(`/ordres-mission/lot/${a}`, { uids }),
    onSuccess: (r, { a }) => {
      if (r.faits.length > 0) notifier('succes', `${r.faits.length} ordre(s) ${ACTIONS_LOT[a].fait}.`);
      if (r.refuses.length > 0) setResultat({ action: a, r });
      onTermine();
    },
    onError: (e: Error) => notifier('erreur', e.message),
    // Même après une erreur : une partie des ordres a pu être traitée
    onSettled: () => {
      for (const cle of ['ordres', 'ordre', CLE_CREDITS]) client.invalidateQueries({ queryKey: [cle] });
      setAction(null);
    },
  });

  return (
    <>
      {selection.length > 0 && (
        <section aria-label="Actions sur la sélection"
          className="sticky bottom-3 z-20 flex flex-col gap-3 rounded-2xl border border-cdc-700 bg-white p-3 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <p className="text-sm text-slate-700" aria-live="polite">
            <strong className="text-slate-900">{selection.length} ordre(s) sélectionné(s)</strong> • {dirhams(total(selection))} DH
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onVider} className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
              <X className="h-4 w-4" /> Tout décocher
            </button>
            {(Object.keys(ACTIONS_LOT) as Action[]).map((a) => {
              const { libelle, icone: Icone, classe } = ACTIONS_LOT[a];
              const n = pour(a).length;
              if (n === 0) return null;
              return (
                <button key={a} type="button" onClick={() => setAction(a)} disabled={n > MAX_LOT} title={n > MAX_LOT ? `${MAX_LOT} ordres au maximum à la fois` : undefined}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${classe}`}>
                  <Icone className="h-4 w-4" /> {libelle} ({n})
                </button>
              );
            })}
          </div>
        </section>
      )}

      <BoiteConfirmation
        ouvert={action !== null}
        titre={action === 'viser' ? `Viser ${actifs.length} ordre(s) ?` : `Marquer ${actifs.length} ordre(s) comme réglé(s) ?`}
        message={action && (
          <>
            <p>Montant total : <strong>{dirhams(total(actifs))} DH</strong></p>
            <ul className="mt-2 max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-xs">
              {actifs.map((o) => (
                <li key={o.uid} className="flex items-start justify-between gap-2 px-2.5 py-1.5">
                  <span className="min-w-0"><span className="font-mono font-semibold text-slate-800">{o.numero}</span><br />{o.fonctionnaire.nom} {o.fonctionnaire.prenom}</span>
                  <span className="shrink-0 text-right font-mono">{dirhams(o.totalNet)} DH{action === 'regler' && <span className="block font-sans text-slate-500">{LIBELLE_REGLEMENT[o.modeReglement]}</span>}</span>
                </li>
              ))}
            </ul>
            {action === 'regler' && <p className="mt-2 text-amber-700">À confirmer seulement si ces agents ont bien été payés : seul l’administrateur national peut supprimer un ordre réglé.</p>}
          </>
        )}
        libelleConfirmer={action ? `${ACTIONS_LOT[action].libelle} (${actifs.length})` : ''}
        onConfirmer={() => (action ? execution.mutateAsync({ a: action, uids: actifs.map((o) => o.uid) }).then(() => undefined, () => undefined) : undefined)}
        onAnnuler={() => setAction(null)}
      />

      {resultat && (
        <Fenetre titre={`${resultat.r.refuses.length} ordre(s) non traité(s)`} onFermer={() => setResultat(null)}>
          <p className="text-sm text-slate-600">
            {resultat.r.faits.length > 0 ? `${resultat.r.faits.length} ordre(s) ${ACTIONS_LOT[resultat.action].fait}. ` : ''}Ceux-ci n’ont pas été modifiés :
          </p>
          <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto">
            {resultat.r.refuses.map((x) => (
              <li key={x.uid} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                <strong className="font-mono">{x.numero ?? 'Ordre'}</strong> — {x.raison}
              </li>
            ))}
          </ul>
          <div className="mt-4 text-right">
            <button type="button" onClick={() => setResultat(null)} className="rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800">Fermer</button>
          </div>
        </Fenetre>
      )}
    </>
  );
}
