import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, History, LoaderCircle, Lock, LockOpen, PlusCircle, Wallet } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../../api';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import Fenetre from '../../composants/Fenetre';
import JaugeCredit from '../../composants/JaugeCredit';
import { useNotifier } from '../../composants/Notifications';
import { CLE_CREDITS, useExercices, type Exercice } from '../../credits';
import { aujourdhui, dirhams, horodatageFr } from '../../format';
import type { Zone } from '../../types';

const champ = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100';
const NOM_ZONE: Record<Zone, string> = { interieur: 'intérieures', etranger: 'étrangères' };
/** "1 200 000,50" → "1200000.50" */
const nettoyer = (v: string) => v.replace(/\s/g, '').replace(',', '.');
const MONTANT = /^\d{1,10}(\.\d{1,2})?$/;

type Action = { type: 'cloture' | 'reouverture'; e: Exercice };

/** Crédits annuels des indemnités, pour toute la Cour : ouverture d'un exercice, ajustements, clôture (administrateur). */
export default function SectionCredits() {
  const client = useQueryClient();
  const notifier = useNotifier();
  const { data: exercices, isPending, isError, error } = useExercices();
  const [ouverture, setOuverture] = useState(false);
  const [ajustement, setAjustement] = useState<Exercice | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [historique, setHistorique] = useState<number | null>(null);

  const changer = useMutation({
    mutationFn: ({ type, e, motif }: Action & { motif?: string }) =>
      api.post<Exercice[]>(`/credits/exercices/${e.annee}/${type}`, type === 'reouverture' ? { motif } : {}),
    onSuccess: (r, { type, e }) => {
      client.setQueryData([CLE_CREDITS, 'exercices'], r);
      client.invalidateQueries({ queryKey: [CLE_CREDITS] });
      notifier('succes', type === 'cloture' ? `Exercice ${e.annee} clôturé.` : `Exercice ${e.annee} rouvert.`);
      setAction(null);
    },
    onError: (x: Error) => {
      notifier('erreur', x.message);
      setAction(null);
    },
  });

  // Exercice proposé à l'ouverture : l'année en cours, sinon la première année suivante non ouverte
  const ouverts = new Set((exercices ?? []).map((e) => e.annee));
  let prochaine = Number(aujourdhui().slice(0, 4));
  while (ouverts.has(prochaine)) prochaine++;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-slate-900"><Wallet className="h-5 w-5 text-cdc-600" /> Crédits annuels des indemnités</h2>
          <p className="mt-1 text-sm text-slate-500">
            Un crédit intérieur et un crédit étranger par année, pour toute la Cour. Un ordre qui dépasse le disponible ne peut pas être enregistré.
          </p>
        </div>
        <button type="button" onClick={() => setOuverture(true)} disabled={!exercices}
          className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-50">
          <CalendarPlus className="h-4 w-4" /> Ouvrir un exercice
        </button>
      </header>

      {isPending ? (
        <div className="flex justify-center py-10 text-cdc-700"><LoaderCircle className="h-6 w-6 animate-spin" /></div>
      ) : isError ? (
        <p className="p-6 text-sm text-red-700">{error.message}</p>
      ) : exercices.length === 0 ? (
        <div className="p-6 text-sm text-slate-600">
          <p className="font-medium text-slate-800">Aucun exercice ouvert : les ordres de mission ne sont pas limités.</p>
          <p className="mt-1">Dès l’ouverture du premier exercice, chaque année suivante devra avoir ses propres crédits avant d’y enregistrer un ordre.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {exercices.map((e) => (
            <li key={e.annee} className={`p-5 ${e.clotureLe ? 'bg-slate-50/70' : ''}`}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Exercice {e.annee}</h3>
                <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${e.clotureLe ? 'bg-slate-200 text-slate-700' : 'bg-cdc-50 text-cdc-700'}`}>
                  {e.clotureLe ? <><Lock className="h-3 w-3" /> Clôturé</> : 'Ouvert'}
                </span>
                {e.clotureLe && <span className="text-xs text-slate-500">le {horodatageFr(e.clotureLe)}{e.cloturePar && ` par ${e.cloturePar}`}</span>}
                {e.nonRegles > 0 && <span className="text-xs text-slate-500">{e.nonRegles} ordre(s) pas encore réglé(s)</span>}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <JaugeCredit zone="interieur" solde={e.soldes.interieur} />
                <JaugeCredit zone="etranger" solde={e.soldes.etranger} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1 sm:justify-end">
                <button type="button" onClick={() => setHistorique((h) => (h === e.annee ? null : e.annee))} aria-expanded={historique === e.annee}
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"><History className="h-3.5 w-3.5" /> Mouvements ({e.mouvements.length})</button>
                {e.clotureLe ? (
                  <button type="button" onClick={() => setAction({ type: 'reouverture', e })}
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"><LockOpen className="h-3.5 w-3.5" /> Rouvrir</button>
                ) : (
                  <>
                    <button type="button" onClick={() => setAjustement(e)}
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-cdc-700 hover:bg-cdc-50"><PlusCircle className="h-3.5 w-3.5" /> Augmenter ou diminuer</button>
                    <button type="button" onClick={() => setAction({ type: 'cloture', e })}
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"><Lock className="h-3.5 w-3.5" /> Clôturer</button>
                  </>
                )}
              </div>
              {historique === e.annee && (
                <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Date</th><th>Indemnités</th><th className="text-right">Montant (DH)</th><th className="px-3">Motif</th><th>Par</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {e.mouvements.map((m) => (
                        <tr key={m.id}>
                          <td className="px-3 py-1.5 whitespace-nowrap">{horodatageFr(m.le)}</td>
                          <td>{NOM_ZONE[m.zone]}</td>
                          <td className={`text-right font-mono font-semibold ${Number(m.montant) < 0 ? 'text-red-700' : 'text-slate-800'}`}>{Number(m.montant) > 0 && '+'}{dirhams(m.montant)}</td>
                          <td className="px-3">{m.motif}</td>
                          <td className="pr-3">{m.par}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {ouverture && exercices && <FenetreOuverture annee={prochaine} precedent={exercices[0] ?? null} onFermer={() => setOuverture(false)} />}
      {ajustement && <FenetreAjustement e={ajustement} onFermer={() => setAjustement(null)} />}

      <BoiteConfirmation
        ouvert={action !== null}
        danger={action?.type === 'cloture'}
        demanderMotif={action?.type === 'reouverture'}
        titre={action ? (action.type === 'cloture' ? `Clôturer l’exercice ${action.e.annee} ?` : `Rouvrir l’exercice ${action.e.annee} ?`) : ''}
        message={action && (action.type === 'cloture' ? (
          <>
            <p>Plus aucun ordre de mission daté de {action.e.annee} ne pourra être créé ou enregistré, et ses crédits ne pourront plus changer.</p>
            <p className="mt-2">Le solde restant ({dirhams(action.e.soldes.interieur.disponible)} DH intérieur, {dirhams(action.e.soldes.etranger.disponible)} DH étranger) <strong>n’est pas reporté</strong> : le nouvel exercice aura ses propres crédits.</p>
            {action.e.nonRegles > 0 && <p className="mt-2 text-amber-700">{action.e.nonRegles} ordre(s) ne sont pas encore réglés : ils pourront toujours être visés et réglés.</p>}
          </>
        ) : <p>De nouveaux ordres datés de {action.e.annee} pourront à nouveau être enregistrés, dans la limite des crédits. La réouverture est inscrite au journal.</p>)}
        libelleConfirmer={action?.type === 'cloture' ? 'Clôturer' : 'Rouvrir'}
        onConfirmer={(motif) => (action ? changer.mutateAsync({ ...action, motif }).then(() => undefined, () => undefined) : undefined)}
        onAnnuler={() => setAction(null)}
      />
    </section>
  );
}

function Libelle({ texte, aide, children }: { texte: string; aide?: ReactNode; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium text-slate-600">{texte} <span className="text-red-600">*</span></span>
      {children}
      {aide && <span className="mt-1 block text-xs text-slate-500">{aide}</span>}
    </label>
  );
}

/** Envoi d'un formulaire de crédit : messages, mise à jour de la liste, fermeture */
function useEnvoi(chemin: string, succes: string, onFermer: () => void) {
  const client = useQueryClient();
  const notifier = useNotifier();
  const [erreur, setErreur] = useState<string | null>(null);
  const envoi = useMutation({
    mutationFn: (corps: object) => api.post<Exercice[]>(chemin, corps),
    onSuccess: (r) => {
      client.setQueryData([CLE_CREDITS, 'exercices'], r);
      client.invalidateQueries({ queryKey: [CLE_CREDITS] });
      notifier('succes', succes);
      onFermer();
    },
    onError: (e: Error) => setErreur(e.message),
  });
  return { envoi, erreur, setErreur };
}

function Boutons({ libelle, onFermer }: { libelle: string; onFermer: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onFermer} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Annuler</button>
      <button type="submit" className="rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800">{libelle}</button>
    </div>
  );
}

const Erreur = ({ texte }: { texte: string }) => <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{texte}</div>;

function FenetreOuverture({ annee: anneeProposee, precedent, onFermer }: { annee: number; precedent: Exercice | null; onFermer: () => void }) {
  const [annee, setAnnee] = useState(String(anneeProposee));
  const [montants, setMontants] = useState({ interieur: '', etranger: '' });
  const [reference, setReference] = useState('');
  const [confirmer, setConfirmer] = useState(false);
  const { envoi, erreur, setErreur } = useEnvoi('/credits/exercices', `Exercice ${annee} ouvert.`, onFermer);

  function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (![montants.interieur, montants.etranger].every((m) => MONTANT.test(nettoyer(m)))) return setErreur('Montant invalide (ex : 1 200 000 ou 1 200 000,50).');
    setConfirmer(true);
  }
  const rappel = (z: Zone) => precedent && `Pour mémoire, exercice ${precedent.annee} : ${dirhams(precedent.soldes[z].credit)} DH`;

  return (
    <Fenetre titre="Ouvrir un exercice" onFermer={onFermer}>
      <form onSubmit={soumettre} className="space-y-4">
        {erreur && <Erreur texte={erreur} />}
        <Libelle texte="Année">
          <input type="number" required min={2000} max={2100} className={champ} value={annee} onChange={(e) => setAnnee(e.target.value)} />
        </Libelle>
        {(['interieur', 'etranger'] as const).map((z) => (
          <Libelle key={z} texte={`Crédit des indemnités ${NOM_ZONE[z]} (DH)`} aide={rappel(z)}>
            <input required inputMode="decimal" className={`${champ} font-mono`} value={montants[z]} onChange={(e) => setMontants((m) => ({ ...m, [z]: e.target.value }))} placeholder="ex : 1 200 000" />
          </Libelle>
        ))}
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-600">Référence de la décision (facultatif)</span>
          <input className={champ} minLength={3} maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="ex : Budget 2027, décision n° …" />
        </label>
        <Boutons libelle="Ouvrir l’exercice" onFermer={onFermer} />
      </form>
      <BoiteConfirmation
        ouvert={confirmer}
        titre={`Ouvrir l’exercice ${annee} ?`}
        message={
          <>
            <p>Intérieur : <strong>{dirhams(nettoyer(montants.interieur))} DH</strong><br />Étranger : <strong>{dirhams(nettoyer(montants.etranger))} DH</strong></p>
            {!precedent && <p className="mt-2 text-amber-700">Premier exercice : à partir de {annee}, chaque année devra avoir ses crédits avant d’y enregistrer un ordre.</p>}
          </>
        }
        libelleConfirmer="Ouvrir"
        onConfirmer={() => envoi.mutateAsync({ annee: Number(annee), interieur: nettoyer(montants.interieur), etranger: nettoyer(montants.etranger), reference: reference || null }).then(() => undefined, () => setConfirmer(false))}
        onAnnuler={() => setConfirmer(false)}
      />
    </Fenetre>
  );
}

function FenetreAjustement({ e, onFermer }: { e: Exercice; onFermer: () => void }) {
  const [zone, setZone] = useState<Zone>('interieur');
  const [sens, setSens] = useState<'plus' | 'moins'>('plus');
  const [montant, setMontant] = useState('');
  const [motif, setMotif] = useState('');
  const [confirmer, setConfirmer] = useState(false);
  const { envoi, erreur, setErreur } = useEnvoi(`/credits/exercices/${e.annee}/mouvements`, `Crédit ${e.annee} mis à jour.`, onFermer);

  function soumettre(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null);
    if (!MONTANT.test(nettoyer(montant)) || Number(nettoyer(montant)) === 0) return setErreur('Montant invalide (ex : 50 000).');
    setConfirmer(true);
  }
  const signe = sens === 'plus' ? 1 : -1;
  const apres = Number(e.soldes[zone].disponible) + signe * Number(nettoyer(montant) || 0);

  return (
    <Fenetre titre={`Modifier les crédits ${e.annee}`} onFermer={onFermer}>
      <form onSubmit={soumettre} className="space-y-4">
        {erreur && <Erreur texte={erreur} />}
        <div className="grid grid-cols-2 gap-3">
          <Libelle texte="Indemnités">
            <select className={champ} value={zone} onChange={(x) => setZone(x.target.value as Zone)}>
              <option value="interieur">Intérieures</option>
              <option value="etranger">Étrangères</option>
            </select>
          </Libelle>
          <Libelle texte="Opération">
            <select className={champ} value={sens} onChange={(x) => setSens(x.target.value as typeof sens)}>
              <option value="plus">Augmenter</option>
              <option value="moins">Diminuer</option>
            </select>
          </Libelle>
        </div>
        <Libelle texte="Montant (DH)" aide={`Disponible actuel : ${dirhams(e.soldes[zone].disponible)} DH`}>
          <input required inputMode="decimal" className={`${champ} font-mono`} value={montant} onChange={(x) => setMontant(x.target.value)} placeholder="ex : 50 000" />
        </Libelle>
        <Libelle texte="Motif">
          <input required minLength={5} maxLength={255} className={champ} value={motif} onChange={(x) => setMotif(x.target.value)} placeholder="ex : Crédit supplémentaire, décision n° …" />
        </Libelle>
        <Boutons libelle="Enregistrer" onFermer={onFermer} />
      </form>
      <BoiteConfirmation
        ouvert={confirmer}
        titre={sens === 'plus' ? 'Augmenter le crédit ?' : 'Diminuer le crédit ?'}
        message={<>Indemnités {NOM_ZONE[zone]} {e.annee} : <strong>{sens === 'plus' ? '+' : '−'}{dirhams(nettoyer(montant) || 0)} DH</strong><br />Nouveau disponible : <strong>{dirhams(apres)} DH</strong></>}
        libelleConfirmer="Enregistrer"
        onConfirmer={() => envoi.mutateAsync({ zone, montant: `${sens === 'moins' ? '-' : ''}${nettoyer(montant)}`, motif }).then(() => undefined, () => setConfirmer(false))}
        onAnnuler={() => setConfirmer(false)}
      />
    </Fenetre>
  );
}
