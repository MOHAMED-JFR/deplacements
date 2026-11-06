import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../../api';
import { useAuth } from '../../auth';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import { useNotifier } from '../../composants/Notifications';
import { libelleBareme } from '../../format';
import { LIBELLE_SITUATION, type Fonctionnaire, type Referentiels, type SituationFamiliale } from '../../types';

interface Props {
  /** null = ajout ; sinon modification de cet agent */
  agent: Fonctionnaire | null;
  ouvert: boolean;
  referentiels: Referentiels;
  onFermer: () => void;
}

interface Valeurs {
  nom: string;
  prenom: string;
  ppr: string;
  cin: string;
  gradeId: string;
  juridictionId: string;
  residence: string;
  service: string;
  situationFamiliale: SituationFamiliale | '';
  rib: string;
}

function valeursInitiales(agent: Fonctionnaire | null, r: Referentiels, juridictionImposee: number | null): Valeurs {
  if (agent) {
    return {
      nom: agent.nom,
      prenom: agent.prenom,
      ppr: agent.ppr,
      cin: agent.cin,
      gradeId: String(agent.grade.id),
      juridictionId: String(agent.juridiction.id),
      residence: agent.residence ?? '',
      service: agent.service?.nom ?? '',
      situationFamiliale: agent.situationFamiliale ?? '',
      rib: agent.rib ?? '',
    };
  }
  const juridiction = r.juridictions.find((j) => j.id === juridictionImposee) ?? r.juridictions[0];
  return {
    nom: '',
    prenom: '',
    ppr: '',
    cin: '',
    gradeId: '',
    juridictionId: juridiction ? String(juridiction.id) : '',
    residence: juridiction?.ville ?? '',
    service: '',
    situationFamiliale: '',
    rib: '',
  };
}

const classeChamp =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100 disabled:bg-slate-100 disabled:text-slate-500';

function Champ({ label, requis, aide, children }: { label: string; requis?: boolean; aide?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">
        {label} {requis && <span className="text-red-600">*</span>}
      </span>
      {children}
      {aide && <span className="mt-1 block text-xs text-slate-500">{aide}</span>}
    </label>
  );
}

