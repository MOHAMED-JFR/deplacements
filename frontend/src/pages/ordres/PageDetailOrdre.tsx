import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  FileLock2,
  FileText,
  LoaderCircle,
  Pencil,
  Stamp,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ErreurApi } from '../../api';
import { useAuth } from '../../auth';
import BadgeStatut from '../../composants/BadgeStatut';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import { CLE_CREDITS } from '../../credits';
import { useNotifier } from '../../composants/Notifications';
import { dateFr, dirhams, formaterRib, horodatageFr, itineraire } from '../../format';
import { useReferentiels } from '../../referentiels';
import { LIBELLE_REGLEMENT, LIBELLE_TRANSPORT, type OrdreMission } from '../../types';
import FormulaireOrdre from './FormulaireOrdre';
import { urlPdfOrdre } from './impression/PageImpression';

type Action = 'enregistrer' | 'viser' | 'regler' | 'supprimer';

const CONFIRMATIONS: Record<Action, { titre: string; message: string; bouton: string }> = {
  enregistrer: {
    titre: 'Enregistrer définitivement ?',
    message: 'L’ordre recevra son numéro et ne pourra plus être modifié. Pour le corriger, il faudra le supprimer avec un motif.',
    bouton: 'Enregistrer et verrouiller',
  },
  viser: { titre: 'Viser cet ordre de mission ?', message: 'Le visa sera enregistré à votre nom avec la date et l’heure.', bouton: 'Viser' },
  regler: {
    titre: 'Valider le règlement ?',
    message: 'L’ordre sera marqué comme réglé (payé). Seul l’administrateur national pourra encore le supprimer.',
    bouton: 'Marquer réglé',
  },
  supprimer: {
    titre: 'Supprimer cet ordre de mission ?',
    message: 'L’ordre disparaîtra du registre. La suppression et son motif restent tracés dans le journal d’audit.',
    bouton: 'Supprimer',
  },
};

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-xs font-bold tracking-wide text-slate-500 uppercase">{titre}</h2>
      {children}
    </section>
  );
}

function Info({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{libelle}</dt>
      <dd className="font-medium text-slate-900">{children}</dd>
    </div>
  );
}

