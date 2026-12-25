import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coins,
  FileSpreadsheet,
  Filter,
  LoaderCircle,
  Printer,
  RotateCcw,
  Search,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../../api';
import { useAuth } from '../../auth';
import JaugeCredit from '../../composants/JaugeCredit';
import { titreExercice, useCreditsSituation } from '../../credits';
import { avecTri, EnTeteTri, useTri, type EtatTri, type SensTri } from '../../composants/EnTeteTri';
import { useNotifier } from '../../composants/Notifications';
import { aujourdhui, dateFr, dirhams } from '../../format';
import { estBooleen, modePdf, parametresUrl, useDiffere, usePreference, useSignalPdf } from '../../hooks';
import { useReferentiels } from '../../referentiels';
import type { Service, StatutOrdre } from '../../types';
import ChoixFonctionnaire, { type AgentChoisi } from '../ordres/ChoixFonctionnaire';
import { nomMois } from './GraphiqueMensuel';
import GraphiquesSituation from './GraphiquesSituation';
import BadgeStatut from '../../composants/BadgeStatut';
import ChoixColonnes from './ChoixColonnes';
import ImpressionSituation from './ImpressionSituation';
import {
  classeAlignement,
  COLONNES,
  COLONNES_PAR_DEFAUT,
  estListeColonnes,
  normaliserColonnes,
  trierCumuls,
  TRIS_CUMUL,
  type CleTriCumul,
  type CleTriRegistre,
} from './tableaux';

export interface Cumul {
  nbMissions: number;
  nbJours: number;
  nbTaux: number;
  totalNet: string;
  montantRegle: string;
  montantEnCours: string;
}

export interface LigneRegistre {
  uid: string;
  numero: string;
  numeroTracabilite: string;
  statut: StatutOrdre;
  zone: 'interieur' | 'etranger';
  dateOrdre: string;
  juridiction: string;
  agent: string;
  ppr: string;
  grade: string;
  corps: 'fonctionnaire' | 'magistrat';
  destinations: string;
  pays: string | null;
  debut: string;
  fin: string;
  modeCalcul: 'par_taux' | 'par_jour';
  nbTaux: number;
  nbJours: number;
  sejour: string;
  annexes: string;
  net: string;
}

export interface Situation {
  resume: Cumul & {
    nbAgents: number;
    totalSejour: string;
    totalAnnexes: string;
    parStatut: Partial<Record<'enregistre' | 'vise' | 'regle', Cumul>>;
    parZone: Partial<Record<'interieur' | 'etranger', Cumul>>;
    parCorps: Partial<Record<'fonctionnaire' | 'magistrat', Cumul>>;
  };
  parAgent: (Cumul & { agent: string; ppr: string; grade: string; corps: string; juridiction: string })[];
  parJuridiction: (Cumul & { juridiction: string; nbAgents: number })[];
  parMois: (Cumul & { mois: string })[];
  registre: { total: number; page: number; taille: number; elements: LigneRegistre[] };
}

export type Onglet = 'registre' | 'agents' | 'juridictions' | 'mois';
const ONGLETS: { cle: Onglet; libelle: string }[] = [
  { cle: 'registre', libelle: 'Registre détaillé' },
  { cle: 'agents', libelle: 'Par agent' },
  { cle: 'juridictions', libelle: 'Par juridiction' },
  { cle: 'mois', libelle: 'Par mois' },
];

const champ = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100';
const pourcent = (part: string, total: string) => (Number(total) > 0 ? Math.round((Number(part) / Number(total)) * 1000) / 10 : 0);

function Champ({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{libelle}</span>
      {children}
    </label>
  );
}

function Tuile({ libelle, valeur, unite, detail, icone: Icone, ton }: {
  libelle: string; valeur: string; unite?: string; detail: ReactNode; icone: LucideIcon; ton: 'vert' | 'or' | 'neutre';
}) {
  const couleurs = { vert: 'bg-cdc-50 text-cdc-700', or: 'bg-amber-50 text-amber-700', neutre: 'bg-slate-100 text-slate-700' }[ton];
  return (
    <div className="eviter-coupure rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{libelle}</p>
        <span className={`no-print rounded-lg p-2 ${couleurs}`}><Icone className="h-4 w-4" /></span>
      </div>
      <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
        {valeur} {unite && <span className="text-sm font-medium text-slate-500">{unite}</span>}
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

const memeNom = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'base' }) === 0;

