import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Activity,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileDown,
  KeyRound,
  Layers,
  LoaderCircle,
  Lock,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { useAuth } from '../../auth';
import { avecTri, EnTeteTri, useTri } from '../../composants/EnTeteTri';
import Fenetre from '../../composants/Fenetre';
import { useNotifier } from '../../composants/Notifications';
import { aujourdhui, dateFr, horodatageFr } from '../../format';
import { modePdf, parametresUrl, useDiffere, useSignalPdf } from '../../hooks';
import { LIBELLE_STATUT } from '../../types';
import { urlPdfEvenement } from './ImpressionEvenement';
import ImpressionJournal from './ImpressionJournal';

export type Categorie = 'missions' | 'personnel' | 'sessions' | 'securite';

export interface Entree {
  id: number;
  horodatage: string;
  action: string;
  libelle: string;
  categorie: Categorie;
  entite: string | null;
  entiteId: number | null;
  lienOrdre: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  userAgent: string | null;
  utilisateur: { identifiant: string; nomComplet: string; role: 'admin' | 'responsable_admin' | 'responsable' } | null;
}

export interface Resultat {
  total: number;
  page: number;
  taille: number;
  compteurs: Record<Categorie | 'tous', number>;
  elements: Entree[];
}

export const CATEGORIES: Record<Categorie, { libelle: string; detail: string; icone: LucideIcon; classe: string }> = {
  missions: { libelle: 'Missions & taux', detail: 'Ordres, barème, exports', icone: Layers, classe: 'border-cdc-100 bg-cdc-50 text-cdc-700' },
  personnel: { libelle: 'Personnel', detail: 'Magistrats & agents', icone: UserRound, classe: 'border-sky-200 bg-sky-50 text-sky-800' },
  sessions: { libelle: 'Sessions', detail: 'Connexions & déconnexions', icone: KeyRound, classe: 'border-amber-200 bg-amber-50 text-amber-800' },
  securite: { libelle: 'Sécurité', detail: 'Échecs, comptes, mots de passe', icone: ShieldAlert, classe: 'border-violet-200 bg-violet-50 text-violet-800' },
};

export const ROLES = { admin: 'Admin', responsable_admin: 'Responsable admin', responsable: 'Responsable' } as const;
export const ENTITES: Record<string, string> = {
  ordre_mission: 'Ordre de mission',
  fonctionnaire: 'Agent',
  utilisateur: 'Compte',
  bareme: 'Barème',
  exercice: 'Exercice (crédits)',
  situation: 'Situation',
  journal: 'Journal',
};

/** Libellés lisibles des champs de détail les plus courants */
export const CHAMPS: Record<string, string> = {
  numero: 'N° ordre', numeroTracabilite: 'N° traçabilité', motif: 'Motif', document: 'Document', totalNet: 'Montant net',
  identifiant: 'Identifiant', ppr: 'PPR', nom: 'Nom', tentatives: 'Tentatives', compteInactif: 'Compte inactif',
  changements: 'Changements', lignes: 'Lignes exportées', filtres: 'Filtres', dateEffet: 'Date d’effet',
  referenceTexte: 'Texte de référence', role: 'Rôle', statut: 'Statut', agent: 'Agent (PPR)', avant: 'Avant', apres: 'Après',
  permissionsSupplementaires: 'Droits en plus', juridictionId: 'Juridiction (n°)',
  annee: 'Exercice', trimestre: 'Trimestre', onglet: 'Onglet', colonnes: 'Colonnes', tri: 'Tri', sens: 'Sens',
  triCumul: 'Tri des cumuls', sensCumul: 'Sens', categorie: 'Nature', entite: 'Entité', q: 'Recherche', du: 'Du', au: 'Au',
  interieur: 'Crédit intérieur (DH)', etranger: 'Crédit étranger (DH)', montant: 'Montant (DH)', disponible: 'Solde disponible',
  zone: 'Régime', corps: 'Corps', fonctionnaireId: 'Agent (n°)', agentNom: 'Agent',
  evenement: 'Événement (n°)', ancienNom: 'Ancien nom', nouveauNom: 'Nouveau nom', operation: 'Opération', permissions: 'Droits', servicesNoms: 'Chambres / sections', nombre: 'Nombre', grade: 'Grade', ancien: 'Ancien montant', nouveau: 'Nouveau montant',
};

