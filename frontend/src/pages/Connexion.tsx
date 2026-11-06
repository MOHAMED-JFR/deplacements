import { Eye, EyeOff, LoaderCircle, LockKeyhole, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth';

export default function Connexion() {
  const { utilisateur, connexion } = useAuth();
  const location = useLocation();
  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const sessionExpiree = new URLSearchParams(location.search).has('expiree');

  if (utilisateur) return <Navigate to="/" replace />;

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      await connexion(identifiant, motDePasse);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Connexion impossible.');
      setMotDePasse('');
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-cdc-900 via-cdc-800 to-cdc-700">
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex flex-col items-center text-center text-white">
            <img src="/sceau-cdc.png" alt="Sceau de la Cour des comptes" width={96} height={96} className="mb-4 h-24 w-24 rounded-full shadow-lg" />
            <p className="text-sm font-medium tracking-wide text-or-400" lang="ar" dir="rtl">
              المجلس الأعلى للحسابات
            </p>
            <h1 className="mt-1 text-2xl font-bold">Cour des comptes</h1>
            <p className="mt-1 text-sm text-cdc-100">Gestion des indemnités de déplacement</p>
          </div>

          <form
            onSubmit={soumettre}
            className="rounded-2xl border-t-4 border-or-500 bg-white p-6 shadow-xl sm:p-8"
            noValidate
          >
            <h2 className="mb-1 text-lg font-semibold text-slate-900">Connexion</h2>
            <p className="mb-6 text-sm text-slate-500">Accès réservé au personnel habilité.</p>

            {sessionExpiree && !erreur && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Votre session a expiré. Veuillez vous reconnecter.
              </div>
            )}
            {erreur && (
              <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {erreur}
              </div>
            )}

            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="identifiant">
              Identifiant
            </label>
            <div className="relative mb-4">
              <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="identifiant"
                autoComplete="username"
                autoFocus
                required
                maxLength={60}
                value={identifiant}
                onChange={(e) => setIdentifiant(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100"
                placeholder="ex : admin.national"
              />
            </div>

            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="motDePasse">
              Mot de passe
            </label>
            <div className="relative mb-6">
              <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="motDePasse"
                type={voir ? 'text' : 'password'}
                autoComplete="current-password"
                required
                maxLength={200}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2.5 pr-10 pl-9 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100"
              />
              <button
                type="button"
                onClick={() => setVoir((v) => !v)}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                {voir ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={envoi || !identifiant || !motDePasse}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-cdc-700 py-2.5 text-sm font-semibold text-white transition hover:bg-cdc-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {envoi && <LoaderCircle className="h-4 w-4 animate-spin" />}
              Se connecter
            </button>
          </form>
        </div>
      </main>
      <footer className="pb-6 text-center text-xs text-cdc-100/70">
        Royaume du Maroc — Cour des comptes
      </footer>
    </div>
  );
}