/** Noms de chambres sans doublon (une même chambre existe dans plusieurs juridictions), triés */
function nomsDeChambres(services: Service[], juridictionId: string): string[] {
  const noms: string[] = [];
  for (const s of services) {
    if (juridictionId && String(s.juridictionId) !== juridictionId) continue;
    if (!noms.some((n) => memeNom(n, s.nom))) noms.push(s.nom.trim());
  }
  return noms.sort((a, b) => a.localeCompare(b, 'fr'));
}

const sensUrl = (v: string | null): SensTri => (v === 'desc' ? 'desc' : 'asc');

export default function PageSituation() {
  const { peut, utilisateur } = useAuth();
  const notifier = useNotifier();
  const { data: referentiels, isPending: referentielsEnAttente } = useReferentiels();
  const anneeCourante = Number(aujourdhui().slice(0, 4));

  // Filtres de départ lus dans l'adresse (utilisé pour le PDF : la page est ouverte avec les filtres choisis)
  const [url] = useState(parametresUrl);
  const pdf = modePdf();
  const [recherche, setRecherche] = useState(url.get('q') ?? '');
  const [annee, setAnnee] = useState(url.has('pdf') ? (url.get('annee') ?? '') : String(anneeCourante));
  const [trimestre, setTrimestre] = useState(url.get('trimestre') ?? '');
  const [juridictionId, setJuridictionId] = useState(url.get('juridictionId') ?? '');
  const [chambre, setChambre] = useState(url.get('chambre') ?? '');
  const [du, setDu] = useState(url.get('du') ?? '');
  const [au, setAu] = useState(url.get('au') ?? '');
  const [agent, setAgent] = useState<AgentChoisi | null>(() =>
    url.get('fonctionnaireId')
      ? { id: Number(url.get('fonctionnaireId')), nom: url.get('agentNom') ?? 'Agent', prenom: '', ppr: '', gradeId: 0, gradeLibelle: '', residence: null, juridictionCode: '' }
      : null,
  );
  const [corps, setCorps] = useState(url.get('corps') ?? '');
  const [statut, setStatut] = useState(url.get('statut') ?? '');
  const [zone, setZone] = useState(url.get('zone') ?? '');
  const [onglet, setOnglet] = useState<Onglet>((url.get('onglet') as Onglet | null) ?? 'registre');
  const { tri, basculer } = useTri<CleTriRegistre>({ cle: (url.get('tri') as CleTriRegistre | null) ?? null, sens: sensUrl(url.get('sens')) });
  // Tri des onglets de cumul (par agent, juridiction, mois) : repris dans le PDF
  const triCumul = useTri<CleTriCumul>({
    cle: TRIS_CUMUL.find((c) => c === url.get('triCumul')) ?? null,
    sens: sensUrl(url.get('sensCumul')),
  });
  // Colonnes du registre : choix mémorisé dans ce navigateur ; le PDF reçoit le choix dans l'adresse
  const [colonnesChoisies, setColonnes] = usePreference('situation.colonnes', COLONNES_PAR_DEFAUT, estListeColonnes);
  const colonnesUrl = url.get('colonnes');
  const colonnes = normaliserColonnes(pdf && colonnesUrl ? colonnesUrl.split(',') : colonnesChoisies);
  const [filtresOuverts, setFiltresOuverts] = usePreference('situation.filtres', true, estBooleen);
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(25);
  const [export_, setExport] = useState(false);

  const q = useDiffere(recherche.trim());
  useEffect(() => setPage(1), [q, annee, trimestre, juridictionId, chambre, du, au, agent, corps, statut, zone, taille, tri.cle, tri.sens]);

  const filtres = new URLSearchParams();
  if (q) filtres.set('q', q);
  if (annee) filtres.set('annee', annee);
  if (annee && trimestre) filtres.set('trimestre', trimestre);
  if (juridictionId) filtres.set('juridictionId', juridictionId);
  if (chambre) filtres.set('chambre', chambre);
  if (du) filtres.set('du', du);
  if (au) filtres.set('au', au);
  if (agent) filtres.set('fonctionnaireId', String(agent.id));
  if (corps) filtres.set('corps', corps);
  if (statut) filtres.set('statut', statut);
  if (zone) filtres.set('zone', zone);
  avecTri(filtres, tri); // le PDF et l'export Excel suivent le même ordre
  const avecPage = new URLSearchParams(filtres);
  avecPage.set('page', String(page));
  // PDF : tout le registre filtré sur une seule demande
  avecPage.set('taille', String(pdf ? 5000 : taille));

  const { data: s, isPending, isFetching, isError, error } = useQuery({
    queryKey: ['situation', avecPage.toString()],
    queryFn: () => api.get<Situation>(`/situation?${avecPage}`),
    placeholderData: keepPreviousData,
  });

  // Les référentiels donnent le nom de la juridiction filtrée, imprimé dans l'en-tête du PDF
  useSignalPdf(Boolean(s) && !isFetching && !referentielsEnAttente, isError ? error.message : null);

  const creditsAnnee = useCreditsSituation(annee, !pdf).data?.exercice;

  /** PDF de la situation avec les filtres et l'onglet affichés, dans un nouvel onglet */
  function ouvrirPdf() {
    const p = new URLSearchParams(filtres);
    p.set('onglet', onglet);
    p.set('colonnes', colonnes.join(','));
    if (triCumul.tri.cle) {
      p.set('triCumul', triCumul.tri.cle);
      p.set('sensCumul', triCumul.tri.sens);
    }
    if (agent) p.set('agentNom', `${agent.nom} ${agent.prenom}`.trim());
    window.open(`/api/pdf/situation?${p}`, '_blank', 'noopener');
  }

  // Chambres / sections / groupes proposés : un nom par chambre (« Première Chambre » vaut pour chaque juridiction),
  // limités à la juridiction choisie
  const chambres = useMemo(() => nomsDeChambres(referentiels?.services ?? [], juridictionId), [referentiels, juridictionId]);
  // La chambre choisie n'existe pas dans la nouvelle juridiction : on retire le filtre
  useEffect(() => {
    if (chambre && referentiels && !chambres.some((n) => memeNom(n, chambre))) setChambre('');
  }, [chambre, referentiels, chambres]);

  const filtresActifs = Boolean(recherche || annee !== String(anneeCourante) || trimestre || juridictionId || chambre || du || au || agent || corps || statut || zone);
  function reinitialiser() {
    setRecherche(''); setAnnee(String(anneeCourante)); setTrimestre(''); setJuridictionId(''); setChambre('');
    setDu(''); setAu(''); setAgent(null); setCorps(''); setStatut(''); setZone('');
  }
  function moisEnCours() {
    const [a, m] = aujourdhui().split('-').map(Number);
    setAnnee(String(a)); setTrimestre('');
    setDu(`${a}-${String(m).padStart(2, '0')}-01`);
    setAu(new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10));
  }

  /** Téléchargement du fichier Excel (même session, même filtres) */
  async function exporter() {
    setExport(true);
    try {
      const p = new URLSearchParams(filtres);
      p.set('colonnes', colonnes.join(',')); // mêmes colonnes qu'à l'écran et dans le PDF
      const r = await fetch(`/api/situation/export?${p}`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Export impossible.');
      const nom = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'situation.xlsx';
      const url = URL.createObjectURL(await r.blob());
      const lien = Object.assign(document.createElement('a'), { href: url, download: nom });
      lien.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notifier('succes', `Fichier ${nom} généré.`);
    } catch (e) {
      notifier('erreur', e instanceof Error ? e.message : 'Export impossible.');
    } finally {
      setExport(false);
    }
  }

  const libelleFiltres = [
    annee ? `Exercice ${annee}${trimestre ? ` — T${trimestre}` : ''}` : 'Tous les exercices',
    du || au ? `Missions du ${du ? dateFr(du) : '…'} au ${au ? dateFr(au) : '…'}` : null,
    juridictionId ? referentiels?.juridictions.find((j) => String(j.id) === juridictionId)?.nom : null,
    chambre || null,
    agent ? `${agent.nom} ${agent.prenom}` : null,
    corps ? (corps === 'magistrat' ? 'Magistrats' : 'Fonctionnaires') : null,
    statut ? { enregistre: 'Enregistrés', vise: 'Visés', regle: 'Réglés' }[statut] : null,
    zone ? (zone === 'interieur' ? 'Intérieur' : 'Étranger') : null,
    q ? `« ${q} »` : null,
  ].filter(Boolean);

  const r = s?.resume;
  // À l'écran, le statut s'affiche sous le N° d'ordre (dans le PDF, il garde sa propre colonne)
  const statutSousNumero = colonnes.includes('statut');
  const colonnesAffichees = COLONNES.filter((c) => colonnes.includes(c.cle) && c.cle !== 'statut');
  const nbPages = s ? Math.max(1, Math.ceil(s.registre.total / s.registre.taille)) : 1;

  return (
    <>
    {/* Écran ; à l'impression et dans le PDF, c'est la mise en page d'ImpressionSituation qui apparaît
        (l'écran, ses tableaux et ses graphiques ne sont pas construits pour le PDF) */}
    {!pdf && <div className="space-y-5 print:hidden">
      {/* En-tête */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-widest text-cdc-700 uppercase">Royaume du Maroc • Cour des comptes</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Situation des indemnités de déplacement</h1>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-or-400">{annee ? `Exercice ${annee}` : 'Tous exercices'}</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">État récapitulatif des liquidations (ordres enregistrés, visés et réglés ; brouillons exclus).</p>
          <p className="mt-1 hidden text-xs text-slate-600 print:block">Filtres : {libelleFiltres.join(' • ')} — édité le {new Date().toLocaleString('fr-FR')} par {utilisateur?.nomComplet}</p>
        </div>
        <div className="no-print flex flex-col gap-2 sm:flex-row">
          {peut('situation.exporter') && !pdf && (
            <button type="button" onClick={exporter} disabled={export_ || !s}
              className="flex items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-60">
              {export_ ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} Générer Excel (.xlsx)
            </button>
          )}
          <button type="button" onClick={ouvrirPdf} disabled={!s}
            className="flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
            <Printer className="h-4 w-4" /> Imprimer la situation
          </button>
        </div>
      </section>

      {/* Filtres */}
      <section className="no-print space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => setFiltresOuverts(!filtresOuverts)} aria-expanded={filtresOuverts}
            className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="flex shrink-0 items-center gap-2 text-xs font-bold tracking-wide text-slate-700 uppercase"><Filter className="h-4 w-4 text-cdc-600" /> Filtres</span>
            {/* Filtres masqués : rappel des filtres en cours */}
            {!filtresOuverts && <span className="truncate text-xs text-slate-500">{libelleFiltres.join(' • ')}</span>}
          </button>
          <div className="flex items-center gap-3 text-xs">
            {s && <span className="text-slate-500">{s.registre.total} mission(s) correspondante(s)</span>}
            {filtresActifs && (
              <button type="button" onClick={reinitialiser} className="flex items-center gap-1 font-medium text-red-600 hover:underline">
                <RotateCcw className="h-3.5 w-3.5" /> Réinitialiser
              </button>
            )}
            <button type="button" onClick={() => setFiltresOuverts(!filtresOuverts)} aria-expanded={filtresOuverts}
              className="flex items-center gap-1 text-slate-500 hover:text-slate-800">
              {filtresOuverts ? 'Masquer' : 'Afficher'} <ChevronDown className={`h-4 w-4 transition-transform ${filtresOuverts ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
        {filtresOuverts && (<>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <Champ libelle="Recherche rapide">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="search" className={`${champ} pl-9`} value={recherche} maxLength={100}
                onChange={(e) => setRecherche(e.target.value)} placeholder="Nom, PPR, CIN, N° OM, ville…" />
            </div>
          </Champ>
          <Champ libelle="Exercice budgétaire">
            <select className={champ} value={annee} onChange={(e) => { setAnnee(e.target.value); if (!e.target.value) setTrimestre(''); }}>
              {Array.from({ length: anneeCourante - 2019 }, (_, i) => anneeCourante + 1 - i).map((a) => (
                <option key={a} value={a}>Exercice {a}</option>
              ))}
              <option value="">Tous les exercices</option>
            </select>
          </Champ>
          <Champ libelle="Période">
            <select className={champ} value={trimestre} disabled={!annee} onChange={(e) => setTrimestre(e.target.value)}>
              <option value="">Toute l’année</option>
              <option value="1">1er trimestre (janv.–mars)</option>
              <option value="2">2e trimestre (avr.–juin)</option>
              <option value="3">3e trimestre (juil.–sept.)</option>
              <option value="4">4e trimestre (oct.–déc.)</option>
            </select>
          </Champ>
          <Champ libelle="Juridiction">
            <select className={champ} value={juridictionId} onChange={(e) => setJuridictionId(e.target.value)}
              disabled={!referentiels || referentiels.juridictions.length <= 1}>
              <option value="">Toutes les juridictions</option>
              {referentiels?.juridictions.map((j) => <option key={j.id} value={j.id}>{j.code} — {j.ville}</option>)}
            </select>
          </Champ>
          <Champ libelle="Chambre / section / groupe">
            <select className={champ} value={chambre} onChange={(e) => setChambre(e.target.value)}
              disabled={!referentiels || chambres.length === 0}>
              <option value="">{juridictionId ? 'Toutes les chambres' : 'Toutes les chambres (toutes juridictions)'}</option>
              {chambres.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Champ>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-cdc-100 bg-cdc-50/60 p-3 lg:flex-row lg:items-center">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><CalendarDays className="h-4 w-4 text-cdc-700" /> Missions entre deux dates</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-sm text-slate-600">Du <input type="date" className={champ} value={du} onChange={(e) => setDu(e.target.value)} /></label>
            <label className="flex items-center gap-1 text-sm text-slate-600">au <input type="date" className={champ} value={au} min={du || undefined} onChange={(e) => setAu(e.target.value)} /></label>
            <button type="button" onClick={moisEnCours} className="rounded-lg border border-cdc-100 bg-white px-3 py-2 text-sm hover:bg-cdc-50">Mois en cours</button>
            {(du || au) && <button type="button" onClick={() => { setDu(''); setAu(''); }} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-white">Effacer les dates</button>}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Champ libelle="Agent">
            {peut('fonctionnaires.voir') ? <ChoixFonctionnaire valeur={agent} onChoisir={setAgent} /> : <input className={champ} disabled />}
          </Champ>
          <Champ libelle="Corps">
            <select className={champ} value={corps} onChange={(e) => setCorps(e.target.value)}>
              <option value="">Magistrats & fonctionnaires</option>
              <option value="magistrat">Magistrats</option>
              <option value="fonctionnaire">Fonctionnaires</option>
            </select>
          </Champ>
          <Champ libelle="Statut du dossier">
            <select className={champ} value={statut} onChange={(e) => setStatut(e.target.value)}>
              <option value="">Tous (hors brouillons)</option>
              <option value="enregistre">Enregistrés</option>
              <option value="vise">Visés</option>
              <option value="regle">Réglés</option>
            </select>
          </Champ>
          <Champ libelle="Régime">
            <select className={champ} value={zone} onChange={(e) => setZone(e.target.value)}>
              <option value="">Intérieur & étranger</option>
              <option value="interieur">Intérieur</option>
              <option value="etranger">Étranger</option>
            </select>
          </Champ>
        </div>
        </>)}
      </section>

      {isPending ? (
        <div className="flex justify-center py-16 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error.message}</div>
      ) : (
        <div className={`space-y-5 ${isFetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}`}>
          {/* Indicateurs */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tuile libelle="Total général net" valeur={dirhams(r!.totalNet)} unite="DH" icone={Coins} ton="vert"
              detail={<>Séjour : {dirhams(r!.totalSejour)} DH • Frais : {dirhams(r!.totalAnnexes)} DH</>} />
            <Tuile libelle="Montant réglé" valeur={dirhams(r!.montantRegle)} unite="DH" icone={CheckCircle2} ton="vert"
              detail={<>{pourcent(r!.montantRegle, r!.totalNet).toLocaleString('fr-FR')} % du total engagé</>} />
            <Tuile libelle="En cours de visa & liquidation" valeur={dirhams(r!.montantEnCours)} unite="DH" icone={Clock3} ton="or"
              detail={<>{pourcent(r!.montantEnCours, r!.totalNet).toLocaleString('fr-FR')} % (enregistrés et visés)</>} />
            <Tuile libelle="Bénéficiaires & missions" valeur={String(r!.nbMissions)} unite="missions" icone={Users} ton="neutre"
              detail={<>{r!.nbAgents} agent(s) • {r!.nbJours} jour(s) cumulé(s)</>} />
          </section>

          {/* Crédits de l'exercice : chiffres de toute la Cour, quels que soient les autres filtres */}
          {creditsAnnee && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-slate-800">
                Crédits — {titreExercice(creditsAnnee)}{creditsAnnee.clotureLe && ' (clôturé)'} <span className="font-normal text-slate-500">— toute la Cour, indépendamment des autres filtres</span>
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                <JaugeCredit zone="interieur" solde={creditsAnnee.soldes.interieur} cloture={creditsAnnee.clotureLe !== null} />
                <JaugeCredit zone="etranger" solde={creditsAnnee.soldes.etranger} cloture={creditsAnnee.clotureLe !== null} />
              </div>
            </section>
          )}

          <GraphiquesSituation s={s!} />

          {/* Onglets */}
          <div className="no-print flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm [scrollbar-width:none]" role="tablist">
            {ONGLETS.map((o) => (
              <button key={o.cle} type="button" role="tab" aria-selected={onglet === o.cle} onClick={() => setOnglet(o.cle)}
                className={`rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap ${onglet === o.cle ? 'bg-cdc-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                {o.libelle}
              </button>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            {onglet === 'registre' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                  <h2 className="text-sm font-semibold text-slate-800">
                    Registre général des indemnités liquidées <span className="font-normal text-slate-500">({s.registre.total} dossier(s))</span>
                  </h2>
                  <ChoixColonnes valeur={colonnes} onChange={setColonnes} />
                </div>
                {s.registre.elements.length === 0 ? (
                  <p className="p-10 text-center text-sm text-slate-500">Aucune mission pour ces filtres.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm" style={{ minWidth: colonnesAffichees.length * 90 }}>
                      <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        <tr>
                          {colonnesAffichees.map((c) =>
                            c.tri ? (
                              <EnTeteTri key={c.cle} cle={c.tri} tri={tri} onTri={basculer} premierSens={c.premierSens}
                                droite={c.alignement === 'droite'} className={`px-4 py-2.5 ${classeAlignement(c)}`}>{c.libelle}</EnTeteTri>
                            ) : (
                              <th key={c.cle} className={`px-4 py-2.5 ${classeAlignement(c)}`}>{c.libelle}</th>
                            ),
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {s.registre.elements.map((l) => (
                          <tr key={l.uid} className="eviter-coupure align-top hover:bg-slate-50">
                            {colonnesAffichees.map((c) => (
                              <td key={c.cle} className={`px-4 py-2.5 ${classeAlignement(c)}`}>
                                {c.ecran(l)}
                                {c.cle === 'numero' && statutSousNumero && <div className="mt-1"><BadgeStatut statut={l.statut} /></div>}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <nav className="no-print flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600 sm:flex-row" aria-label="Pagination">
                  <label className="flex items-center gap-2">Lignes par page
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
              </>
            )}

            {onglet === 'agents' && (
              <TableauCumuls tri={triCumul.tri} onTri={triCumul.basculer}
                titre="Cumul par agent (du plus élevé au plus faible)"
                colonnes={['Agent', 'Juridiction']}
                lignes={s.parAgent.map((a) => ({ cle: a.ppr, texteTri: a.agent, cellules: [<><p className="font-semibold text-slate-900">{a.agent}</p><p className="text-xs text-slate-500">PPR {a.ppr} • {a.grade}</p></>, a.juridiction], c: a }))}
              />
            )}
            {onglet === 'juridictions' && (
              <TableauCumuls tri={triCumul.tri} onTri={triCumul.basculer}
                titre="Cumul par juridiction"
                colonnes={['Juridiction', 'Bénéficiaires']}
                lignes={s.parJuridiction.map((j) => ({ cle: j.juridiction, texteTri: j.juridiction, cellules: [<span className="font-semibold">{j.juridiction}</span>, j.nbAgents], c: j }))}
              />
            )}
            {onglet === 'mois' && (
              <TableauCumuls tri={triCumul.tri} onTri={triCumul.basculer}
                titre="Détail mensuel"
                colonnes={['Mois']}
                lignes={s.parMois.map((m) => ({ cle: m.mois, texteTri: m.mois, cellules: [nomMois(m.mois)], c: m }))}
              />
            )}
          </section>
        </div>
      )}
    </div>}
    {s && (
      <ImpressionSituation s={s} onglet={onglet} colonnes={colonnes} triCumul={triCumul.tri} filtres={libelleFiltres.filter((x): x is string => Boolean(x))} auteur={utilisateur?.nomComplet ?? ''} />
    )}
    </>
  );
}

/** Tableau de cumuls (missions, jours, total, réglé, en cours) avec ligne de total */
function TableauCumuls({ titre, colonnes, lignes: lignesRecues, tri, onTri: basculer }: {
  tri: EtatTri<CleTriCumul>;
  onTri: (cle: CleTriCumul, premierSens: SensTri) => void;
  titre: string;
  colonnes: string[];
  /** texteTri : valeur utilisée pour trier la première colonne (nom, code, mois AAAA-MM) */
  lignes: { cle: string; texteTri: string; cellules: ReactNode[]; c: Cumul }[];
}) {
  const lignes = trierCumuls(lignesRecues, tri);
  const somme = (k: 'totalNet' | 'montantRegle' | 'montantEnCours') => lignes.reduce((t, l) => t + Math.round(Number(l.c[k]) * 100), 0) / 100;
  return (
    <>
      <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">{titre}</h2>
      {lignes.length === 0 ? (
        <p className="p-10 text-center text-sm text-slate-500">Aucune donnée pour ces filtres.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                {colonnes.map((c, i) =>
                  i === 0 ? (
                    <EnTeteTri key={c} cle="libelle" tri={tri} onTri={basculer} className="px-4 py-2.5">{c}</EnTeteTri>
                  ) : (
                    <th key={c} className="px-4 py-2.5">{c}</th>
                  ),
                )}
                <EnTeteTri cle="missions" tri={tri} onTri={basculer} premierSens="desc" className="px-4 py-2.5 text-center">Missions</EnTeteTri>
                <EnTeteTri cle="jours" tri={tri} onTri={basculer} premierSens="desc" className="px-4 py-2.5 text-center">Jours</EnTeteTri>
                <EnTeteTri cle="net" tri={tri} onTri={basculer} premierSens="desc" droite className="px-4 py-2.5">Total net</EnTeteTri>
                <EnTeteTri cle="regle" tri={tri} onTri={basculer} premierSens="desc" droite className="px-4 py-2.5">Réglé</EnTeteTri>
                <EnTeteTri cle="encours" tri={tri} onTri={basculer} premierSens="desc" droite className="px-4 py-2.5">En cours</EnTeteTri>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lignes.map((l) => (
                <tr key={l.cle} className="eviter-coupure hover:bg-slate-50">
                  {l.cellules.map((cel, i) => <td key={i} className="px-4 py-2.5">{cel}</td>)}
                  <td className="px-4 py-2.5 text-center font-mono">{l.c.nbMissions}</td>
                  <td className="px-4 py-2.5 text-center font-mono">{l.c.nbJours}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{dirhams(l.c.totalNet)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{dirhams(l.c.montantRegle)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{dirhams(l.c.montantEnCours)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 font-semibold">
              <tr>
                <td className="px-4 py-2.5" colSpan={colonnes.length}>Total</td>
                <td className="px-4 py-2.5 text-center font-mono">{lignes.reduce((t, l) => t + l.c.nbMissions, 0)}</td>
                <td className="px-4 py-2.5 text-center font-mono">{lignes.reduce((t, l) => t + l.c.nbJours, 0)}</td>
                <td className="px-4 py-2.5 text-right font-mono">{dirhams(somme('totalNet'))}</td>
                <td className="px-4 py-2.5 text-right font-mono">{dirhams(somme('montantRegle'))}</td>
                <td className="px-4 py-2.5 text-right font-mono">{dirhams(somme('montantEnCours'))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
