import { KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '../auth';
import FormulaireMotDePasse from '../composants/FormulaireMotDePasse';
import { useNotifier } from '../composants/Notifications';

/** Affiché à la place de l'application tant qu'un compte nouveau ou réinitialisé n'a pas changé son mot de passe. */
export default function ChangementObligatoire() {
  const { utilisateur, deconnexion } = useAuth();
  const notifier = useNotifier();

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-cdc-900 via-cdc-800 to-cdc-700 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border-t-4 border-or-500 bg-white p-6 shadow-xl sm:p-8">
        <div className="mb-5 flex items-start gap-3">
          <span className="rounded-full bg-amber-100 p-2.5 text-amber-700"><KeyRound className="h-5 w-5" /></span>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Choisissez votre mot de passe</h1>
            <p className="text-sm text-slate-500">
              Bonjour {utilisateur?.nomComplet}. Votre mot de passe est provisoire : remplacez-le pour accéder à l’application.
            </p>
          </div>
        </div>
        <FormulaireMotDePasse onTermine={() => notifier('succes', 'Mot de passe changé. Bienvenue !')} />
        <button type="button" onClick={() => deconnexion()} className="mt-4 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <LogOut className="h-4 w-4" /> Se déconnecter
        </button>
      </div>
    </div>
  );
}
