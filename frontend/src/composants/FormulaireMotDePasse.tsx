import { Check, Eye, EyeOff, LoaderCircle, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth';

/** Mêmes règles que le serveur (backend/src/auth/politique-mot-de-passe.ts) */
export function reglesMotDePasse(mdp: string, identifiant: string) {
  return [
    { ok: mdp.length >= 12, texte: 'Au moins 12 caractères' },
    { ok: /\p{L}/u.test(mdp) && /\d/.test(mdp), texte: 'Au moins une lettre et un chiffre' },
    { ok: mdp.length > 0 && !mdp.toLowerCase().includes(identifiant.toLowerCase()), texte: 'Ne contient pas l’identifiant' },
  ];
}

export function ListeRegles({ mdp, identifiant }: { mdp: string; identifiant: string }) {
  return (
    <ul className="space-y-1 text-xs">
      {reglesMotDePasse(mdp, identifiant).map((r) => (
        <li key={r.texte} className={`flex items-center gap-1.5 ${r.ok ? 'text-cdc-700' : 'text-slate-500'}`}>
          {r.ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />} {r.texte}
        </li>
      ))}
    </ul>
  );
}

const champ = 'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100';

/** Changement de son propre mot de passe (obligatoire à la première connexion, ou volontaire). */
export default function FormulaireMotDePasse({ onTermine, onAnnuler }: { onTermine: () => void; onAnnuler?: () => void }) {
  const { utilisateur, changerMotDePasse } = useAuth();
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const identifiant = utilisateur?.identifiant ?? '';
  const valide = reglesMotDePasse(nouveau, identifiant).every((r) => r.ok) && nouveau === confirmation && actuel.length > 0;

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      await changerMotDePasse(actuel, nouveau);
      onTermine();
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Changement impossible.');
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form onSubmit={soumettre} className="space-y-4">
      {erreur && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</div>}

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Mot de passe actuel</span>
        <input type={voir ? 'text' : 'password'} autoComplete="current-password" required className={champ}
          value={actuel} onChange={(e) => setActuel(e.target.value)} autoFocus />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Nouveau mot de passe</span>
        <div className="relative">
          <input type={voir ? 'text' : 'password'} autoComplete="new-password" required maxLength={200} className={`${champ} pr-10`}
            value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
          <button type="button" onClick={() => setVoir((v) => !v)} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-slate-400"
            aria-label={voir ? 'Masquer les mots de passe' : 'Afficher les mots de passe'}>
            {voir ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </label>
      <ListeRegles mdp={nouveau} identifiant={identifiant} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Confirmer le nouveau mot de passe</span>
        <input type={voir ? 'text' : 'password'} autoComplete="new-password" required className={champ}
          value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
        {confirmation && confirmation !== nouveau && <span className="mt-1 block text-xs text-red-600">Les deux saisies sont différentes.</span>}
      </label>

      <p className="text-xs text-slate-500">Vos autres sessions ouvertes (autres postes) seront fermées.</p>

      <div className="flex justify-end gap-2">
        {onAnnuler && (
          <button type="button" onClick={onAnnuler} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Annuler</button>
        )}
        <button type="submit" disabled={!valide || envoi}
          className="flex items-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-50">
          {envoi && <LoaderCircle className="h-4 w-4 animate-spin" />} Changer le mot de passe
        </button>
      </div>
    </form>
  );
}
