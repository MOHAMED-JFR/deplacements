import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Copy, KeyRound, LoaderCircle, Lock, LockOpen, Pencil, Power, ShieldCheck, UserPlus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { api } from '../../api';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import Fenetre from '../../composants/Fenetre';
import { ListeRegles, reglesMotDePasse } from '../../composants/FormulaireMotDePasse';
import { useNotifier } from '../../composants/Notifications';
import { horodatageFr } from '../../format';
import { useReferentiels } from '../../referentiels';
import ChoixFonctionnaire, { type AgentChoisi } from '../ordres/ChoixFonctionnaire';

type Role = 'admin' | 'responsable_admin' | 'responsable';

interface Compte {
  id: number;
  identifiant: string;
  nomComplet: string;
  actif: boolean;
  doitChangerMotDePasse: boolean;
  derniereConnexionLe: string | null;
  bloqueJusqua: string | null;
  role: { code: Role; libelle: string };
  juridiction: { id: number; code: string; nom: string } | null;
  /** Noms des chambres / sections autorisées (responsable) ; vide = pas de limite par chambre */
  servicesNoms: string[];
  fonctionnaire: { id: number; nom: string; prenom: string; ppr: string } | null;
  permissionsSupplementaires: string[];
}

interface Droits {
  permissions: { code: string; libelle: string; accordable: boolean }[];
  roles: { code: Role; libelle: string; permissions: string[] }[];
}

const BADGE_ROLE: Record<Role, string> = {
  admin: 'bg-amber-100 text-amber-800 border-amber-300',
  responsable_admin: 'bg-cdc-50 text-cdc-700 border-cdc-100',
  responsable: 'bg-sky-50 text-sky-800 border-sky-200',
};

/** Au-delà de ce nombre de comptes, la liste est découpée en pages */
const COMPTES_PAR_PAGE = 10;

const champ = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100';

/** Mot de passe provisoire lisible, ex : "Rabat-7K4m-Q9tz-2026" (à transmettre à l'utilisateur) */
function genererProvisoire() {
  const car = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bloc = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (o) => car[o % car.length]).join('');
  return `Cdc-${bloc()}-${bloc()}-${new Date().getFullYear()}`;
}

/** « CRC de Casablanca-Settat — Première Chambre », « Toutes les juridictions — Première Chambre »… */
function libellePerimetre(c: Compte) {
  if (c.role.code !== 'responsable') return 'Toutes les juridictions';
  const ou = c.juridiction?.nom ?? 'Toutes les juridictions';
  if (!c.servicesNoms.length) return c.juridiction ? `${ou} — toute la juridiction` : ou;
  return `${ou} — ${c.servicesNoms.join(', ')}`;
}

/** Noms de chambres / sections sans doublon (majuscules et accents ignorés), triés */
function nomsUniques(noms: string[]) {
  const vus: string[] = [];
  for (const n of noms) if (!vus.some((v) => v.localeCompare(n, 'fr', { sensitivity: 'base' }) === 0)) vus.push(n);
  return vus.sort((a, b) => a.localeCompare(b, 'fr'));
}

