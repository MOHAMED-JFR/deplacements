import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutGrid,
  LoaderCircle,
  History,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  UserX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { useAuth } from '../../auth';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import { avecTri, EnTeteTri, useTri } from '../../composants/EnTeteTri';
import { useNotifier } from '../../composants/Notifications';
import { formaterRib, libelleBareme } from '../../format';
import { useDiffere } from '../../hooks';
import { useReferentiels } from '../../referentiels';
import type { Corps, Fonctionnaire, Grade, Page } from '../../types';
import FormulaireFonctionnaire from './FormulaireFonctionnaire';

type Vue = 'cartes' | 'tableau';

/** Préférence d'affichage gardée dans le navigateur (facultatif : peut échouer en navigation privée). */
function lirePreference(): Vue {
  try {
    return localStorage.getItem('fonctionnaires.vue') === 'tableau' ? 'tableau' : 'cartes';
  } catch {
    return 'cartes';
  }
}

function BadgeCorps({ corps }: { corps: Corps }) {
  return corps === 'magistrat' ? (
    <span className="rounded-md border border-or-400 bg-amber-50 px-2 py-0.5 text-[11px] font-bold tracking-wide text-amber-800">MAGISTRAT</span>
  ) : (
    <span className="rounded-md border border-cdc-100 bg-cdc-50 px-2 py-0.5 text-[11px] font-bold tracking-wide text-cdc-700">FONCTIONNAIRE</span>
  );
}