/** Valeurs codées des détails, en clair */
const VALEURS: Record<string, Record<string, string>> = {
  statut: LIBELLE_STATUT,
  role: ROLES,
  zone: { interieur: 'Intérieur', etranger: 'Étranger' },
  document: { ordre_mission: 'Ordre de mission', etat_sommes_dues: 'État des sommes dues' },
  corps: { fonctionnaire: 'Fonctionnaires', magistrat: 'Magistrats' },
};

/** Détails dans l'ordre de lecture : valeurs simples, puis « Avant », puis « Après » (la base ne garde pas l'ordre d'écriture) */
export function detailsOrdonnes(d: Record<string, unknown>): [string, unknown][] {
  const rang = ([k, v]: [string, unknown]) => (k === 'avant' ? 2 : k === 'apres' ? 3 : v !== null && typeof v === 'object' ? 1 : 0);
  return Object.entries(d).sort((a, b) => rang(a) - rang(b));
}

/** Détail simple (texte, nombre, oui/non) lisible : « regle » → « Réglé » */
export function valeurSimple(cle: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  return VALEURS[cle]?.[String(v)] ?? String(v);
}

const champ = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100';

function resume(d: Record<string, unknown> | null): string {
  if (!d) return '';
  return Object.entries(d)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object')
    .slice(0, 3)
    .map(([k, v]) => `${CHAMPS[k] ?? k} : ${String(v)}`)
    .join(' • ');
}

