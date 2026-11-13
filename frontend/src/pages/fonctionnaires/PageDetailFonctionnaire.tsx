import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Building2, CalendarDays, CheckCircle2, Clock3, Coins, FileStack, LoaderCircle, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { api, ErreurApi } from '../../api';
import BadgeStatut from '../../composants/BadgeStatut';
import { dateFr, dirhams, itineraire } from '../../format';
import type { Fonctionnaire, StatutOrdre, Zone } from '../../types';

interface CumulAnnee {
  annee: number;
  nbMissions: number;
  nbJours: number;
  totalNet: string;
  montantRegle: string;
  montantEnCours: string;
}

interface OrdreAgent {
  uid: string;
  numero: string | null;
  statut: StatutOrdre;
  zone: Zone;
  annee: number;
  dateOrdre: string;
  juridiction: string;
  objet: string;
  pays: string | null;
  etapes: { lieuDepart: string; destination: string; lieuRetour: string }[];
  debut: string;
  fin: string;
  modeCalcul: 'par_taux' | 'par_jour';
  nbJours: number;
  nbTaux: number;
  net: string;
}

interface Historique {
  agent: Fonctionnaire;
  parAnnee: CumulAnnee[];
  ordres: OrdreAgent[];
}

/** Somme de montants en texte, calculée en centimes (pas d'erreur d'arrondi) */
const somme = (montants: string[]) => montants.reduce((t, m) => t + Math.round(Number(m) * 100), 0) / 100;

/**
 * Fiche d'un agent : identité, cumuls par année et historique de ses ordres de mission.
 * Un clic sur une année limite les indicateurs et la liste à cette année.
 */