export default function SectionComptes() {
  const client = useQueryClient();
  const notifier = useNotifier();
  const [edition, setEdition] = useState<Compte | 'nouveau' | null>(null);
  const [reinitialiser, setReinitialiser] = useState<Compte | null>(null);
  const [activation, setActivation] = useState<Compte | null>(null);
  const [deblocage, setDeblocage] = useState<Compte | null>(null);
  const [page, setPage] = useState(1);
  const haut = useRef<HTMLElement>(null);

  const { data: comptes, isPending, isError, error } = useQuery({
    queryKey: ['parametres', 'comptes'],
    queryFn: () => api.get<Compte[]>('/parametres/comptes'),
  });
  const { data: droits } = useQuery({
    queryKey: ['parametres', 'droits'],
    queryFn: () => api.get<Droits>('/parametres/droits'),
    staleTime: Infinity,
  });

  const basculer = useMutation({
    mutationFn: (c: Compte) => api.post<Compte>(`/parametres/comptes/${c.id}/activation`, { actif: !c.actif }),
    onSuccess: (c) => {
      client.invalidateQueries({ queryKey: ['parametres', 'comptes'] });
      notifier('succes', c.actif ? `Compte ${c.identifiant} réactivé.` : `Compte ${c.identifiant} désactivé : ses sessions sont fermées.`);
      setActivation(null);
    },
    onError: (e: Error) => {
      notifier('erreur', e.message);
      setActivation(null);
    },
  });

  const debloquer = useMutation({
    mutationFn: (c: Compte) => api.post<Compte>(`/parametres/comptes/${c.id}/deblocage`),
    onSuccess: (c) => {
      client.invalidateQueries({ queryKey: ['parametres', 'comptes'] });
      notifier('succes', `Compte ${c.identifiant} débloqué : la personne peut se reconnecter.`);
      setDeblocage(null);
    },
    onError: (e: Error) => {
      notifier('erreur', e.message);
      setDeblocage(null);
    },
  });
  const estBloque = (c: Compte) => Boolean(c.bloqueJusqua && new Date(c.bloqueJusqua) > new Date());

  const libellePermission = (code: string) => droits?.permissions.find((p) => p.code === code)?.libelle ?? code;

  // Pagination : seulement au-delà de 10 comptes. La page reste valide si des comptes disparaissent de la liste.
  const total = comptes?.length ?? 0;
  const nbPages = Math.max(1, Math.ceil(total / COMPTES_PAR_PAGE));
  const pageCourante = Math.min(page, nbPages);
  const debut = (pageCourante - 1) * COMPTES_PAR_PAGE;
  const comptesAffiches = comptes?.slice(debut, debut + COMPTES_PAR_PAGE) ?? [];
  function allerA(p: number) {
    setPage(p);
    haut.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <section ref={haut} className="scroll-mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-slate-900"><ShieldCheck className="h-5 w-5 text-cdc-600" /> Comptes utilisateurs & droits</h2>
          <p className="mt-1 text-sm text-slate-500">
            Un seul administrateur national. Les autres comptes reçoivent un rôle, et si besoin des droits en plus (ex : régisseur → « Marquer réglé »).
          </p>
        </div>
        <button type="button" onClick={() => setEdition('nouveau')} disabled={!droits}
          className="flex items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-50">
          <UserPlus className="h-4 w-4" /> Créer un compte
        </button>
      </header>

      {isPending ? (
        <div className="flex justify-center py-10 text-cdc-700"><LoaderCircle className="h-6 w-6 animate-spin" /></div>
      ) : isError ? (
        <p className="p-6 text-sm text-red-700">{error.message}</p>
      ) : (
        <>
        <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 md:grid-cols-2">
          {comptesAffiches.map((c) => {
            const admin = c.role.code === 'admin';
            return (
              <article key={c.id} className={`flex min-w-0 flex-col rounded-xl border p-4 ${admin ? 'border-or-400 bg-amber-50/40' : c.actif ? 'border-slate-200' : 'border-slate-200 bg-slate-50 opacity-75'}`}>
                <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between">
                  <div className="min-w-0 max-w-full">
                    <p className="font-semibold break-words text-slate-900">{c.nomComplet}</p>
                    <p className="font-mono text-xs break-all text-slate-500">{c.identifiant}</p>
                  </div>
                  <span className={`max-w-full rounded-md border px-2 py-0.5 text-[11px] font-bold sm:shrink-0 ${BADGE_ROLE[c.role.code]}`}>{c.role.libelle}</span>
                </div>

                <dl className="mt-3 space-y-1 text-xs text-slate-600">
                  <div><dt className="inline text-slate-400">Périmètre : </dt><dd className="inline">{libellePerimetre(c)}</dd></div>
                  {c.fonctionnaire && <div><dt className="inline text-slate-400">Agent lié : </dt><dd className="inline">{c.fonctionnaire.nom} {c.fonctionnaire.prenom} (PPR {c.fonctionnaire.ppr})</dd></div>}
                  <div><dt className="inline text-slate-400">Dernière connexion : </dt><dd className="inline">{c.derniereConnexionLe ? horodatageFr(c.derniereConnexionLe) : 'jamais'}</dd></div>
                </dl>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {!c.actif && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">Désactivé</span>}
                  {c.doitChangerMotDePasse && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Mot de passe provisoire</span>}
                  {estBloque(c) && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                      Bloqué (échecs) jusqu’à {new Date(c.bloqueJusqua!).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                  {c.permissionsSupplementaires.map((p) => (
                    <span key={p} title={libellePermission(p)} className="rounded-full border border-cdc-100 bg-cdc-50 px-2 py-0.5 text-[11px] font-medium text-cdc-700">+ {libellePermission(p)}</span>
                  ))}
                </div>

                <div className="mt-auto flex flex-wrap gap-1 pt-3 sm:justify-end">
                  {admin ? (
                    <span className="flex items-start gap-1 text-xs text-amber-800"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Compte racine protégé — mot de passe via « Mot de passe » en haut</span>
                  ) : (
                    <>
                      <button type="button" onClick={() => setEdition(c)} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /> Modifier</button>
                      <button type="button" onClick={() => setReinitialiser(c)} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"><KeyRound className="h-3.5 w-3.5" /> Réinitialiser le mot de passe</button>
                      {estBloque(c) && (
                        <button type="button" onClick={() => setDeblocage(c)} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-cdc-700 hover:bg-cdc-50">
                          <LockOpen className="h-3.5 w-3.5" /> Débloquer
                        </button>
                      )}
                      <button type="button" onClick={() => setActivation(c)}
                        className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs ${c.actif ? 'text-red-600 hover:bg-red-50' : 'text-cdc-700 hover:bg-cdc-50'}`}>
                        <Power className="h-3.5 w-3.5" /> {c.actif ? 'Désactiver' : 'Réactiver'}
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        {total > COMPTES_PAR_PAGE && (
          <nav className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600 sm:flex-row sm:px-5" aria-label="Pagination des comptes">
            <span>Comptes {debut + 1}–{Math.min(debut + COMPTES_PAR_PAGE, total)} sur {total}</span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={pageCourante <= 1} onClick={() => allerA(pageCourante - 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Précédent</button>
              <span>Page {pageCourante} / {nbPages}</span>
              <button type="button" disabled={pageCourante >= nbPages} onClick={() => allerA(pageCourante + 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Suivant <ChevronRight className="h-4 w-4" /></button>
            </div>
          </nav>
        )}
        </>
      )}

      {edition && droits && (
        <FenetreCompte compte={edition === 'nouveau' ? null : edition} droits={droits} onFermer={() => setEdition(null)} />
      )}
      {reinitialiser && <FenetreReinitialisation compte={reinitialiser} onFermer={() => setReinitialiser(null)} />}

      <BoiteConfirmation
        ouvert={activation !== null}
        danger={activation?.actif}
        titre={activation?.actif ? 'Désactiver ce compte ?' : 'Réactiver ce compte ?'}
        message={
          activation && (activation.actif
            ? <><strong>{activation.nomComplet}</strong> ({activation.identifiant}) ne pourra plus se connecter et ses sessions ouvertes seront fermées. Son historique est conservé.</>
            : <><strong>{activation.nomComplet}</strong> ({activation.identifiant}) pourra de nouveau se connecter.</>)
        }
        libelleConfirmer={activation?.actif ? 'Désactiver' : 'Réactiver'}
        onConfirmer={() => (activation ? basculer.mutateAsync(activation).then(() => undefined, () => undefined) : undefined)}
        onAnnuler={() => setActivation(null)}
      />

      <BoiteConfirmation
        ouvert={deblocage !== null}
        titre="Débloquer ce compte ?"
        message={deblocage && <><strong>{deblocage.nomComplet}</strong> ({deblocage.identifiant}) pourra se reconnecter tout de suite avec son mot de passe actuel. Le déblocage est inscrit au journal.</>}
        libelleConfirmer="Débloquer"
        onConfirmer={() => (deblocage ? debloquer.mutateAsync(deblocage).then(() => undefined, () => undefined) : undefined)}
        onAnnuler={() => setDeblocage(null)}
      />
    </section>
  );
}

function FenetreCompte({ compte, droits, onFermer }: { compte: Compte | null; droits: Droits; onFermer: () => void }) {
  const client = useQueryClient();
  const notifier = useNotifier();
  const { data: referentiels } = useReferentiels();
  const [identifiant, setIdentifiant] = useState(compte?.identifiant ?? '');
  const [nomComplet, setNomComplet] = useState(compte?.nomComplet ?? '');
  const [role, setRole] = useState<'responsable_admin' | 'responsable'>(compte?.role.code === 'responsable' ? 'responsable' : 'responsable_admin');
  const [juridictionId, setJuridictionId] = useState(compte?.juridiction ? String(compte.juridiction.id) : '');
  const [servicesNoms, setServicesNoms] = useState<string[]>(compte?.servicesNoms ?? []);
  // Noms proposés : ceux de la juridiction choisie, ou de toutes les juridictions
  const nomsProposes = nomsUniques(
    (referentiels?.services ?? []).filter((s) => !juridictionId || String(s.juridictionId) === juridictionId).map((s) => s.nom),
  );
  const coche = (nom: string) => servicesNoms.some((n) => n.localeCompare(nom, 'fr', { sensitivity: 'base' }) === 0);
  const [agent, setAgent] = useState<AgentChoisi | null>(
    compte?.fonctionnaire
      ? { id: compte.fonctionnaire.id, nom: compte.fonctionnaire.nom, prenom: compte.fonctionnaire.prenom, ppr: compte.fonctionnaire.ppr, gradeId: 0, gradeLibelle: '', residence: null, juridictionCode: '' }
      : null,
  );
  const [extras, setExtras] = useState<string[]>(compte?.permissionsSupplementaires ?? []);
  const [motDePasse, setMotDePasse] = useState(genererProvisoire);
  const [confirmer, setConfirmer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const parDefaut = droits.roles.find((r) => r.code === role)?.permissions ?? [];

  const enregistrement = useMutation({
    mutationFn: () => {
      const corps = {
        nomComplet,
        role,
        juridictionId: juridictionId ? Number(juridictionId) : null,
        servicesNoms: role === 'responsable' ? servicesNoms : [],
        fonctionnaireId: agent?.id ?? null,
        permissionsSupplementaires: extras.filter((p) => !parDefaut.includes(p)),
      };
      return compte
        ? api.put<Compte>(`/parametres/comptes/${compte.id}`, corps)
        : api.post<Compte>('/parametres/comptes', { ...corps, identifiant, motDePasse });
    },
    onSuccess: (c) => {
      client.invalidateQueries({ queryKey: ['parametres', 'comptes'] });
      notifier('succes', compte ? `Compte ${c.identifiant} modifié.` : `Compte ${c.identifiant} créé. Transmettez-lui son mot de passe provisoire.`);
      onFermer();
    },
    onError: (e: Error) => {
      setErreur(e.message);
      setConfirmer(false);
    },
  });

  function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur(null);
    if (!compte && !reglesMotDePasse(motDePasse, identifiant).every((r) => r.ok)) return setErreur('Le mot de passe provisoire ne respecte pas les règles.');
    setConfirmer(true);
  }

  return (
    <Fenetre titre={compte ? `Modifier le compte ${compte.identifiant}` : 'Créer un compte'} onFermer={onFermer} large>
      <form onSubmit={soumettre} className="space-y-4">
        {erreur && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</div>}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-600">Identifiant <span className="text-red-600">*</span></span>
            <input className={`${champ} font-mono`} required disabled={compte !== null} value={identifiant} maxLength={60}
              pattern="[a-z0-9][a-z0-9._\-]{2,59}" title="Minuscules, chiffres, point, tiret (ex : r.tazi)"
              onChange={(e) => setIdentifiant(e.target.value.toLowerCase().replace(/\s/g, ''))} placeholder="ex : r.tazi" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-600">Nom et prénom <span className="text-red-600">*</span></span>
            <input className={champ} required minLength={3} maxLength={160} value={nomComplet} onChange={(e) => setNomComplet(e.target.value)} placeholder="ex : M. Reda TAZI" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-600">Rôle <span className="text-red-600">*</span></span>
            <select className={champ} value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
              <option value="responsable_admin">Responsable administratif (accès général)</option>
              <option value="responsable">Responsable régional / accès limité</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-600">Juridiction</span>
            <select className={champ} value={juridictionId} onChange={(e) => { setJuridictionId(e.target.value); setServicesNoms([]); }}>
              <option value="">Aucune (accès à toutes)</option>
              {referentiels?.juridictions.map((j) => <option key={j.id} value={j.id}>{j.nom}</option>)}
            </select>
            <span className="mt-1 block text-xs text-slate-500">
              {role === 'responsable'
                ? juridictionId ? 'Ce compte ne verra que cette juridiction.' : 'Ce compte verra toutes les juridictions (en lecture, selon ses droits).'
                : 'Le responsable administratif voit toutes les juridictions.'}
            </span>
          </label>
        </div>

        {role === 'responsable' && (
          <fieldset className="rounded-xl border border-slate-200 p-3">
            <legend className="px-1 text-xs font-semibold text-slate-700">Chambres / sections / groupes (facultatif)</legend>
            {nomsProposes.length === 0 ? (
              <p className="text-sm text-slate-500">Aucune chambre ou section enregistrée{juridictionId ? ' dans cette juridiction' : ''} : elles sont créées avec les fiches des agents.</p>
            ) : (
              <>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {nomsProposes.map((nom) => (
                    <li key={nom}>
                      <label className="flex items-start gap-2 text-sm text-slate-800">
                        <input type="checkbox" className="mt-0.5 accent-cdc-700" checked={coche(nom)}
                          onChange={(e) => setServicesNoms((x) => (e.target.checked ? [...x, nom] : x.filter((n) => n.localeCompare(nom, 'fr', { sensitivity: 'base' }) !== 0)))} />
                        <span>{nom}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-slate-500">
                  {servicesNoms.length === 0
                    ? `Aucune case cochée : le compte voit ${juridictionId ? 'toute la juridiction' : 'toutes les chambres et sections'}.`
                    : `Le compte ne verra que les agents, les ordres et la situation des chambres / sections cochées${juridictionId ? '' : ', dans toutes les juridictions'}.`}
                </p>
              </>
            )}
          </fieldset>
        )}

        <div>
          <span className="mb-1 block text-xs font-medium text-slate-600">Agent lié au compte (facultatif)</span>
          <ChoixFonctionnaire valeur={agent} onChoisir={setAgent} />
        </div>

        <fieldset className="rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold text-slate-700">Droits</legend>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {droits.permissions.filter((p) => p.accordable).map((p) => {
              const inclus = parDefaut.includes(p.code);
              return (
                <li key={p.code}>
                  <label className={`flex items-start gap-2 text-sm ${inclus ? 'text-slate-500' : 'text-slate-800'}`}>
                    <input type="checkbox" className="mt-0.5 accent-cdc-700" checked={inclus || extras.includes(p.code)} disabled={inclus}
                      onChange={(e) => setExtras((x) => (e.target.checked ? [...x, p.code] : x.filter((c) => c !== p.code)))} />
                    <span>{p.libelle}{inclus && <span className="text-xs"> (inclus dans le rôle)</span>}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Barème, comptes et journal d’audit restent réservés à l’administrateur national.</p>
        </fieldset>

        {!compte && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-medium text-amber-900">Mot de passe provisoire (à transmettre ; il devra être changé à la première connexion)</span>
              <div className="flex gap-2">
                <input className={`${champ} font-mono`} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} maxLength={200} />
                <button type="button" onClick={() => setMotDePasse(genererProvisoire())} className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 text-xs">Générer</button>
              </div>
            </label>
            <div className="mt-2"><ListeRegles mdp={motDePasse} identifiant={identifiant || '\u0000'} /></div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFermer} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Annuler</button>
          <button type="submit" className="rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800">{compte ? 'Enregistrer' : 'Créer le compte'}</button>
        </div>
      </form>

      <BoiteConfirmation
        ouvert={confirmer}
        titre={compte ? 'Enregistrer les modifications ?' : 'Créer ce compte ?'}
        message={<><strong>{nomComplet}</strong> ({identifiant}) — {role === 'responsable' ? `Responsable régional${servicesNoms.length ? `, limité à : ${servicesNoms.join(', ')}` : ''}${juridictionId ? '' : ' (toutes les juridictions)'}` : 'Responsable administratif'}{extras.filter((p) => !parDefaut.includes(p)).length > 0 && `, avec ${extras.filter((p) => !parDefaut.includes(p)).length} droit(s) en plus`}.</>}
        libelleConfirmer={compte ? 'Enregistrer' : 'Créer'}
        onConfirmer={() => enregistrement.mutateAsync().then(() => undefined, () => undefined)}
        onAnnuler={() => setConfirmer(false)}
      />
    </Fenetre>
  );
}

function FenetreReinitialisation({ compte, onFermer }: { compte: Compte; onFermer: () => void }) {
  const client = useQueryClient();
  const notifier = useNotifier();
  const [motDePasse, setMotDePasse] = useState(genererProvisoire);
  const [fait, setFait] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const reinit = useMutation({
    mutationFn: () => api.post(`/parametres/comptes/${compte.id}/mot-de-passe`, { motDePasse }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['parametres', 'comptes'] });
      setFait(true);
    },
    onError: (e: Error) => setErreur(e.message),
  });

  return (
    <Fenetre titre={`Réinitialiser le mot de passe — ${compte.identifiant}`} onFermer={onFermer}>
      {fait ? (
        <div className="space-y-3 text-sm">
          <p className="text-slate-700">Mot de passe provisoire de <strong>{compte.nomComplet}</strong> :</p>
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono">
            <span className="flex-1 select-all">{motDePasse}</span>
            <button type="button" aria-label="Copier" onClick={() => navigator.clipboard?.writeText(motDePasse).then(() => notifier('succes', 'Copié.'))} className="text-slate-500 hover:text-slate-800">
              <Copy className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500">Transmettez-le de façon sûre. Il ne sera plus affiché. L’utilisateur devra le changer à sa prochaine connexion ; ses sessions ouvertes sont fermées.</p>
          <div className="flex justify-end"><button type="button" onClick={onFermer} className="rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white">Terminé</button></div>
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          {erreur && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">{erreur}</div>}
          <p className="text-slate-600">Un nouveau mot de passe provisoire remplacera l’actuel. Les sessions ouvertes de ce compte seront fermées.</p>
          <div className="flex gap-2">
            <input className={`${champ} font-mono`} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} maxLength={200} aria-label="Mot de passe provisoire" />
            <button type="button" onClick={() => setMotDePasse(genererProvisoire())} className="shrink-0 rounded-lg border border-slate-300 px-3 text-xs">Générer</button>
          </div>
          <ListeRegles mdp={motDePasse} identifiant={compte.identifiant} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onFermer} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Annuler</button>
            <button type="button" disabled={reinit.isPending || !reglesMotDePasse(motDePasse, compte.identifiant).every((r) => r.ok)} onClick={() => reinit.mutate()}
              className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
              {reinit.isPending && <LoaderCircle className="h-4 w-4 animate-spin" />} Réinitialiser
            </button>
          </div>
        </div>
      )}
    </Fenetre>
  );
}
