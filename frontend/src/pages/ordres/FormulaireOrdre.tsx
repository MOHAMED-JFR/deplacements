import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Copy,
  FileLock2,
  Globe2,
  Layers,
  LoaderCircle,
  MapPin,
  Plus,
  Save,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, ErreurApi } from '../../api';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import { CLE_CREDITS, useDisponible } from '../../credits';
import { useNotifier } from '../../composants/Notifications';
import { aujourdhui, dateFr, dirhams, libelleBareme } from '../../format';
import { useDiffere } from '../../hooks';
import {
  LIBELLE_REGLEMENT,
  LIBELLE_TRANSPORT,
  type ModeReglement,
  type MoyenTransport,
  type OrdreMission,
  type Referentiels,
  type Simulation,
  type Zone,
} from '../../types';
import ChoixFonctionnaire, { type AgentChoisi } from './ChoixFonctionnaire';

interface Etape {
  cle: number;
  lieuDepart: string;
  destination: string;
  /** Lieu de retour ; suit le lieu de départ (aller-retour) tant qu'il n'est pas modifié */
  lieuRetour: string;
  retourAuto: boolean;
  departDate: string;
  departHeure: string;
  retourDate: string;
  retourHeure: string;
  moyenTransport: MoyenTransport;
  immatriculation: string;
  montantAnnexes: string;
  objet: string;
}

/** 00:00, 00:15, … 23:45 — les heures se saisissent au quart d'heure */
const HEURES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);

let compteurCle = 0;
const nouvelleCle = () => ++compteurCle;

/** Horaires proposés par défaut : journée complète (3 taux), de 05h00 à 21h00 */
const HEURE_DEPART_DEFAUT = '05:00';
const HEURE_RETOUR_DEFAUT = '21:00';

function etapeVide(lieuDepart: string, date = aujourdhui()): Etape {
  return {
    cle: nouvelleCle(),
    lieuDepart,
    destination: '',
    lieuRetour: lieuDepart,
    retourAuto: true,
    departDate: date,
    departHeure: HEURE_DEPART_DEFAUT,
    retourDate: date,
    retourHeure: HEURE_RETOUR_DEFAUT,
    moyenTransport: 'voiture_service',
    immatriculation: '',
    montantAnnexes: '',
    objet: '',
  };
}

/** Apparence commune des champs, sans largeur (la largeur est choisie champ par champ) */
const bordure =
  'rounded-lg border border-slate-300 bg-white py-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100 disabled:bg-slate-100';
const champ = `w-full px-3 ${bordure}`;
/** Date à côté d'une heure : la date occupe la place restante et peut rétrécir */
const champDate = `min-w-0 flex-1 px-2 ${bordure}`;
/** Heure au quart d'heure : largeur fixe, juste assez pour « 23:45 » */
const champHeure = `w-[5.5rem] shrink-0 px-2 font-mono ${bordure}`;

