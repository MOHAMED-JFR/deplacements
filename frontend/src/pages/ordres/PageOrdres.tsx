import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  Car,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  FileX,
  Globe2,
  LoaderCircle,
  MapPin,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../api';
import { useAuth } from '../../auth';
import BadgeStatut from '../../composants/BadgeStatut';
import { avecTri, EnTeteTri, useTri } from '../../composants/EnTeteTri';
import { aujourdhui, dateFr, dirhams } from '../../format';
import { useDiffere } from '../../hooks';
import { useReferentiels } from '../../referentiels';
import { LIBELLE_REGLEMENT, LIBELLE_TRANSPORT, type OrdreMission, type PageOrdres as PageResultat, type StatutOrdre, type Zone } from '../../types';
import ActionsGroupees, { ACTIONS_LOT } from './ActionsGroupees';
import { FILES_ATTENTE, useEnAttente } from './enAttente';
import FormulaireOrdre from './FormulaireOrdre';
import { urlPdfOrdre } from './impression/PageImpression';

const champ = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100';

export default function PageOrdres() {
  const { peut } = useAuth();
  // Par défaut : les plus récents d'abord (ordre de création)
  const { tri, basculer } = useTri<'numero' | 'agent' | 'date' | 'montant'>();
  const navigate = useNavigate();
  const { data: referentiels } = useReferentiels();
  const { data: attente } = useEnAttente();
  const files = FILES_ATTENTE.filter((f) => attente && attente[f.cle] !== null);

  const [recherche, setRecherche] = useState('');
  const [zone, setZone] = useState<Zone | ''>('');
  const [statut, setStatut] = useState<StatutOrdre | ''>('');
  const [juridictionId, setJuridictionId] = useState('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(25);
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);

  const q = useDiffere(recherche.trim());
  useEffect(() => setPage(1), [q, zone, statut, juridictionId, du, au, taille, tri.cle, tri.sens]);

  const params = avecTri(new URLSearchParams({ page: String(page), taille: String(taille) }), tri);
  if (q) params.set('q', q);
  if (zone) params.set('zone', zone);
  if (statut) params.set('statut', statut);
  if (juridictionId) params.set('juridictionId', juridictionId);
  if (du) params.set('du', du);
  if (au) params.set('au', au);

  const { data, isPending, isFetching, isError, error } = useQuery({
    queryKey: ['ordres', params.toString()],
    queryFn: () => api.get<PageResultat>(`/ordres-mission?${params}`),
    placeholderData: keepPreviousData,
  });

  // Sélection pour viser ou régler plusieurs ordres : seulement ceux sur lesquels l'utilisateur peut agir.
  // Conservée d'une page à l'autre, vidée quand les filtres changent.
  const [selection, setSelection] = useState<Map<string, OrdreMission>>(new Map());
  useEffect(() => setSelection(new Map()), [q, zone, statut, juridictionId, du, au]);
  const actionsPermises = Object.values(ACTIONS_LOT).filter((a) => peut(a.permission));
  const selectionnable = (o: OrdreMission) => actionsPermises.some((a) => a.statut === o.statut);
  const cochables = (data?.elements ?? []).filter(selectionnable);
  const nbCoches = cochables.filter((o) => selection.has(o.uid)).length;
  const toutCoche = cochables.length > 0 && nbCoches === cochables.length;
  const cocher = (ordres: OrdreMission[], oui: boolean) =>
    setSelection((s) => {
      const n = new Map(s);
      for (const o of ordres) if (oui) n.set(o.uid, o); else n.delete(o.uid);
      return n;
    });

  const nbPages = data ? Math.max(1, Math.ceil(data.total / data.taille)) : 1;
  const filtresActifs = Boolean(recherche || zone || statut || juridictionId || du || au);

  function ceMois() {
    const j = aujourdhui();
    const [a, m] = j.split('-').map(Number);
    setDu(`${a}-${String(m).padStart(2, '0')}-01`);
    setAu(new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10));
  }
  function cetteAnnee() {
    const a = aujourdhui().slice(0, 4);
    setDu(`${a}-01-01`);
    setAu(`${a}-12-31`);
  }
  function reinitialiser() {
    setRecherche('');
    setZone('');
    setStatut('');
    setJuridictionId('');
    setDu('');
    setAu('');
  }

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Ordres de mission & indemnités de déplacement</h1>
            {data && (
              <span className="rounded-full bg-cdc-50 px-2.5 py-0.5 text-xs font-semibold text-cdc-700">
                {data.total} dossier{data.total > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Déplacements intérieurs et à l'étranger • Calcul des 3 taux • Liquidation
            {data && Number(data.montantTotal) > 0 && (
              <> • Total filtré : <strong className="text-slate-700">{dirhams(data.montantTotal)} DH</strong></>
            )}
          </p>
        </div>
        {peut('ordres.creer') && (
          <button
            type="button"
            onClick={() => setFormulaireOuvert(true)}
            className="flex items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-cdc-800"
          >
            <Plus className="h-4 w-4" /> Nouvel ordre de mission
          </button>
        )}
      </section>

      {/* Filtres */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {/* À traiter : un clic filtre la liste sur ce que l'utilisateur doit faire (selon ses droits) */}
        {files.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
            <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <ClipboardList className="h-4 w-4 text-cdc-600" /> À traiter :
            </span>
            {files.map((f) => {
              const n = attente![f.cle] ?? 0;
              const actif = statut === f.statut;
              return (
                <button key={f.cle} type="button" title={f.aide} aria-pressed={actif}
                  onClick={() => setStatut(actif ? '' : f.statut)}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                    actif ? 'border-cdc-700 bg-cdc-700 text-white' : n > 0 ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}>
                  {f.libelle}
                  <span className={`min-w-6 rounded-full px-1.5 text-center font-mono text-xs font-bold ${
                    actif ? 'bg-white text-cdc-800' : n > 0 ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-500'
                  }`}>{n}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} maxLength={100}
              placeholder="N°, PPR, nom, ville…" className={`${champ} w-full pl-9`} aria-label="Rechercher" />
          </div>
          <select value={zone} onChange={(e) => setZone(e.target.value as Zone | '')} className={champ} aria-label="Zone">
            <option value="">Intérieur & étranger</option>
            <option value="interieur">Intérieur</option>
            <option value="etranger">Étranger</option>
          </select>
          <select value={statut} onChange={(e) => setStatut(e.target.value as StatutOrdre | '')} className={champ} aria-label="Statut">
            <option value="">Tous les statuts</option>
            <option value="brouillon">Brouillon</option>
            <option value="enregistre">Enregistré (verrouillé)</option>
            <option value="vise">Visé</option>
            <option value="regle">Réglé</option>
          </select>
          <select value={juridictionId} onChange={(e) => setJuridictionId(e.target.value)} className={champ}
            aria-label="Juridiction" disabled={!referentiels || referentiels.juridictions.length <= 1}>
            <option value="">Toutes les juridictions</option>
            {referentiels?.juridictions.map((j) => <option key={j.id} value={j.id}>{j.code} — {j.ville}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <CalendarDays className="h-4 w-4 text-cdc-600" /> Date de mission :
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-sm text-slate-500">Du
              <input type="date" value={du} onChange={(e) => setDu(e.target.value)} className={champ} />
            </label>
            <label className="flex items-center gap-1 text-sm text-slate-500">au
              <input type="date" value={au} min={du || undefined} onChange={(e) => setAu(e.target.value)} className={champ} />
            </label>
            <button type="button" onClick={ceMois} className="rounded-lg bg-slate-100 px-3 py-2 text-sm hover:bg-slate-200">Ce mois</button>
            <button type="button" onClick={cetteAnnee} className="rounded-lg bg-slate-100 px-3 py-2 text-sm hover:bg-slate-200">Année {aujourdhui().slice(0, 4)}</button>
            {filtresActifs && (
              <button type="button" onClick={reinitialiser} className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50">
                <RotateCcw className="h-3.5 w-3.5" /> Réinitialiser
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Registre */}
      {isPending ? (
        <div className="flex justify-center py-16 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error.message}</div>
      ) : data.elements.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <FileX className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="font-medium text-slate-700">Aucun ordre de mission</p>
          <p className="mt-1 text-sm text-slate-500">
            {filtresActifs ? 'Modifiez la recherche ou les filtres.' : 'Créez le premier avec « Nouvel ordre de mission ».'}
          </p>
        </div>
      ) : (
        <div className={isFetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  {actionsPermises.length > 0 && (
                    <th className="w-10 pl-3">
                      <label className="flex cursor-pointer justify-center p-2" title="Tout sélectionner sur cette page">
                        <input type="checkbox" className="h-4 w-4 accent-cdc-700" aria-label="Sélectionner tous les ordres à traiter de cette page"
                          disabled={cochables.length === 0} checked={toutCoche}
                          ref={(x) => { if (x) x.indeterminate = nbCoches > 0 && !toutCoche; }}
                          onChange={(e) => cocher(cochables, e.target.checked)} />
                      </label>
                    </th>
                  )}
                  <EnTeteTri cle="numero" tri={tri} onTri={basculer} premierSens="desc" className="px-4 py-3">N° ordre / statut</EnTeteTri>
                  <EnTeteTri cle="agent" tri={tri} onTri={basculer} className="px-4 py-3">Missionnaire / PPR</EnTeteTri>
                  <EnTeteTri cle="date" tri={tri} onTri={basculer} premierSens="desc" className="px-4 py-3">Itinéraire & dates</EnTeteTri>
                  <th className="px-4 py-3">Taux / jours</th>
                  <EnTeteTri cle="montant" tri={tri} onTri={basculer} premierSens="desc" droite className="px-4 py-3">Montant net</EnTeteTri>
                  <th className="px-4 py-3 text-right">Documents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.elements.map((o) => (
                  <Ligne key={o.uid} o={o} peutImprimer={peut('ordres.imprimer')} onOuvrir={() => navigate(`/ordres/${o.uid}`)}
                    selection={actionsPermises.length === 0 ? undefined : { possible: selectionnable(o), coche: selection.has(o.uid), onChange: (oui) => cocher([o], oui) }} />
                ))}
              </tbody>
            </table>
          </div>

          <nav className="mt-5 flex flex-col items-center justify-between gap-3 text-sm text-slate-600 sm:flex-row" aria-label="Pagination">
            <span>{(data.page - 1) * data.taille + 1}–{Math.min(data.page * data.taille, data.total)} sur {data.total}</span>
            <div className="flex items-center gap-2">
              <select value={taille} onChange={(e) => setTaille(Number(e.target.value))} className="rounded-lg border border-slate-300 px-2 py-1.5" aria-label="Lignes par page">
                {[25, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
              </select>
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" /> Précédent
              </button>
              <span className="px-2">Page {data.page} / {nbPages}</span>
              <button type="button" disabled={page >= nbPages} onClick={() => setPage((p) => p + 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">
                Suivant <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </nav>
        </div>
      )}

      <ActionsGroupees
        selection={[...selection.values()]}
        onVider={() => setSelection(new Map())}
        onTermine={() => { setSelection(new Map()); setPage(1); }}
      />

      {referentiels && formulaireOuvert && (
        <FormulaireOrdre
          referentiels={referentiels}
          ordre={null}
          onFermer={() => setFormulaireOuvert(false)}
          onEnregistre={(o) => navigate(`/ordres/${o.uid}`)}
        />
      )}
    </div>
  );
}

function Ligne({ o, onOuvrir, peutImprimer, selection }: {
  o: OrdreMission; onOuvrir: () => void; peutImprimer: boolean;
  /** Absent : l'utilisateur ne vise ni ne règle, pas de colonne de sélection */
  selection?: { possible: boolean; coche: boolean; onChange: (oui: boolean) => void };
}) {
  const premier = o.deplacements[0];
  const dernier = o.deplacements[o.deplacements.length - 1];
  const parTaux = premier?.modeCalcul === 'par_taux';
  const nbTaux = o.deplacements.reduce((s, d) => s + d.nbTaux, 0);
  const nbJours = o.deplacements.reduce((s, d) => s + d.nbJours, 0);
  const destinations = [...new Set(o.deplacements.map((d) => d.destination))].join(' → ');

  return (
    <tr className={`cursor-pointer align-top ${selection?.coche ? 'bg-cdc-50 hover:bg-cdc-100/60' : 'hover:bg-slate-50'}`} onClick={onOuvrir}>
      {selection && (
        <td className="w-10 pt-1.5 pl-3" onClick={(e) => e.stopPropagation()}>
          {selection.possible && (
            <label className="flex cursor-pointer justify-center p-2">
              <input type="checkbox" className="h-4 w-4 accent-cdc-700" aria-label={`Sélectionner l’ordre ${o.numero}`}
                checked={selection.coche} onChange={(e) => selection.onChange(e.target.checked)} />
            </label>
          )}
        </td>
      )}
      <td className="px-4 py-3">
        {/* Le numéro est un vrai lien : ouvrir l'ordre au clavier (Tab + Entrée) ou dans un nouvel onglet */}
        <Link to={`/ordres/${o.uid}`} onClick={(e) => e.stopPropagation()} className="font-mono font-bold text-slate-900 hover:text-cdc-700 hover:underline">
          {o.numero ?? <span className="font-sans font-normal text-slate-400 italic">Brouillon (non numéroté)</span>}
        </Link>
        <div className="mt-1"><BadgeStatut statut={o.statut} /></div>
        <p className="mt-1 text-xs text-slate-500">{o.juridiction.code} • OM du {dateFr(o.dateOrdre)}</p>
      </td>
      <td className="px-4 py-3">
        <p className="font-semibold text-slate-900">{o.fonctionnaire.nom} {o.fonctionnaire.prenom}</p>
        <p className="text-xs text-slate-600">PPR : <span className="font-mono">{o.fonctionnaire.ppr}</span></p>
        <p className="text-xs text-slate-500">{o.grade.libelle}</p>
      </td>
      <td className="px-4 py-3">
        <p className="flex items-center gap-1 font-medium text-slate-800">
          {o.zone === 'etranger' ? <Globe2 className="h-4 w-4 text-sky-600" /> : <MapPin className="h-4 w-4 text-cdc-600" />}
          {destinations}{o.pays && ` (${o.pays})`}
        </p>
        {premier && (
          <p className="font-mono text-xs text-slate-600">Du {dateFr(premier.departLe)}<br />Au {dateFr(dernier.retourLe)}</p>
        )}
        {premier && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
            <Car className="h-3.5 w-3.5" /> {LIBELLE_TRANSPORT[premier.moyenTransport]}
            {o.deplacements.length > 1 && ` • ${o.deplacements.length} étapes`}
          </p>
        )}
      </td>
      <td className="px-4 py-3">
        <p className="font-semibold text-slate-900">{parTaux ? `${nbTaux} taux` : `${nbJours} jour${nbJours > 1 ? 's' : ''}`}</p>
        {premier && (
          <p className="text-xs text-slate-500">
            {dirhams(premier.montantUnitaire)} DH/{parTaux ? 'taux' : 'jour'}
            {parTaux && ` (${nbJours} j)`}
          </p>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        <p className="font-mono text-base font-bold text-slate-900">{dirhams(o.totalNet)} DH</p>
        {Number(o.totalAnnexes) > 0 && <p className="text-xs text-slate-500">dont frais : {dirhams(o.totalAnnexes)} DH</p>}
        <p className="text-xs text-slate-400">{LIBELLE_REGLEMENT[o.modeReglement]}</p>
      </td>
      <td className="px-4 py-3 text-right">
        <div className="inline-flex flex-col items-stretch gap-1">
          {peutImprimer && o.statut !== 'brouillon' && (
            <>
              <a href={urlPdfOrdre(o.uid, 'ordre-mission')} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}
                title="Ordre de mission (PDF / imprimer)"
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-cdc-100 bg-cdc-50 px-3 py-1.5 text-xs font-medium text-cdc-800 hover:bg-cdc-100">
                <FileText className="h-3.5 w-3.5" /> OM
              </a>
              <a href={urlPdfOrdre(o.uid, 'etat-sommes-dues')} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}
                title="État des sommes dues (PDF / imprimer)"
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100">
                <FileText className="h-3.5 w-3.5" /> État
              </a>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