export default function PageFonctionnaires() {
  const { peut, utilisateur } = useAuth();
  type CleTri = 'nom' | 'ppr' | 'cin' | 'grade' | 'juridiction' | 'service';
  const { tri, basculer, definir } = useTri<CleTri>({ cle: 'nom', sens: 'asc' });
  const notifier = useNotifier();
  const client = useQueryClient();
  const { data: referentiels } = useReferentiels();

  const [recherche, setRecherche] = useState('');
  const [corps, setCorps] = useState<Corps | ''>('');
  const [juridictionId, setJuridictionId] = useState('');
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(24);
  const [vue, setVue] = useState<Vue>(lirePreference);
  const [formulaire, setFormulaire] = useState<{ ouvert: boolean; agent: Fonctionnaire | null }>({ ouvert: false, agent: null });
  const [aSupprimer, setASupprimer] = useState<Fonctionnaire | null>(null);

  const q = useDiffere(recherche.trim());

  // Revenir à la page 1 quand un filtre change
  useEffect(() => setPage(1), [q, corps, juridictionId, taille, tri.cle, tri.sens]);

  const params = avecTri(new URLSearchParams({ page: String(page), taille: String(taille) }), tri);
  if (q) params.set('q', q);
  if (corps) params.set('corps', corps);
  if (juridictionId) params.set('juridictionId', juridictionId);

  const { data, isPending, isFetching, isError, error } = useQuery({
    queryKey: ['fonctionnaires', params.toString()],
    queryFn: () => api.get<Page<Fonctionnaire>>(`/fonctionnaires?${params}`),
    placeholderData: keepPreviousData,
  });

  const suppression = useMutation({
    mutationFn: (f: Fonctionnaire) => api.delete(`/fonctionnaires/${f.id}`),
    onSuccess: (_, f) => {
      client.invalidateQueries({ queryKey: ['fonctionnaires'] });
      notifier('succes', `${f.nom} ${f.prenom} a été supprimé.`);
      setASupprimer(null);
    },
    onError: (e: Error) => {
      notifier('erreur', e.message);
      setASupprimer(null);
    },
  });

  function changerVue(v: Vue) {
    setVue(v);
    try {
      localStorage.setItem('fonctionnaires.vue', v);
    } catch {
      /* préférence non enregistrée : sans importance */
    }
  }

  const gradeParId = new Map<number, Grade>(referentiels?.grades.map((g) => [g.id, g]) ?? []);
  const nbPages = data ? Math.max(1, Math.ceil(data.total / data.taille)) : 1;
  const peutModifier = peut('fonctionnaires.modifier');
  // L'historique montre des ordres de mission : il faut aussi le droit de les consulter
  const peutHistorique = peut('ordres.voir');
  const peutSupprimer = peut('fonctionnaires.supprimer');

  const puce = (actif: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${actif ? 'bg-cdc-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`;

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Personnel de la Cour & des Cours régionales</h1>
            {data && (
              <span className="rounded-full bg-cdc-50 px-2.5 py-0.5 text-xs font-semibold text-cdc-700">
                {data.total} agent{data.total > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Référentiel des magistrats et fonctionnaires habilités aux missions officielles
            {utilisateur?.juridictionId && referentiels?.juridictions[0] && ` — ${referentiels.juridictions[0].nom}`}
          </p>
        </div>
        {peut('fonctionnaires.creer') && referentiels && (
          <button
            type="button"
            onClick={() => setFormulaire({ ouvert: true, agent: null })}
            className="flex items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-cdc-800"
          >
            <Plus className="h-4 w-4" /> Ajouter un fonctionnaire / magistrat
          </button>
        )}
      </section>

      {/* Filtres */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher par nom, PPR, CIN, chambre…"
            maxLength={100}
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={puce(corps === '')} onClick={() => setCorps('')}>Tous les corps</button>
          <button type="button" className={puce(corps === 'magistrat')} onClick={() => setCorps('magistrat')}>Magistrats</button>
          <button type="button" className={puce(corps === 'fonctionnaire')} onClick={() => setCorps('fonctionnaire')}>Fonctionnaires</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {referentiels && referentiels.juridictions.length > 1 && (
            <select
              value={juridictionId}
              onChange={(e) => setJuridictionId(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm lg:max-w-56"
              aria-label="Juridiction"
            >
              <option value="">Toutes les juridictions</option>
              {referentiels.juridictions.map((j) => (
                <option key={j.id} value={j.id}>{j.code} — {j.ville}</option>
              ))}
            </select>
          )}
          <div className="flex rounded-lg border border-slate-300 p-0.5">
            <button type="button" onClick={() => changerVue('cartes')} aria-label="Vue en cartes" aria-pressed={vue === 'cartes'}
              className={`rounded-md p-1.5 ${vue === 'cartes' ? 'bg-slate-800 text-white' : 'text-slate-500'}`}>
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => changerVue('tableau')} aria-label="Vue en tableau" aria-pressed={vue === 'tableau'}
              className={`rounded-md p-1.5 ${vue === 'tableau' ? 'bg-slate-800 text-white' : 'text-slate-500'}`}>
              <Table2 className="h-4 w-4" />
            </button>
          </div>
          {vue === 'cartes' && (
            <select value={`${tri.cle}:${tri.sens}`} aria-label="Trier par"
              onChange={(e) => { const [c, sens] = e.target.value.split(':'); definir(c as CleTri, sens as 'asc' | 'desc'); }}
              className="rounded-lg border border-slate-300 px-2 py-2 text-sm">
              <option value="nom:asc">Trier : nom (A → Z)</option>
              <option value="nom:desc">Trier : nom (Z → A)</option>
              <option value="ppr:asc">Trier : PPR</option>
              <option value="grade:asc">Trier : grade</option>
              <option value="juridiction:asc">Trier : juridiction</option>
              <option value="service:asc">Trier : chambre / section</option>
            </select>
          )}
          <select value={taille} onChange={(e) => setTaille(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-2 py-2 text-sm" aria-label="Nombre par page">
            {[12, 24, 48, 96].map((n) => <option key={n} value={n}>{n} / page</option>)}
          </select>
        </div>
      </section>

      {/* Résultats */}
      {isPending ? (
        <div className="flex justify-center py-16 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error.message}</div>
      ) : data.elements.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <UserX className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="font-medium text-slate-700">Aucun agent trouvé</p>
          <p className="mt-1 text-sm text-slate-500">Modifiez la recherche ou les filtres.</p>
        </div>
      ) : (
        <div className={isFetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          {vue === 'cartes' ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.elements.map((f) => {
                const g = gradeParId.get(f.grade.id);
                return (
                  <article key={f.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-bold text-slate-900">
                        {peutHistorique ? <Link to={`/fonctionnaires/${f.id}`} className="hover:text-cdc-700 hover:underline">{f.nom} {f.prenom}</Link> : <>{f.nom} {f.prenom}</>}
                      </h2>
                      <BadgeCorps corps={f.grade.corps} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded border border-cdc-100 bg-cdc-50 px-1.5 py-0.5 font-mono font-semibold text-cdc-700">PPR : {f.ppr}</span>
                      <span className="text-slate-500">CIN : {f.cin}</span>
                    </div>

                    <dl className="mt-4 space-y-3 border-t border-slate-100 pt-3 text-sm">
                      <div>
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Grade & barème</dt>
                        <dd className="text-slate-800">{f.grade.libelle}</dd>
                        {g && <dd className="text-xs text-slate-500">{libelleBareme(g.interieur)} (Int.) · {libelleBareme(g.etranger)} (Étr.)</dd>}
                      </div>
                      <div>
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Juridiction & structure</dt>
                        <dd className="flex items-start gap-1.5 text-slate-800"><Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />{f.juridiction.nom}</dd>
                        {f.service && <dd className="text-xs text-slate-500">{f.service.nom}</dd>}
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <dt className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase"><CreditCard className="h-3.5 w-3.5" /> RIB Trésor / banque</dt>
                        <dd className="mt-0.5 font-mono text-xs text-slate-700">{formaterRib(f.rib)}</dd>
                      </div>
                    </dl>

                    <div className="mt-auto flex items-center justify-between pt-4 text-xs text-slate-500">
                      <span>Résidence : {f.residence ?? '—'}</span>
                      <Actions f={f} peutHistorique={peutHistorique} peutModifier={peutModifier} peutSupprimer={peutSupprimer}
                        onModifier={() => setFormulaire({ ouvert: true, agent: f })} onSupprimer={() => setASupprimer(f)} />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <EnTeteTri cle="nom" tri={tri} onTri={basculer} className="px-4 py-3">Nom & prénom</EnTeteTri>
                    <EnTeteTri cle="ppr" tri={tri} onTri={basculer} className="px-4 py-3">PPR</EnTeteTri>
                    <EnTeteTri cle="cin" tri={tri} onTri={basculer} className="px-4 py-3">CIN</EnTeteTri>
                    <EnTeteTri cle="grade" tri={tri} onTri={basculer} className="px-4 py-3">Grade</EnTeteTri>
                    <EnTeteTri cle="juridiction" tri={tri} onTri={basculer} className="px-4 py-3">Juridiction</EnTeteTri>
                    <EnTeteTri cle="service" tri={tri} onTri={basculer} className="px-4 py-3">Chambre / section</EnTeteTri>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.elements.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {peutHistorique ? <Link to={`/fonctionnaires/${f.id}`} className="hover:text-cdc-700 hover:underline">{f.nom} {f.prenom}</Link> : <>{f.nom} {f.prenom}</>}
                      </td>
                      <td className="px-4 py-3 font-mono">{f.ppr}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{f.cin}</td>
                      <td className="px-4 py-3"><div>{f.grade.libelle}</div><BadgeCorps corps={f.grade.corps} /></td>
                      <td className="px-4 py-3">{f.juridiction.code}</td>
                      <td className="px-4 py-3 text-slate-600">{f.service?.nom ?? '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <Actions f={f} peutHistorique={peutHistorique} peutModifier={peutModifier} peutSupprimer={peutSupprimer}
                          onModifier={() => setFormulaire({ ouvert: true, agent: f })} onSupprimer={() => setASupprimer(f)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <nav className="mt-5 flex flex-col items-center justify-between gap-3 text-sm text-slate-600 sm:flex-row" aria-label="Pagination">
            <span>
              {(data.page - 1) * data.taille + 1}–{Math.min(data.page * data.taille, data.total)} sur {data.total}
            </span>
            <div className="flex items-center gap-2">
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

      {referentiels && (
        <FormulaireFonctionnaire
          ouvert={formulaire.ouvert}
          agent={formulaire.agent}
          referentiels={referentiels}
          onFermer={() => setFormulaire((x) => ({ ...x, ouvert: false }))}
        />
      )}

      <BoiteConfirmation
        ouvert={aSupprimer !== null}
        danger
        titre="Supprimer cet agent ?"
        message={
          aSupprimer && (
            <>
              <strong>{aSupprimer.nom} {aSupprimer.prenom}</strong> (PPR {aSupprimer.ppr}) n'apparaîtra plus dans les listes.
              Ses ordres de mission existants sont conservés.
            </>
          )
        }
        libelleConfirmer="Supprimer"
        onConfirmer={() => (aSupprimer ? suppression.mutateAsync(aSupprimer).then(() => undefined, () => undefined) : undefined)}
        onAnnuler={() => setASupprimer(null)}
      />
    </div>
  );
}

function Actions(props: {
  f: Fonctionnaire;
  peutHistorique: boolean;
  peutModifier: boolean;
  peutSupprimer: boolean;
  onModifier: () => void;
  onSupprimer: () => void;
}) {
  const nom = `${props.f.nom} ${props.f.prenom}`;
  return (
    <span className="inline-flex gap-1">
      {props.peutHistorique && (
        <Link to={`/fonctionnaires/${props.f.id}`} title="Historique des missions" aria-label={`Historique des missions de ${nom}`}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cdc-700">
          <History className="h-4 w-4" />
        </Link>
      )}
      {props.peutModifier && (
        <button type="button" onClick={props.onModifier} title="Modifier" aria-label={`Modifier ${nom}`}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cdc-700">
          <Pencil className="h-4 w-4" />
        </button>
      )}
      {props.peutSupprimer && (
        <button type="button" onClick={props.onSupprimer} title="Supprimer" aria-label={`Supprimer ${nom}`}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600">
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </span>
  );
}