function Badge({ categorie }: { categorie: Categorie }) {
  const c = CATEGORIES[categorie];
  return <span className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${c.classe}`}>{c.libelle}</span>;
}

export default function PageJournal() {
  const notifier = useNotifier();
  const { utilisateur } = useAuth();
  // Filtres de départ lus dans l'adresse (PDF ouvert avec les filtres choisis)
  const [url] = useState(parametresUrl);
  const pdf = modePdf();
  const [recherche, setRecherche] = useState(url.get('q') ?? '');
  const [categorie, setCategorie] = useState<Categorie | ''>((url.get('categorie') as Categorie | null) ?? '');
  const [entite, setEntite] = useState(url.get('entite') ?? '');
  const [role, setRole] = useState(url.get('role') ?? '');
  const [du, setDu] = useState(url.get('du') ?? '');
  const [au, setAu] = useState(url.get('au') ?? '');
  type CleTri = 'date' | 'utilisateur' | 'action' | 'ip';
  const { tri, basculer } = useTri<CleTri>({ cle: (url.get('tri') as CleTri | null) ?? 'date', sens: url.get('sens') === 'asc' ? 'asc' : 'desc' });
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(25);
  const [inspecte, setInspecte] = useState<Entree | null>(null);
  const [export_, setExport] = useState(false);

  const q = useDiffere(recherche.trim());
  useEffect(() => setPage(1), [q, categorie, entite, role, du, au, taille, tri.cle, tri.sens]);

  const filtres = new URLSearchParams();
  if (q) filtres.set('q', q);
  if (categorie) filtres.set('categorie', categorie);
  if (entite) filtres.set('entite', entite);
  if (role) filtres.set('role', role);
  if (du) filtres.set('du', du);
  if (au) filtres.set('au', au);
  avecTri(filtres, tri); // le PDF et l'export CSV suivent le même ordre
  const avecPage = new URLSearchParams(filtres);
  avecPage.set('page', String(page));
  // PDF : les 1000 événements les plus récents sur une seule demande
  avecPage.set('taille', String(pdf ? 1000 : taille));

  const { data, isPending, isFetching, isError, error } = useQuery({
    queryKey: ['journal', avecPage.toString()],
    queryFn: () => api.get<Resultat>(`/journal?${avecPage}`),
    placeholderData: keepPreviousData,
  });

  useSignalPdf(Boolean(data) && !isFetching, isError ? error.message : null);

  const actifs = Boolean(recherche || categorie || entite || role || du || au);
  const ROLES_FILTRE: Record<string, string> = { admin: 'Administrateurs', responsable_admin: 'Responsables admin', responsable: 'Responsables', aucun: 'Sans compte' };
  const libelleFiltres = [
    du || au ? `Du ${du ? dateFr(du) : '…'} au ${au ? dateFr(au) : '…'}` : 'Toutes les dates',
    categorie ? CATEGORIES[categorie].libelle : null,
    entite ? ENTITES[entite] ?? entite : null,
    role ? ROLES_FILTRE[role] ?? role : null,
    q ? `« ${q} »` : null,
  ].filter((x): x is string => Boolean(x));
  const nbPages = data ? Math.max(1, Math.ceil(data.total / data.taille)) : 1;

  function periode(jours: number | 'annee') {
    const fin = aujourdhui();
    if (jours === 'annee') {
      setDu(`${fin.slice(0, 4)}-01-01`);
    } else {
      const d = new Date(`${fin}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - (jours - 1));
      setDu(d.toISOString().slice(0, 10));
    }
    setAu(fin);
  }

  async function exporter() {
    setExport(true);
    try {
      const r = await fetch(`/api/journal/export?${filtres}`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Export impossible.');
      const nom = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'journal.csv';
      const url = URL.createObjectURL(await r.blob());
      Object.assign(document.createElement('a'), { href: url, download: nom }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notifier('succes', `Fichier ${nom} généré (export tracé dans le journal).`);
    } catch (e) {
      notifier('erreur', e instanceof Error ? e.message : 'Export impossible.');
    } finally {
      setExport(false);
    }
  }

  return (
    <>
    {/* Écran ; à l'impression et dans le PDF, c'est la mise en page d'ImpressionJournal qui apparaît
        (l'écran n'est pas construit pour le PDF : jusqu'à 1000 lignes de moins à préparer) */}
    {!pdf && <div className="space-y-5 print:hidden">
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-widest text-amber-700 uppercase">
            <span>Administration • Sécurité & conformité</span>
            <span className="rounded-full bg-or-400 px-2 py-0.5 text-[10px] text-slate-900 normal-case">Accès administrateur</span>
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-xl font-bold text-slate-900"><Activity className="h-5 w-5 text-amber-600" /> Journal d’audit & registre des activités</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Traçabilité des opérations : connexions, créations, modifications de barème, visas, règlements, suppressions, exports.
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-600"><Lock className="h-3.5 w-3.5" /> Journal en ajout seul : aucune entrée ne peut être modifiée ni supprimée depuis l’application.</p>
          {data && (
            <p className="mt-1 hidden text-xs text-slate-600 print:block">
              Édité le {new Date().toLocaleString('fr-FR')} • {data.total} événement(s) selon les filtres
              {data.total > data.elements.length && ` — les ${data.elements.length} plus récents figurent ci-dessous`}
            </p>
          )}
        </div>
        <div className="no-print flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={exporter} disabled={export_ || !data}
            className="flex items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-60">
            {export_ ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Exporter CSV
          </button>
          <button type="button" onClick={() => window.open(`/api/pdf/journal?${filtres}`, '_blank', 'noopener')} disabled={!data}
            className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60">
            <Printer className="h-4 w-4" /> Imprimer
          </button>
        </div>
      </section>

      {/* Compteurs : un clic filtre la catégorie */}
      {data && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <button type="button" onClick={() => setCategorie('')} aria-pressed={categorie === ''}
            className={`rounded-2xl border bg-white p-4 text-left shadow-sm ${categorie === '' ? 'ring-2 ring-cdc-600' : 'border-slate-200'}`}>
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Total événements</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900">{data.compteurs.tous}</p>
            <p className="text-xs text-slate-500">Selon les filtres</p>
          </button>
          {(Object.keys(CATEGORIES) as Categorie[]).map((c) => {
            const C = CATEGORIES[c];
            return (
              <button key={c} type="button" onClick={() => setCategorie(categorie === c ? '' : c)} aria-pressed={categorie === c}
                className={`rounded-2xl border bg-white p-4 text-left shadow-sm ${categorie === c ? 'ring-2 ring-cdc-600' : 'border-slate-200'}`}>
                <p className="flex items-center justify-between text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  {C.libelle} <span className={`rounded-md border p-1 ${C.classe}`}><C.icone className="h-3.5 w-3.5" /></span>
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900">{data.compteurs[c]}</p>
                <p className="text-xs text-slate-500">{C.detail}</p>
              </button>
            );
          })}
        </section>
      )}

      {/* Filtres */}
      <section className="no-print space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} maxLength={100} aria-label="Recherche"
              placeholder="Utilisateur, N° OM, PPR, action, IP…" className={`${champ} pl-9`} />
          </div>
          <select className={champ} value={entite} onChange={(e) => setEntite(e.target.value)} aria-label="Entité">
            <option value="">Toutes les entités</option>
            {Object.entries(ENTITES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className={champ} value={role} onChange={(e) => setRole(e.target.value)} aria-label="Rôle de l’auteur">
            <option value="">Tous les rôles</option>
            <option value="admin">Administrateur</option>
            <option value="responsable_admin">Responsable admin</option>
            <option value="responsable">Responsable</option>
            <option value="aucun">Sans compte (ex : identifiant inconnu)</option>
          </select>
          <select className={champ} value={categorie} onChange={(e) => setCategorie(e.target.value as Categorie | '')} aria-label="Nature de l’événement">
            <option value="">Toutes les natures</option>
            {(Object.keys(CATEGORIES) as Categorie[]).map((c) => <option key={c} value={c}>{CATEGORIES[c].libelle}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-cdc-100 bg-cdc-50/60 p-3 lg:flex-row lg:items-center">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><CalendarDays className="h-4 w-4 text-cdc-700" /> Entre deux dates</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-sm text-slate-600">Du <input type="date" className={champ} value={du} onChange={(e) => setDu(e.target.value)} /></label>
            <label className="flex items-center gap-1 text-sm text-slate-600">au <input type="date" className={champ} value={au} min={du || undefined} onChange={(e) => setAu(e.target.value)} /></label>
            <button type="button" onClick={() => periode(1)} className="rounded-lg border border-cdc-100 bg-white px-3 py-2 text-sm">Aujourd’hui</button>
            <button type="button" onClick={() => periode(7)} className="rounded-lg border border-cdc-100 bg-white px-3 py-2 text-sm">7 derniers jours</button>
            <button type="button" onClick={() => periode('annee')} className="rounded-lg border border-cdc-100 bg-white px-3 py-2 text-sm">Année {aujourdhui().slice(0, 4)}</button>
            {actifs && (
              <button type="button" onClick={() => { setRecherche(''); setCategorie(''); setEntite(''); setRole(''); setDu(''); setAu(''); }}
                className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"><RotateCcw className="h-3.5 w-3.5" /> Réinitialiser</button>
            )}
          </div>
        </div>
      </section>

      {/* Registre */}
      {isPending ? (
        <div className="flex justify-center py-16 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error.message}</div>
      ) : (
        <section className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${isFetching ? 'opacity-60' : ''}`}>
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">
            Registre d’audit <span className="font-normal text-slate-500">({data.total} événement{data.total > 1 ? 's' : ''})</span>
          </h2>
          {data.elements.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">Aucun événement pour ces filtres.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <EnTeteTri cle="date" tri={tri} onTri={basculer} premierSens="desc" className="px-4 py-2.5">Horodatage</EnTeteTri>
                    <EnTeteTri cle="utilisateur" tri={tri} onTri={basculer} className="px-4 py-2.5">Utilisateur & rôle</EnTeteTri>
                    <th className="px-4 py-2.5">Nature</th>
                    <EnTeteTri cle="action" tri={tri} onTri={basculer} className="px-4 py-2.5">Action</EnTeteTri>
                    <th className="px-4 py-2.5">Détails</th>
                    <EnTeteTri cle="ip" tri={tri} onTri={basculer} className="px-4 py-2.5">Adresse IP</EnTeteTri>
                    <th className="no-print px-4 py-2.5 text-right">Inspecter</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.elements.map((e) => (
                    <tr key={e.id} className={`eviter-coupure align-top hover:bg-slate-50 ${e.categorie === 'securite' && /echec|bloquee/.test(e.action) ? 'bg-red-50/40' : ''}`}>
                      <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{horodatageFr(e.horodatage)}</td>
                      <td className="px-4 py-2.5">
                        {e.utilisateur ? (
                          <>
                            <p className="font-mono text-xs font-semibold text-slate-900">@{e.utilisateur.identifiant}</p>
                            <p className="text-[11px] text-slate-500">{ROLES[e.utilisateur.role]}</p>
                          </>
                        ) : (
                          <p className="text-xs text-slate-500 italic">Sans compte{typeof e.details?.identifiant === 'string' && <> ({e.details.identifiant})</>}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5"><Badge categorie={e.categorie} /></td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{e.libelle}</td>
                      <td className="max-w-xs px-4 py-2.5 text-xs text-slate-600">
                        {e.lienOrdre && typeof e.details?.numero === 'string' ? (
                          <Link to={`/ordres/${e.lienOrdre}`} className="font-mono font-semibold text-cdc-800 hover:underline">{e.details.numero}</Link>
                        ) : null}
                        <span className="line-clamp-2">{resume(e.details)}</span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{e.ip ?? '—'}</td>
                      <td className="no-print px-4 py-2.5 text-right">
                        <button type="button" onClick={() => setInspecte(e)} aria-label={`Inspecter l’événement ${e.id}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cdc-700"><Eye className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <nav className="no-print flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600 sm:flex-row" aria-label="Pagination">
            <label className="flex items-center gap-2">Afficher
              <select value={taille} onChange={(e) => setTaille(Number(e.target.value))} className="rounded-lg border border-slate-300 px-2 py-1">
                {[25, 50, 100, 200].map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Précédent</button>
              <span>Page {page} / {nbPages}</span>
              <button type="button" disabled={page >= nbPages} onClick={() => setPage((p) => p + 1)} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Suivant <ChevronRight className="h-4 w-4" /></button>
            </div>
          </nav>
        </section>
      )}

      {inspecte && (
        <Fenetre titre={`Événement n° ${inspecte.id}`} onFermer={() => setInspecte(null)} large>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Info libelle="Date et heure">{horodatageFr(inspecte.horodatage)} <span className="text-xs text-slate-400">({dateFr(inspecte.horodatage.slice(0, 10))}, heure du poste)</span></Info>
            <Info libelle="Nature"><Badge categorie={inspecte.categorie} /></Info>
            <Info libelle="Action">{inspecte.libelle} <span className="font-mono text-xs text-slate-400">({inspecte.action})</span></Info>
            <Info libelle="Utilisateur">{inspecte.utilisateur ? `${inspecte.utilisateur.nomComplet} (@${inspecte.utilisateur.identifiant}, ${ROLES[inspecte.utilisateur.role]})` : 'Sans compte'}</Info>
            <Info libelle="Entité concernée">{inspecte.entite ? `${ENTITES[inspecte.entite] ?? inspecte.entite}${inspecte.entiteId ? ` n° ${inspecte.entiteId}` : ''}` : '—'}
              {inspecte.lienOrdre && <> — <Link to={`/ordres/${inspecte.lienOrdre}`} className="text-cdc-700 underline">ouvrir l’ordre</Link></>}
            </Info>
            <Info libelle="Adresse IP">{inspecte.ip ?? '—'}</Info>
            <div className="sm:col-span-2"><Info libelle="Navigateur">{<span className="text-xs break-all text-slate-600">{inspecte.userAgent ?? '—'}</span>}</Info></div>
          </dl>
          <h3 className="mt-4 mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">Détails enregistrés</h3>
          {inspecte.details ? (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                {detailsOrdonnes(inspecte.details).map(([k, v]) => (
                  <tr key={k} className="align-top">
                    <th className="w-40 py-1.5 pr-3 text-left text-xs font-medium text-slate-500">{CHAMPS[k] ?? k}</th>
                    <td className="py-1.5">
                      {v !== null && typeof v === 'object'
                        ? <pre className="overflow-x-auto rounded bg-slate-50 p-2 text-xs whitespace-pre-wrap">{JSON.stringify(v, null, 2)}</pre>
                        : <span className="font-mono text-xs">{valeurSimple(k, v)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-sm text-slate-500">Aucun détail.</p>}
          <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
            <a href={urlPdfEvenement(inspecte.id)} target="_blank" rel="noopener"
              className="flex items-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800">
              <Printer className="h-4 w-4" /> Imprimer cet événement
            </a>
          </div>
        </Fenetre>
      )}
    </div>}
    {data && <ImpressionJournal data={data} filtres={libelleFiltres} auteur={utilisateur?.nomComplet ?? ''} />}
    </>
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