export default function FormulaireFonctionnaire({ agent, ouvert, referentiels, onFermer }: Props) {
  const { utilisateur, peut } = useAuth();
  const notifier = useNotifier();
  const client = useQueryClient();
  const dialogue = useRef<HTMLDialogElement>(null);
  const idListeServices = useId();

  const [v, setV] = useState<Valeurs>(() => valeursInitiales(agent, referentiels, utilisateur?.juridictionId ?? null));
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirmer, setConfirmer] = useState(false);

  const modification = agent !== null;
  const gradeVerrouille = modification && !peut('fonctionnaires.modifier_grade');

  useEffect(() => {
    const d = dialogue.current;
    if (!d) return;
    if (ouvert && !d.open) {
      setV(valeursInitiales(agent, referentiels, utilisateur?.juridictionId ?? null));
      setErreur(null);
      d.showModal();
    }
    if (!ouvert && d.open) d.close();
  }, [ouvert, agent, referentiels, utilisateur]);

  const maj = <K extends keyof Valeurs>(champ: K, valeur: Valeurs[K]) => setV((x) => ({ ...x, [champ]: valeur }));

  const grade = referentiels.grades.find((g) => String(g.id) === v.gradeId);
  const services = useMemo(
    () => referentiels.services.filter((s) => String(s.juridictionId) === v.juridictionId),
    [referentiels.services, v.juridictionId],
  );

  const enregistrement = useMutation({
    mutationFn: () => {
      const corps = {
        nom: v.nom,
        prenom: v.prenom,
        ppr: v.ppr,
        cin: v.cin,
        gradeId: Number(v.gradeId),
        juridictionId: Number(v.juridictionId),
        residence: v.residence,
        service: v.service,
        situationFamiliale: v.situationFamiliale || null,
        rib: v.rib,
      };
      return modification
        ? api.put<Fonctionnaire>(`/fonctionnaires/${agent.id}`, corps)
        : api.post<Fonctionnaire>('/fonctionnaires', corps);
    },
    onSuccess: (f) => {
      client.invalidateQueries({ queryKey: ['fonctionnaires'] });
      client.invalidateQueries({ queryKey: ['referentiels'] }); // nouvelle chambre/section éventuelle
      notifier('succes', modification ? `${f.nom} ${f.prenom} a été modifié.` : `${f.nom} ${f.prenom} a été ajouté.`);
      setConfirmer(false);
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
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity();
      return;
    }
    setConfirmer(true);
  }

  const changementGrade = modification && String(agent.grade.id) !== v.gradeId;

  return (
    <>
      <dialog
        ref={dialogue}
        onCancel={(e) => {
          e.preventDefault();
          if (!enregistrement.isPending) onFermer();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/50"
      >
        <form onSubmit={soumettre} className="flex max-h-[calc(100dvh-2rem)] flex-col" noValidate={false}>
          <header className="flex items-center justify-between bg-cdc-800 px-6 py-4 text-white">
            <h2 className="text-lg font-semibold">
              {modification ? 'Modifier un fonctionnaire / magistrat' : 'Ajouter un fonctionnaire / magistrat'}
            </h2>
            <button type="button" onClick={onFermer} className="rounded p-1 hover:bg-cdc-700" aria-label="Fermer">
              <X className="h-5 w-5" />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {erreur && (
              <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {erreur}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Champ label="Nom" requis>
                <input className={classeChamp} required minLength={2} maxLength={80} value={v.nom}
                  onChange={(e) => maj('nom', e.target.value)} placeholder="ex : EL ALAOUI" />
              </Champ>
              <Champ label="Prénom" requis>
                <input className={classeChamp} required minLength={2} maxLength={80} value={v.prenom}
                  onChange={(e) => maj('prenom', e.target.value)} placeholder="ex : Driss" />
              </Champ>
              <Champ label="N° PPR (matricule financier)" requis>
                <input className={`${classeChamp} font-mono`} required inputMode="numeric" pattern="\d{5,10}"
                  title="5 à 10 chiffres" maxLength={10} value={v.ppr}
                  onChange={(e) => maj('ppr', e.target.value.replace(/\D/g, ''))} placeholder="ex : 1845920" />
              </Champ>
              <Champ label="N° CIN" requis>
                <input className={`${classeChamp} font-mono uppercase`} required pattern="[A-Za-z]{1,2}\d{1,7}"
                  title="1 ou 2 lettres suivies de chiffres (ex : AB123456)" maxLength={9} value={v.cin}
                  onChange={(e) => maj('cin', e.target.value.replace(/\s/g, '').toUpperCase())} placeholder="ex : AB123456" />
              </Champ>

              <div className="sm:col-span-2">
                <Champ
                  label="Grade réglementaire & barème"
                  requis
                  aide={gradeVerrouille ? "Vous n'avez pas le droit de modifier le grade." : undefined}
                >
                  <select className={classeChamp} required disabled={gradeVerrouille} value={v.gradeId}
                    onChange={(e) => maj('gradeId', e.target.value)}>
                    <option value="">— Choisir un grade —</option>
                    {(['fonctionnaire', 'magistrat'] as const).map((corps) => (
                      <optgroup key={corps} label={corps === 'fonctionnaire' ? 'Fonctionnaires' : 'Magistrats'}>
                        {referentiels.grades.filter((g) => g.corps === corps).map((g) => (
                          <option key={g.id} value={g.id}>{g.libelle}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </Champ>
                {grade && (
                  <p className="mt-2 rounded-lg border border-or-400/40 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Barème : <strong>{libelleBareme(grade.interieur)}</strong> à l'intérieur
                    {grade.interieur?.mode === 'par_taux' && ' (3 taux max par jour)'} ·{' '}
                    <strong>{libelleBareme(grade.etranger)}</strong> à l'étranger
                  </p>
                )}
                {changementGrade && (
                  <p className="mt-2 text-xs font-medium text-amber-700">
                    Changement de grade : les ordres de mission déjà enregistrés gardent l'ancien barème.
                  </p>
                )}
              </div>

              <Champ label="Juridiction d'affectation" requis>
                <select className={classeChamp} required value={v.juridictionId}
                  disabled={referentiels.juridictions.length === 1}
                  onChange={(e) => {
                    const j = referentiels.juridictions.find((x) => String(x.id) === e.target.value);
                    setV((x) => ({ ...x, juridictionId: e.target.value, service: '', residence: x.residence || j?.ville || '' }));
                  }}>
                  {referentiels.juridictions.map((j) => (
                    <option key={j.id} value={j.id}>{j.nom}</option>
                  ))}
                </select>
              </Champ>
              <Champ label="Résidence administrative">
                <input className={classeChamp} maxLength={80} value={v.residence}
                  onChange={(e) => maj('residence', e.target.value)} placeholder="ex : Rabat" />
              </Champ>
              <Champ label="Chambre / Section / Groupe" aide="Choisissez dans la liste ou saisissez un nouveau nom.">
                <input className={classeChamp} maxLength={160} list={idListeServices} value={v.service}
                  onChange={(e) => maj('service', e.target.value)} placeholder="ex : Première Chambre" />
                <datalist id={idListeServices}>
                  {services.map((s) => <option key={s.id} value={s.nom} />)}
                </datalist>
              </Champ>
              <Champ label="Situation familiale">
                <select className={classeChamp} value={v.situationFamiliale}
                  onChange={(e) => maj('situationFamiliale', e.target.value as SituationFamiliale | '')}>
                  <option value="">— Non renseignée —</option>
                  {Object.entries(LIBELLE_SITUATION).map(([val, lib]) => (
                    <option key={val} value={val}>{lib}</option>
                  ))}
                </select>
              </Champ>

              <div className="sm:col-span-2">
                <Champ label="Compte bancaire RIB (24 chiffres, Trésor)">
                  <input className={`${classeChamp} font-mono`} inputMode="numeric" pattern="\d{24}"
                    title="Exactement 24 chiffres" maxLength={24} value={v.rib}
                    onChange={(e) => maj('rib', e.target.value.replace(/\D/g, ''))} placeholder="007810000123456789012345" />
                  <span className="mt-1 block text-right text-xs text-slate-500">{v.rib.length} / 24</span>
                </Champ>
              </div>
            </div>
          </div>

          <footer className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
            <button type="button" onClick={onFermer}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
              Annuler
            </button>
            <button type="submit" className="rounded-lg bg-cdc-700 px-5 py-2 text-sm font-semibold text-white hover:bg-cdc-800">
              Enregistrer
            </button>
          </footer>
        </form>
      </dialog>

      <BoiteConfirmation
        ouvert={confirmer}
        titre={modification ? 'Enregistrer les modifications ?' : 'Ajouter cet agent ?'}
        message={
          <>
            <strong>{v.nom.toUpperCase()} {v.prenom}</strong> — PPR {v.ppr}
            <br />
            {grade?.libelle}
            {changementGrade && (
              <span className="mt-2 block text-amber-700">Attention : le grade de cet agent va changer.</span>
            )}
          </>
        }
        libelleConfirmer={modification ? 'Enregistrer' : 'Ajouter'}
        onConfirmer={() => enregistrement.mutateAsync().then(() => undefined, () => undefined)}
        onAnnuler={() => setConfirmer(false)}
      />
    </>
  );
}
