import { Clock3, LoaderCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, ErreurApi } from '../api';

const EVENEMENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'] as const;
/** Une activité prolonge la session au plus une fois par minute */
const PERIODE_ACTIVITE_MS = 60_000;
/** L'avertissement s'affiche 2 minutes avant la fin (moins si la durée de session est très courte) */
const AVERTIR_S = 120;

interface DureeSession {
  /** Secondes avant la déconnexion, selon le serveur (tous les onglets partagent la même session) */
  restant: number;
  duree: number;
}

const sessionExpiree = () => location.assign('/connexion?expiree');

/**
 * Durée de la session, à monter seulement quand la personne est connectée.
 *
 * - Souris, clavier, défilement ou toucher prolongent la session, même sans appel au serveur
 *   (saisie d'un long formulaire). Sans activité, rien n'est envoyé.
 * - 2 minutes avant la fin, un avertissement propose de rester connecté. Une fois affiché, il faut cliquer :
 *   un simple mouvement de souris ne suffit plus.
 * - La fin est toujours celle du serveur : un onglet inactif n'avertit pas si la personne travaille dans un autre.
 */
export default function SurveillanceSession({ onDeconnexion }: { onDeconnexion: () => Promise<void> }) {
  const [fin, setFin] = useState<number | null>(null); // heure de fin affichée ; null = pas d'avertissement
  const [reste, setReste] = useState(0);
  const [envoi, setEnvoi] = useState(false);
  const dialogue = useRef<HTMLDialogElement>(null);
  const boutonRester = useRef<HTMLButtonElement>(null);
  const averti = useRef(false);
  const verifier = useRef<() => void>(() => undefined);

  // Activité réelle → prolonge la session
  useEffect(() => {
    let actif = false;
    const signaler = () => { actif = true; };
    for (const e of EVENEMENTS) window.addEventListener(e, signaler, { passive: true, capture: true });
    const minuteur = setInterval(() => {
      const prolonger = actif && !averti.current;
      actif = false;
      if (prolonger) void api.get('/auth/moi').catch(() => undefined);
    }, PERIODE_ACTIVITE_MS);
    return () => {
      clearInterval(minuteur);
      for (const e of EVENEMENTS) window.removeEventListener(e, signaler, { capture: true });
    };
  }, []);

  // Interroge le serveur juste avant la fin prévue, puis de près pendant l'avertissement
  useEffect(() => {
    let minuteur: ReturnType<typeof setTimeout>;
    let arrete = false;
    const plusTard = (secondes: number) => {
      clearTimeout(minuteur);
      if (!arrete) minuteur = setTimeout(verification, Math.max(1, secondes) * 1000);
    };
    async function verification() {
      clearTimeout(minuteur);
      try {
        const { restant, duree } = await api.getArrierePlan<DureeSession>('/auth/session');
        if (arrete) return;
        const avertir = Math.min(AVERTIR_S, duree / 4);
        averti.current = restant <= avertir;
        setFin(averti.current ? Date.now() + restant * 1000 : null);
        plusTard(averti.current ? Math.min(10, restant + 1) : restant - avertir);
      } catch (e) {
        if (e instanceof ErreurApi && e.statut === 401) sessionExpiree();
        else plusTard(10); // réseau coupé un instant
      }
    }
    verifier.current = () => void verification();
    void verification();
    return () => {
      arrete = true;
      clearTimeout(minuteur);
    };
  }, []);

  // Fenêtre et compte à rebours
  useEffect(() => {
    const d = dialogue.current;
    if (fin === null) {
      if (d?.open) d.close();
      return;
    }
    if (d && !d.open) {
      d.showModal();
      // Sinon le navigateur sélectionne le premier bouton : « Entrée » par réflexe déconnecterait
      boutonRester.current?.focus();
    }
    const maj = () => setReste(Math.max(0, Math.round((fin - Date.now()) / 1000)));
    maj();
    const minuteur = setInterval(maj, 1000);
    return () => clearInterval(minuteur);
  }, [fin]);

  async function rester() {
    setEnvoi(true);
    try {
      await api.get('/auth/moi');
      averti.current = false;
      setFin(null);
      verifier.current();
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 401) sessionExpiree();
      // Réseau coupé : l'avertissement reste affiché, la personne peut réessayer
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <dialog ref={dialogue} role="alertdialog" aria-labelledby="titre-session" aria-describedby="texte-session"
      onCancel={(e) => { e.preventDefault(); void rester(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-0 shadow-2xl backdrop:bg-slate-900/50">
      <div className="flex gap-4 p-6">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600"><Clock3 className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <h2 id="titre-session" className="text-base font-semibold text-slate-900">Vous êtes toujours là ?</h2>
          <p id="texte-session" className="mt-2 text-sm text-slate-600">
            Sans activité de votre part, vous allez être déconnecté. Les saisies non enregistrées seront perdues.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            Déconnexion dans <strong className="font-mono text-lg text-slate-900">{Math.floor(reste / 60)}:{String(reste % 60).padStart(2, '0')}</strong>
          </p>
        </div>
      </div>
      <div className="flex flex-col-reverse gap-2 rounded-b-xl bg-slate-50 px-6 py-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => void onDeconnexion()} disabled={envoi}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Se déconnecter</button>
        <button ref={boutonRester} type="button" onClick={() => void rester()} disabled={envoi}
          className="flex items-center justify-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-60">
          {envoi && <LoaderCircle className="h-4 w-4 animate-spin" />} Rester connecté
        </button>
      </div>
    </dialog>
  );
}
