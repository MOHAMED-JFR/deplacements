import { CheckCircle2, X, XCircle } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Type = 'succes' | 'erreur';
interface Notif {
  id: number;
  type: Type;
  message: string;
}

const Contexte = createContext<(type: Type, message: string) => void>(() => undefined);

/** Petits messages en bas de l'écran ("Agent ajouté", "Erreur..."), qui disparaissent seuls. */
export function FournisseurNotifications({ children }: { children: ReactNode }) {
  const [liste, setListe] = useState<Notif[]>([]);

  const notifier = useCallback((type: Type, message: string) => {
    const id = Date.now() + Math.random();
    setListe((l) => [...l, { id, type, message }]);
    setTimeout(() => setListe((l) => l.filter((n) => n.id !== id)), type === 'erreur' ? 7000 : 4000);
  }, []);

  return (
    <Contexte.Provider value={notifier}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
        {liste.map((n) => (
          <div
            key={n.id}
            role={n.type === 'erreur' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
              n.type === 'succes' ? 'border-cdc-100 bg-white text-slate-800' : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {n.type === 'succes' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cdc-600" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span className="flex-1">{n.message}</span>
            <button
              type="button"
              onClick={() => setListe((l) => l.filter((x) => x.id !== n.id))}
              className="text-slate-400 hover:text-slate-600"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </Contexte.Provider>
  );
}

export const useNotifier = () => useContext(Contexte);