function Bouton({ icone: Icone, children, onClick, classe }: { icone: LucideIcon; children: ReactNode; onClick: () => void; classe: string }) {
  return (
    <button type="button" onClick={onClick} className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${classe}`}>
      <Icone className="h-4 w-4" /> {children}
    </button>
  );
}

export default function PageDetailOrdre() {
  const { uid = '' } = useParams();
  const { peut, utilisateur } = useAuth();
  const navigate = useNavigate();
  const notifier = useNotifier();
  const client = useQueryClient();
  const { data: referentiels } = useReferentiels();
  const [action, setAction] = useState<Action | null>(null);
  const [modification, setModification] = useState(false);
  const [erreurSuppression, setErreurSuppression] = useState<string | null>(null);

  const { data: o, isPending, isError, error } = useQuery({
    queryKey: ['ordre', uid],
    queryFn: () => api.get<OrdreMission>(`/ordres-mission/${uid}`),
    retry: (n, e) => !(e instanceof ErreurApi && e.statut === 404) && n < 1,
  });

  const execution = useMutation({
    mutationFn: async ({ a, motif, motDePasse }: { a: Action; motif?: string; motDePasse?: string }) => {
      if (motDePasse !== undefined) return api.post<void>(`/ordres-mission/${uid}/suppression-regle`, { motif, motDePasse });
      if (a === 'supprimer') return api.delete<void>(`/ordres-mission/${uid}`, { motif });
      return api.post<OrdreMission>(`/ordres-mission/${uid}/${a}`);
    },
    onSuccess: (resultat, { a }) => {
      client.invalidateQueries({ queryKey: ['ordres'] });
      client.invalidateQueries({ queryKey: [CLE_CREDITS] });
      setAction(null);
      if (a === 'supprimer') {
        notifier('succes', 'Ordre de mission supprimé.');
        navigate('/', { replace: true });
        return;
      }
      client.setQueryData(['ordre', uid], resultat);
      const messages = { enregistrer: `Ordre n° ${(resultat as OrdreMission).numero} enregistré et verrouillé.`, viser: 'Ordre visé.', regler: 'Règlement validé.' };
      notifier('succes', messages[a]);
    },
    onError: (e: Error, { motDePasse }) => {
      // Mot de passe incorrect : la boîte reste ouverte, avec le motif déjà saisi
      if (motDePasse !== undefined) return setErreurSuppression(e.message);
      notifier('erreur', e.message);
      setAction(null);
    },
  });

  if (isPending) return <div className="flex justify-center py-16 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>;
  if (isError) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <p className="font-medium text-slate-800">{error.message}</p>
        <Link to="/" className="mt-4 inline-flex items-center gap-1 text-sm text-cdc-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Retour au registre</Link>
      </div>
    );
  }

  const parTaux = o.deplacements[0]?.modeCalcul === 'par_taux';
  const h = o.historique;
  const suppressionRegle = action === 'supprimer' && o.statut === 'regle';

  return (
    <div className="space-y-5">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-cdc-700"><ArrowLeft className="h-4 w-4" /> Registre des ordres de mission</Link>

      {/* En-tête + actions */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-xl font-bold text-slate-900">{o.numero ?? 'Brouillon (non numéroté)'}</h1>
            <BadgeStatut statut={o.statut} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {o.numeroTracabilite && <>Traçabilité : <span className="font-mono">{o.numeroTracabilite}</span> • </>}
            {o.zone === 'etranger' ? `Étranger${o.pays ? ` (${o.pays})` : ''}` : 'Intérieur'} • OM du {dateFr(o.dateOrdre)} • {o.juridiction.code}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {o.statut === 'brouillon' && peut('ordres.creer') && (
            <>
              <Bouton icone={Pencil} onClick={() => setModification(true)} classe="border border-slate-300 text-slate-700 hover:bg-slate-100">Modifier</Bouton>
              <Bouton icone={FileLock2} onClick={() => setAction('enregistrer')} classe="bg-cdc-700 text-white hover:bg-cdc-800">Enregistrer définitivement</Bouton>
            </>
          )}
          {o.statut === 'enregistre' && peut('ordres.viser') && (
            <Bouton icone={Stamp} onClick={() => setAction('viser')} classe="bg-amber-600 text-white hover:bg-amber-700">Viser</Bouton>
          )}
          {o.statut === 'vise' && peut('ordres.regler') && (
            <Bouton icone={BadgeCheck} onClick={() => setAction('regler')} classe="bg-cdc-700 text-white hover:bg-cdc-800">Marquer réglé</Bouton>
          )}
          {/* Un ordre réglé : administrateur national seulement, avec son mot de passe */}
          {peut('ordres.supprimer') && (o.statut !== 'regle' || utilisateur?.role === 'admin') && (
            <Bouton icone={Trash2} onClick={() => { setErreurSuppression(null); setAction('supprimer'); }} classe="border border-red-200 text-red-600 hover:bg-red-50">Supprimer</Bouton>
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Bloc titre="Missionnaire">
            <dl className="grid gap-3 sm:grid-cols-2">
              <Info libelle="Nom et prénom">{o.fonctionnaire.nom} {o.fonctionnaire.prenom}</Info>
              <Info libelle="PPR"><span className="font-mono">{o.fonctionnaire.ppr}</span></Info>
              <Info libelle="Grade (au moment de la mission)">{o.grade.libelle}</Info>
              <Info libelle="Juridiction">{o.juridiction.nom}</Info>
              <Info libelle="Mode de règlement">{LIBELLE_REGLEMENT[o.modeReglement]}</Info>
              <Info libelle="RIB"><span className="font-mono text-sm">{formaterRib(o.fonctionnaire.rib)}</span></Info>
            </dl>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <Info libelle="Objet de la mission">{o.objet}</Info>
            </div>
          </Bloc>

          <Bloc titre={`Déplacements (${o.deplacements.length})`}>
            <ol className="space-y-3">
              {o.deplacements.map((d) => (
                <li key={d.numeroEtape} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cdc-800 text-xs text-white">{d.numeroEtape}</span>
                      {itineraire(d)}
                    </p>
                    <p className="font-mono font-bold text-slate-900">{dirhams(Number(d.montantSejour) + Number(d.montantAnnexes))} DH</p>
                  </div>
                  <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-4">
                    <Info libelle="Départ"><span className="font-mono text-sm">{dateFr(d.departLe)}</span></Info>
                    <Info libelle="Retour"><span className="font-mono text-sm">{dateFr(d.retourLe)}</span></Info>
                    <Info libelle={parTaux ? 'Taux' : 'Jours'}>
                      {parTaux ? d.nbTaux : d.nbJours} × {dirhams(d.montantUnitaire)} DH = {dirhams(d.montantSejour)} DH
                    </Info>
                    <Info libelle="Transport">
                      {LIBELLE_TRANSPORT[d.moyenTransport]}{d.immatriculation && ` (${d.immatriculation})`}
                    </Info>
                  </dl>
                  {(Number(d.montantAnnexes) > 0 || d.objet) && (
                    <p className="mt-2 text-xs text-slate-500">
                      {Number(d.montantAnnexes) > 0 && <>Frais annexes : {dirhams(d.montantAnnexes)} DH</>}
                      {Number(d.montantAnnexes) > 0 && d.objet && ' • '}
                      {d.objet}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </Bloc>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl bg-cdc-900 p-5 text-white shadow-sm">
            <p className="text-xs font-bold tracking-wide text-cdc-100 uppercase">Montant net à payer</p>
            <p className="mt-1 font-mono text-3xl font-bold text-or-400">{dirhams(o.totalNet)} <span className="text-base text-white">DH</span></p>
            <dl className="mt-3 space-y-1 text-sm text-cdc-50">
              <div className="flex justify-between"><dt>Indemnités de séjour</dt><dd className="font-mono">{dirhams(o.totalSejour)} DH</dd></div>
              <div className="flex justify-between"><dt>Frais annexes</dt><dd className="font-mono">{dirhams(o.totalAnnexes)} DH</dd></div>
            </dl>
          </section>

          <Bloc titre="Documents officiels">
            {o.statut === 'brouillon' ? (
              <p className="text-sm text-slate-500">Disponibles après l’enregistrement définitif (numéro officiel).</p>
            ) : !peut('ordres.imprimer') ? (
              <p className="text-sm text-slate-500">Vous n’avez pas le droit d’imprimer les documents.</p>
            ) : (
              <div className="space-y-2">
                {[
                  { cle: 'ordre-mission' as const, libelle: 'Ordre de mission', classe: 'border-cdc-100 bg-cdc-50 text-cdc-800 hover:bg-cdc-100' },
                  { cle: 'etat-sommes-dues' as const, libelle: 'État des sommes dues', classe: 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100' },
                ].map((d) => (
                  <a key={d.cle} href={urlPdfOrdre(o.uid, d.cle)} target="_blank" rel="noopener"
                    className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold ${d.classe}`}>
                    <FileText className="h-4 w-4" /> {d.libelle} <span className="ml-auto text-xs font-normal">PDF / imprimer</span>
                  </a>
                ))}
              </div>
            )}
          </Bloc>

          <Bloc titre="Historique">
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4 text-sm">
              {[
                { libelle: 'Créé', par: h.creePar, le: h.creeLe },
                { libelle: 'Enregistré (verrouillé)', par: h.enregistrePar, le: h.enregistreLe },
                { libelle: 'Visé', par: h.visePar, le: h.viseLe },
                { libelle: 'Réglé', par: h.reglePar, le: h.regleLe },
              ].map((e) => (
                <li key={e.libelle} className={`relative ${e.le ? '' : 'opacity-40'}`}>
                  <span className={`absolute top-1.5 -left-[1.3rem] h-2.5 w-2.5 rounded-full ${e.le ? 'bg-cdc-600' : 'bg-slate-300'}`} />
                  <p className="font-medium text-slate-800">{e.libelle}</p>
                  <p className="text-xs text-slate-500">{e.le ? `${horodatageFr(e.le)} — ${e.par}` : 'En attente'}</p>
                </li>
              ))}
            </ol>
          </Bloc>
        </div>
      </div>

      {action && (
        <BoiteConfirmation
          ouvert
          danger={action === 'supprimer'}
          demanderMotif={action === 'supprimer'}
          demanderMotDePasse={suppressionRegle}
          erreur={suppressionRegle ? erreurSuppression : null}
          titre={suppressionRegle ? 'Supprimer un ordre déjà réglé ?' : CONFIRMATIONS[action].titre}
          message={
            <>
              <strong>{o.numero ?? 'Brouillon'}</strong> — {o.fonctionnaire.nom} {o.fonctionnaire.prenom} — {dirhams(o.totalNet)} DH
              <span className="mt-2 block">{CONFIRMATIONS[action].message}</span>
              {suppressionRegle && <span className="mt-2 block font-medium text-red-700">Cet agent a déjà été payé. Le montant sera rendu au crédit de l’année {o.annee} : vérifiez ce que devient la somme versée.</span>}
            </>
          }
          libelleConfirmer={CONFIRMATIONS[action].bouton}
          onConfirmer={(motif, motDePasse) => execution.mutateAsync({ a: action, motif, motDePasse }).then(() => undefined, () => undefined)}
          onAnnuler={() => setAction(null)}
        />
      )}

      {modification && referentiels && (
        <FormulaireOrdre referentiels={referentiels} ordre={o} onFermer={() => setModification(false)} onEnregistre={() => undefined} />
      )}
    </div>
  );
}