function Libelle({ texte, requis, children, className = '' }: { texte: string; requis?: boolean; children: ReactNode; className?: string }) {
  return (
    // min-w-0 : une cellule de grille ne déborde jamais de sa colonne
    <label className={`block min-w-0 text-sm ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {texte} {requis && <span className="text-red-600">*</span>}
      </span>
      {children}
    </label>
  );
}

interface Props {
  referentiels: Referentiels;
  /** null = nouvel ordre ; sinon modification d'un brouillon */
  ordre: OrdreMission | null;
  onFermer: () => void;
  onEnregistre: (o: OrdreMission) => void;
}

export default function FormulaireOrdre({ referentiels, ordre, onFermer, onEnregistre }: Props) {
  const notifier = useNotifier();
  const client = useQueryClient();
  const dialogue = useRef<HTMLDialogElement>(null);

  const [dateOrdre, setDateOrdre] = useState(ordre?.dateOrdre ?? aujourdhui());
  const [zone, setZone] = useState<Zone>(ordre?.zone ?? 'interieur');
  const [pays, setPays] = useState(ordre?.pays ?? '');
  const [modeReglement, setModeReglement] = useState<ModeReglement>(ordre?.modeReglement ?? 'especes');
  const [objet, setObjet] = useState(ordre?.objet ?? 'Mission officielle de contrôle et d’audit');
  const [agent, setAgent] = useState<AgentChoisi | null>(
    ordre
      ? {
          id: ordre.fonctionnaire.id,
          nom: ordre.fonctionnaire.nom,
          prenom: ordre.fonctionnaire.prenom,
          ppr: ordre.fonctionnaire.ppr,
          gradeId: ordre.grade.id,
          gradeLibelle: ordre.grade.libelle,
          residence: ordre.fonctionnaire.residence,
          juridictionCode: ordre.juridiction.code,
        }
      : null,
  );
  const [etapes, setEtapes] = useState<Etape[]>(() =>
    ordre
      ? ordre.deplacements.map((d) => ({
          cle: nouvelleCle(),
          lieuDepart: d.lieuDepart,
          destination: d.destination,
          lieuRetour: d.lieuRetour,
          retourAuto: d.lieuRetour === d.lieuDepart,
          departDate: d.departLe.slice(0, 10),
          departHeure: d.departLe.slice(11, 16),
          retourDate: d.retourLe.slice(0, 10),
          retourHeure: d.retourLe.slice(11, 16),
          moyenTransport: d.moyenTransport,
          immatriculation: d.immatriculation ?? '',
          montantAnnexes: Number(d.montantAnnexes) ? d.montantAnnexes : '',
          objet: d.objet ?? '',
        }))
      : [etapeVide('Rabat (Cour des comptes)')],
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<null | 'brouillon' | 'definitif'>(null);

  useEffect(() => {
    dialogue.current?.showModal();
  }, []);

  // Lieu de départ par défaut = résidence de l'agent choisi
  function choisirAgent(a: AgentChoisi | null) {
    setAgent(a);
    if (a?.residence && !ordre) {
      setEtapes((es) => es.map((e, i) => (i === 0 && (!e.lieuDepart || e.lieuDepart.startsWith('Rabat (')) ? { ...e, lieuDepart: a.residence!, ...(e.retourAuto ? { lieuRetour: a.residence! } : {}) } : e)));
    }
  }

  const maj = (cle: number, champ: keyof Etape, valeur: string) =>
    setEtapes((es) =>
      es.map((e) => {
        if (e.cle !== cle) return e;
        // Aller-retour : le lieu de retour suit le lieu de départ tant qu'il n'a pas été changé
        if (champ === 'lieuDepart' && e.retourAuto) return { ...e, lieuDepart: valeur, lieuRetour: valeur };
        if (champ === 'lieuRetour') return { ...e, lieuRetour: valeur, retourAuto: valeur === e.lieuDepart };
        return { ...e, [champ]: valeur };
      }),
    );

  function ajouterEtape() {
    setEtapes((es) => {
      const derniere = es[es.length - 1];
      // Nouveau déplacement : le lendemain du retour précédent, 05h00 → 21h00 (pas de chevauchement),
      // au départ de là où le précédent s'est terminé
      const [a, m, j] = (derniere.retourDate || aujourdhui()).split('-').map(Number);
      const lendemain = new Date(Date.UTC(a, m - 1, j + 1)).toISOString().slice(0, 10);
      return [
        ...es,
        {
          ...etapeVide(derniere.lieuRetour || derniere.lieuDepart, lendemain),
          moyenTransport: derniere.moyenTransport,
          immatriculation: derniere.immatriculation,
        },
      ];
    });
  }

  const grade = referentiels.grades.find((g) => g.id === agent?.gradeId);
  const bareme = zone === 'interieur' ? grade?.interieur : grade?.etranger;

  const versApi = (e: Etape) => ({
    departLe: `${e.departDate}T${e.departHeure}`,
    retourLe: `${e.retourDate}T${e.retourHeure}`,
    montantAnnexes: e.montantAnnexes.trim() || '0',
  });

  // ── Calcul en direct (le serveur fait foi) ──
  const datesCompletes = etapes.every((e) => e.departDate && e.departHeure && e.retourDate && e.retourHeure);
  const demande = useDiffere(
    agent && datesCompletes ? JSON.stringify({ fonctionnaireId: agent.id, zone, etapes: etapes.map(versApi) }) : null,
    400,
  );
  const simulation = useQuery({
    queryKey: ['simulation', demande],
    queryFn: () => api.post<Simulation>('/ordres-mission/simulation', JSON.parse(demande!)),
    enabled: demande !== null,
    retry: false,
    staleTime: 60_000,
  });
  const calcul = simulation.data && !simulation.isError ? simulation.data : null;

  // L'ordre est daté du jour du premier départ ou d'avant (le serveur refuse aussi)
  const premierDepart = etapes.map((e) => e.departDate).filter(Boolean).sort()[0];
  const erreurDate = dateOrdre && premierDepart && dateOrdre > premierDepart
    ? `La date de l’ordre doit être le jour du départ ou avant : le premier départ est le ${dateFr(premierDepart)}.`
    : null;

  // ── Crédit annuel (année de la date de l'ordre) : le serveur refuse l'enregistrement au-delà ──
  const anneeOrdre = Number(dateOrdre.slice(0, 4));
  const { data: credit } = useDisponible(anneeOrdre, zone);
  const nomCredit = `indemnités ${zone === 'interieur' ? 'intérieures' : 'étrangères'} ${anneeOrdre}`;
  const manque = credit?.etat === 'ouvert' && calcul ? Number(calcul.totalNet) - Number(credit.disponible) : 0;
  const blocageCredit = !credit ? null
    : credit.etat === 'cloture' ? `L’exercice ${anneeOrdre} est clôturé : aucun ordre ne peut plus y être créé.`
    : credit.etat === 'non_ouvert' ? `Aucun crédit n’est ouvert pour l’exercice ${anneeOrdre}. L’ordre peut seulement être enregistré comme brouillon.`
    : manque > 0 ? `Crédit insuffisant (${nomCredit}) : il reste ${dirhams(credit.disponible!)} DH, il manque ${dirhams(manque.toFixed(2))} DH. L’ordre peut seulement être enregistré comme brouillon.`
    : null;

  const enregistrement = useMutation({
    mutationFn: (definitif: boolean) => {
      const corps = {
        fonctionnaireId: agent!.id,
        dateOrdre,
        zone,
        paysDestination: zone === 'etranger' ? pays.trim() || null : null,
        objet,
        modeReglement,
        etapes: etapes.map((e) => ({
          ...versApi(e),
          lieuDepart: e.lieuDepart,
          destination: e.destination,
          lieuRetour: e.lieuRetour,
          moyenTransport: e.moyenTransport,
          immatriculation: e.immatriculation,
          objet: e.objet,
        })),
      };
      if (ordre) return api.put<OrdreMission>(`/ordres-mission/${ordre.uid}${definitif ? '/enregistrer' : ''}`, corps);
      return api.post<OrdreMission>(`/ordres-mission${definitif ? '/enregistrer' : ''}`, corps);
    },
    onSuccess: (o, definitif) => {
      client.invalidateQueries({ queryKey: ['ordres'] });
      client.invalidateQueries({ queryKey: [CLE_CREDITS] });
      client.setQueryData(['ordre', o.uid], o);
      notifier('succes', definitif ? `Ordre n° ${o.numero} enregistré et verrouillé.` : 'Brouillon enregistré.');
      setConfirmation(null);
      dialogue.current?.close();
      onEnregistre(o);
      onFermer();
    },
    onError: (e: Error) => {
      setErreur(e instanceof ErreurApi ? e.message : 'Enregistrement impossible.');
      setConfirmation(null);
    },
  });

  /** Vérifie le formulaire puis ouvre la boîte de confirmation. */
  function verifier(form: HTMLFormElement, definitif: boolean) {
    setErreur(null);
    if (!agent) return setErreur('Choisissez le fonctionnaire / magistrat concerné.');
    if (zone === 'etranger' && !pays.trim()) return setErreur('Indiquez le pays de destination.');
    if (erreurDate) return setErreur(erreurDate);
    if (!form.reportValidity()) return;
    if (simulation.isError) return setErreur(simulation.error.message);
    if (blocageCredit && (definitif || credit?.etat === 'cloture')) return setErreur(blocageCredit);
    setConfirmation(definitif ? 'definitif' : 'brouillon');
  }

  const formulaire = useRef<HTMLFormElement>(null);

  return (
    <>
      <dialog
        ref={dialogue}
        onCancel={(e) => {
          e.preventDefault();
          if (!enregistrement.isPending) onFermer();
        }}
        className="m-auto h-[calc(100dvh-2rem)] w-[calc(100%-1rem)] max-w-5xl overflow-hidden rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/50 sm:w-[calc(100%-2rem)]"
      >
        <form
          ref={formulaire}
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            verifier(e.currentTarget, false);
          }}
          className="flex h-full flex-col"
        >
          <header className="flex items-start justify-between gap-3 bg-cdc-800 px-5 py-4 text-white">
            <div>
              <h2 className="text-lg font-semibold">{ordre ? 'Modifier le brouillon' : 'Nouvel ordre de mission'}</h2>
              <p className="text-xs text-cdc-100">Un ordre peut contenir plusieurs déplacements (étapes), réunis dans le même état des sommes dues.</p>
            </div>
            <button type="button" onClick={onFermer} className="rounded p-1 hover:bg-cdc-700" aria-label="Fermer">
              <X className="h-5 w-5" />
            </button>
          </header>

          <div className="flex-1 space-y-5 overflow-y-auto bg-slate-50 px-4 py-5 sm:px-6">
            {erreur && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {erreur}
              </div>
            )}

            {/* 1. Cadre général */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold tracking-wide text-slate-800 uppercase">
                <Layers className="h-4 w-4 text-cdc-600" /> 1. Cadre général de l’ordre de mission
              </h3>
              <div className="grid gap-4 md:grid-cols-3">
                <Libelle texte="Date de l’ordre de mission" requis>
                  <input type="date" required max={premierDepart} aria-invalid={erreurDate !== null} value={dateOrdre} onChange={(e) => setDateOrdre(e.target.value)}
                    className={`${champ} ${erreurDate ? 'border-red-400! bg-red-50!' : ''}`} />
                  {erreurDate && <span role="alert" className="mt-1 block text-xs text-red-600">{erreurDate}</span>}
                </Libelle>
                <div>
                  <span className="mb-1 block text-xs font-medium text-slate-600">Zone géographique</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['interieur', 'etranger'] as const).map((z) => (
                      <button key={z} type="button" onClick={() => setZone(z)} aria-pressed={zone === z}
                        className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium ${zone === z ? 'border-cdc-700 bg-cdc-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                        {z === 'interieur' ? <MapPin className="h-4 w-4" /> : <Globe2 className="h-4 w-4" />}
                        {z === 'interieur' ? 'Intérieur' : 'Étranger'}
                      </button>
                    ))}
                  </div>
                </div>
                <Libelle texte="Mode de règlement" requis>
                  <select className={champ} value={modeReglement} onChange={(e) => setModeReglement(e.target.value as ModeReglement)}>
                    {Object.entries(LIBELLE_REGLEMENT).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Libelle>
              </div>

              {zone === 'etranger' && (
                <Libelle texte="Pays de destination" requis>
                  {/* Texte libre ; la liste ne fait que proposer des noms déjà connus */}
                  <input className={champ} required minLength={2} maxLength={100} list="liste-pays" value={pays}
                    onChange={(e) => setPays(e.target.value)} placeholder="ex : France, Sénégal, Mauritanie…" autoComplete="off" />
                  <datalist id="liste-pays">
                    {referentiels.pays.map((p) => <option key={p.id} value={p.nom} />)}
                  </datalist>
                </Libelle>
              )}

              <div>
                <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <UserRound className="h-3.5 w-3.5" /> Fonctionnaire / magistrat désigné <span className="text-red-600">*</span>
                </span>
                <ChoixFonctionnaire valeur={agent} onChoisir={choisirAgent} />
                {agent && (
                  <p className="mt-2 rounded-lg border border-or-400/40 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Barème {zone === 'interieur' ? 'intérieur' : 'étranger'} : <strong>{libelleBareme(bareme ?? null)}</strong>
                    {bareme?.mode === 'par_taux' ? ' (3 taux max par jour)' : zone === 'etranger' ? ' (jour de retour compris)' : ' (jours ayant au moins 1 taux)'}
                  </p>
                )}
              </div>

              <Libelle texte="Objet général de la mission" requis>
                <textarea className={champ} required minLength={3} maxLength={2000} rows={2} value={objet} onChange={(e) => setObjet(e.target.value)} />
              </Libelle>
            </section>

            {/* 2. Déplacements */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold tracking-wide text-slate-800 uppercase">
                  <MapPin className="h-4 w-4 text-cdc-600" /> 2. Déplacements inclus ({etapes.length})
                </h3>
                <button type="button" onClick={ajouterEtape} disabled={etapes.length >= 20}
                  className="flex items-center gap-1.5 rounded-lg bg-cdc-700 px-3 py-2 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-50">
                  <Plus className="h-4 w-4" /> Ajouter une étape
                </button>
              </div>

              {etapes.map((e, i) => {
                const r = calcul?.etapes[i];
                return (
                  <article key={e.cle} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cdc-800 text-xs font-bold text-white">{i + 1}</span>
                      <p className="flex min-w-0 flex-1 items-center gap-1 truncate text-sm font-semibold text-slate-800">
                        {e.lieuDepart || '…'} <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" /> {e.destination || '…'}
                        {e.lieuRetour && e.lieuRetour !== e.lieuDepart ? (
                          <><ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" /> {e.lieuRetour}</>
                        ) : (
                          <span className="font-normal text-slate-500">et retour</span>
                        )}
                      </p>
                      {r && (
                        <span className="rounded-md border border-cdc-100 bg-cdc-50 px-2 py-0.5 font-mono text-xs font-semibold text-cdc-700">
                          {dirhams(r.total)} DH ({calcul.modeCalcul === 'par_taux' ? `${r.nbTaux} taux` : `${r.nbJours} j`})
                        </span>
                      )}
                      <button type="button" title="Dupliquer l’étape" aria-label={`Dupliquer l’étape ${i + 1}`}
                        onClick={() => setEtapes((es) => [...es.slice(0, i + 1), { ...e, cle: nouvelleCle() }, ...es.slice(i + 1)])}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Copy className="h-4 w-4" /></button>
                      {etapes.length > 1 && (
                        <button type="button" title="Retirer l’étape" aria-label={`Retirer l’étape ${i + 1}`}
                          onClick={() => setEtapes((es) => es.filter((x) => x.cle !== e.cle))}
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Libelle texte="Lieu de départ" requis>
                        <input className={champ} required minLength={2} maxLength={120} value={e.lieuDepart} onChange={(ev) => maj(e.cle, 'lieuDepart', ev.target.value)} />
                      </Libelle>
                      <Libelle texte="Destination / étape" requis>
                        <input className={champ} required minLength={2} maxLength={120} value={e.destination} onChange={(ev) => maj(e.cle, 'destination', ev.target.value)} placeholder="ex : Tanger" />
                      </Libelle>
                      <Libelle texte="Lieu de retour" requis>
                        <input className={champ} required minLength={2} maxLength={120} value={e.lieuRetour} onChange={(ev) => maj(e.cle, 'lieuRetour', ev.target.value)}
                          title="Par défaut le lieu de départ (aller-retour)" />
                      </Libelle>
                      <Libelle texte="Moyen de transport" requis>
                        <select className={champ} value={e.moyenTransport} onChange={(ev) => maj(e.cle, 'moyenTransport', ev.target.value)}>
                          {Object.entries(LIBELLE_TRANSPORT).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </Libelle>
                      <Libelle texte="Départ (date et heure)" requis className="lg:col-span-2">
                        <div className="flex gap-1.5">
                          <input type="date" required className={champDate} value={e.departDate} onChange={(ev) => maj(e.cle, 'departDate', ev.target.value)} aria-label="Date de départ" />
                          <select className={champHeure} value={e.departHeure} onChange={(ev) => maj(e.cle, 'departHeure', ev.target.value)} aria-label="Heure de départ">
                            {HEURES.map((h) => <option key={h}>{h}</option>)}
                          </select>
                        </div>
                      </Libelle>
                      <Libelle texte="Retour (date et heure)" requis className="lg:col-span-2">
                        <div className="flex gap-1.5">
                          <input type="date" required min={e.departDate} className={champDate} value={e.retourDate} onChange={(ev) => maj(e.cle, 'retourDate', ev.target.value)} aria-label="Date de retour" />
                          <select className={champHeure} value={e.retourHeure} onChange={(ev) => maj(e.cle, 'retourHeure', ev.target.value)} aria-label="Heure de retour">
                            {HEURES.map((h) => <option key={h}>{h}</option>)}
                          </select>
                        </div>
                      </Libelle>
                      <Libelle texte="Immatriculation (facultatif)">
                        <input className={champ} maxLength={30} value={e.immatriculation} onChange={(ev) => maj(e.cle, 'immatriculation', ev.target.value)} placeholder="ex : 148920-M-01" />
                      </Libelle>
                      <Libelle texte="Frais annexes (péage, billets) DH">
                        <input className={`${champ} font-mono`} inputMode="decimal" pattern="\d{1,7}([.,]\d{1,2})?" title="Montant en DH, ex : 120 ou 120.50"
                          value={e.montantAnnexes} onChange={(ev) => maj(e.cle, 'montantAnnexes', ev.target.value.replace(',', '.'))} placeholder="0" />
                      </Libelle>
                      <Libelle texte="Objet de cette étape (facultatif)" className="lg:col-span-2">
                        <input className={champ} maxLength={255} value={e.objet} onChange={(ev) => maj(e.cle, 'objet', ev.target.value)} placeholder="ex : Contrôle sur place" />
                      </Libelle>
                    </div>
                  </article>
                );
              })}
            </section>

            {/* Total */}
            <section className="rounded-xl bg-cdc-900 p-5 text-white" aria-live="polite">
              <p className="text-xs font-bold tracking-wide text-cdc-100 uppercase">
                Total consolidé de l’ordre ({etapes.length} déplacement{etapes.length > 1 ? 's' : ''})
              </p>
              {!agent ? (
                <p className="mt-2 text-sm text-cdc-100">Choisissez un agent pour voir le calcul.</p>
              ) : simulation.isError ? (
                <p className="mt-2 flex items-start gap-2 text-sm text-amber-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {simulation.error.message}</p>
              ) : !calcul ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-cdc-100"><LoaderCircle className="h-4 w-4 animate-spin" /> Calcul…</p>
              ) : (
                <div className="mt-2 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <p className="font-mono text-4xl font-bold text-or-400">{dirhams(calcul.totalNet)} <span className="text-lg text-white">DH</span></p>
                    <p className="mt-1 text-sm text-cdc-100">
                      {calcul.modeCalcul === 'par_taux'
                        ? `${calcul.nbTaux} taux × ${dirhams(calcul.montantUnitaire)} DH`
                        : `${calcul.nbJours} jour${calcul.nbJours > 1 ? 's' : ''} × ${dirhams(calcul.montantUnitaire)} DH`}
                      {simulation.isFetching && ' • mise à jour…'}
                    </p>
                  </div>
                  <dl className="text-right text-sm">
                    <div>Indemnités de séjour : <strong>{dirhams(calcul.totalSejour)} DH</strong></div>
                    <div>Frais annexes : <strong>{dirhams(calcul.totalAnnexes)} DH</strong></div>
                  </dl>
                </div>
              )}
              {blocageCredit ? (
                <p role="status" className="mt-3 flex items-start gap-2 rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {blocageCredit}</p>
              ) : credit?.etat === 'ouvert' && (
                <p className="mt-3 text-sm text-cdc-100">Crédit disponible ({nomCredit}) : <strong className="text-white">{dirhams(credit.disponible!)} DH</strong></p>
              )}
            </section>
          </div>

          <footer className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-white px-5 py-3 sm:flex-row sm:justify-between">
            <button type="button" onClick={onFermer} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
              Fermer
            </button>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="submit" className="flex items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900">
                <Save className="h-4 w-4" /> Enregistrer comme brouillon
              </button>
              <button type="button"
                onClick={() => formulaire.current && verifier(formulaire.current, true)}
                className="flex items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800">
                <FileLock2 className="h-4 w-4" /> Enregistrer définitivement (verrouiller)
              </button>
            </div>
          </footer>
        </form>
      </dialog>

      <BoiteConfirmation
        ouvert={confirmation !== null}
        titre={confirmation === 'definitif' ? 'Enregistrer définitivement ?' : 'Enregistrer le brouillon ?'}
        message={
          <>
            <strong>{agent?.nom} {agent?.prenom}</strong> — {etapes.length} déplacement{etapes.length > 1 ? 's' : ''}
            {calcul && <> — <strong>{dirhams(calcul.totalNet)} DH</strong></>}
            {confirmation === 'definitif' && (
              <span className="mt-2 flex items-start gap-1.5 text-amber-700">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" />
                L’ordre recevra son numéro et ne pourra plus être modifié. Pour le corriger, il faudra le supprimer avec un motif.
              </span>
            )}
          </>
        }
        libelleConfirmer={confirmation === 'definitif' ? 'Enregistrer et verrouiller' : 'Enregistrer le brouillon'}
        onConfirmer={() => enregistrement.mutateAsync(confirmation === 'definitif').then(() => undefined, () => undefined)}
        onAnnuler={() => setConfirmation(null)}
      />
    </>
  );
}