export default function PageDetailFonctionnaire() {
  const { id } = useParams();
  const [annee, setAnnee] = useState<number | null>(null);
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['fonctionnaires', id, 'missions'],
    queryFn: () => api.get<Historique>(`/fonctionnaires/${id}/missions`),
    // Agent introuvable ou hors périmètre : inutile de réessayer
    retry: (n, e) => !(e instanceof ErreurApi && e.statut === 404) && n < 1,
  });

  const retour = (
    <Link to="/fonctionnaires" className="inline-flex items-center gap-1 text-sm font-medium text-cdc-700 hover:underline">
      <ArrowLeft className="h-4 w-4" /> Fonctionnaires & Magistrats
    </Link>
  );

  if (isPending) return <div className="flex justify-center py-16 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>;
  if (isError) {
    return (
      <div className="space-y-4">
        {retour}
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error.message}</div>
      </div>
    );
  }

  const { agent, parAnnee, ordres } = data;
  const cumuls = annee === null ? parAnnee : parAnnee.filter((c) => c.annee === annee);
  const liste = annee === null ? ordres : ordres.filter((o) => o.annee === annee);
  const brouillons = liste.filter((o) => o.statut === 'brouillon').length;
  const total = {
    nbMissions: cumuls.reduce((t, c) => t + c.nbMissions, 0),
    nbJours: cumuls.reduce((t, c) => t + c.nbJours, 0),
    net: somme(cumuls.map((c) => c.totalNet)),
    regle: somme(cumuls.map((c) => c.montantRegle)),
    enCours: somme(cumuls.map((c) => c.montantEnCours)),
  };
  const periode = annee === null ? 'toutes années' : `année ${annee}`;

  return (
    <div className="space-y-5">
      {retour}

      {/* Identité */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-slate-900">{agent.nom} {agent.prenom}</h1>
          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${agent.grade.corps === 'magistrat' ? 'border-or-400 bg-amber-50 text-amber-800' : 'border-cdc-100 bg-cdc-50 text-cdc-700'}`}>
            {agent.grade.corps === 'magistrat' ? 'Magistrat' : 'Fonctionnaire'}
          </span>
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Info libelle="PPR"><span className="font-mono">{agent.ppr}</span></Info>
          <Info libelle="Grade">{agent.grade.libelle}</Info>
          <Info libelle="Juridiction">
            <span className="flex items-start gap-1.5"><Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />{agent.juridiction.nom}</span>
            {agent.service && <span className="block text-xs text-slate-500">{agent.service.nom}</span>}
          </Info>
          <Info libelle="Résidence administrative">{agent.residence ?? '—'}</Info>
        </dl>
      </section>

      {/* Choix de l'année */}
      {parAnnee.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Année">
          <span className="flex items-center gap-2 text-sm font-medium text-slate-700"><CalendarDays className="h-4 w-4 text-cdc-600" /> Année :</span>
          {[null, ...new Set(ordres.map((o) => o.annee))].map((a) => (
            <button key={a ?? 'toutes'} type="button" aria-pressed={annee === a} onClick={() => setAnnee(a)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium ${annee === a ? 'border-cdc-700 bg-cdc-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
              {a ?? 'Toutes'}
            </button>
          ))}
        </div>
      )}

      {/* Indicateurs de la période choisie */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tuile libelle="Missions" valeur={String(total.nbMissions)} detail={`${total.nbJours} jour(s) • ${periode}`} icone={FileStack} />
        <Tuile libelle="Total net" valeur={dirhams(total.net)} unite="DH" detail="Hors brouillons" icone={Coins} />
        <Tuile libelle="Réglé" valeur={dirhams(total.regle)} unite="DH" detail="Ordres réglés" icone={CheckCircle2} />
        <Tuile libelle="En cours" valeur={dirhams(total.enCours)} unite="DH" detail="Enregistrés et visés" icone={Clock3} ton="or" />
      </section>

      {/* Cumul par année */}
      {parAnnee.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">Cumul par année</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Année</th>
                  <th className="px-4 py-2.5 text-center">Missions</th>
                  <th className="px-4 py-2.5 text-center">Jours</th>
                  <th className="px-4 py-2.5 text-right">Total net (DH)</th>
                  <th className="px-4 py-2.5 text-right">Réglé (DH)</th>
                  <th className="px-4 py-2.5 text-right">En cours (DH)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parAnnee.map((c) => (
                  <tr key={c.annee} className={annee === c.annee ? 'bg-cdc-50/60' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-2.5">
                      <button type="button" onClick={() => setAnnee(annee === c.annee ? null : c.annee)} className="font-semibold text-cdc-800 hover:underline">{c.annee}</button>
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono">{c.nbMissions}</td>
                    <td className="px-4 py-2.5 text-center font-mono">{c.nbJours}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{dirhams(c.totalNet)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{dirhams(c.montantRegle)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{dirhams(c.montantEnCours)}</td>
                  </tr>
                ))}
              </tbody>
              {parAnnee.length > 1 && (
                <tfoot className="bg-slate-50 font-semibold">
                  <tr>
                    <td className="px-4 py-2.5">Total</td>
                    <td className="px-4 py-2.5 text-center font-mono">{parAnnee.reduce((t, c) => t + c.nbMissions, 0)}</td>
                    <td className="px-4 py-2.5 text-center font-mono">{parAnnee.reduce((t, c) => t + c.nbJours, 0)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{dirhams(somme(parAnnee.map((c) => c.totalNet)))}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{dirhams(somme(parAnnee.map((c) => c.montantRegle)))}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{dirhams(somme(parAnnee.map((c) => c.montantEnCours)))}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}

      {/* Historique des ordres */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">
          Ordres de mission <span className="font-normal text-slate-500">({liste.length}{annee !== null && ` en ${annee}`}{brouillons > 0 && `, dont ${brouillons} brouillon${brouillons > 1 ? 's' : ''} hors cumul`})</span>
        </h2>
        {liste.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">Aucun ordre de mission pour cet agent.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">N° ordre</th>
                  <th className="px-4 py-2.5">Date de l’ordre</th>
                  <th className="px-4 py-2.5">Itinéraire & objet</th>
                  <th className="px-4 py-2.5">Période</th>
                  <th className="px-4 py-2.5 text-center">Jours</th>
                  <th className="px-4 py-2.5 text-right">Net (DH)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liste.map((o) => (
                  <tr key={o.uid} className="align-top hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <Link to={`/ordres/${o.uid}`} className="font-mono font-semibold whitespace-nowrap text-cdc-800 hover:underline">{o.numero ?? 'Brouillon'}</Link>
                      <div className="mt-1"><BadgeStatut statut={o.statut} /></div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{dateFr(o.dateOrdre)}</td>
                    <td className="px-4 py-2.5">
                      {o.etapes.map((e, i) => <p key={i}>{itineraire(e)}{i === 0 && o.pays && <span className="text-slate-500"> ({o.pays})</span>}</p>)}
                      <p className="text-xs text-slate-500">{o.objet}</p>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{dateFr(o.debut)}<br /><span className="text-slate-500">au {dateFr(o.fin)}</span></td>
                    <td className="px-4 py-2.5 text-center font-mono">{o.nbJours}{o.modeCalcul === 'par_taux' && <span className="block text-xs text-slate-500">{o.nbTaux} taux</span>}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{dirhams(o.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Info({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{libelle}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}

function Tuile({ libelle, valeur, unite, detail, icone: Icone, ton = 'vert' }: {
  libelle: string; valeur: string; unite?: string; detail: string; icone: LucideIcon; ton?: 'vert' | 'or';
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{libelle}</p>
        <span className={`rounded-lg p-2 ${ton === 'or' ? 'bg-amber-50 text-amber-700' : 'bg-cdc-50 text-cdc-700'}`}><Icone className="h-4 w-4" /></span>
      </div>
      <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
        {valeur} {unite && <span className="text-sm font-medium text-slate-500">{unite}</span>}
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}
