import { AlertTriangle, LoaderCircle } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  ouvert: boolean;
  titre: string;
  message: ReactNode;
  libelleConfirmer?: string;
  /** Rouge pour les suppressions */
  danger?: boolean;
  /** Si défini, un motif est obligatoire (ex : suppression d'un ordre de mission) */
  demanderMotif?: boolean;
  onConfirmer: (motif?: string) => Promise<void> | void;
  onAnnuler: () => void;
}

/** Boîte de confirmation affichée avant toute action sensible. */
export default function BoiteConfirmation({
  ouvert,
  titre,
  message,
  libelleConfirmer = 'Confirmer',
  danger = false,
  demanderMotif = false,
  onConfirmer,
  onAnnuler,
}: Props) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const [motif, setMotif] = useState('');
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    const d = dialogue.current;
    if (!d) return;
    if (ouvert && !d.open) {
      setMotif('');
      d.showModal();
    }
    if (!ouvert && d.open) d.close();
  }, [ouvert]);

  const motifValide = !demanderMotif || motif.trim().length >= 5;

  async function confirmer() {
    setEnvoi(true);
    try {
      await onConfirmer(demanderMotif ? motif.trim() : undefined);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <dialog
      ref={dialogue}
      onCancel={(e) => {
        e.preventDefault();
        if (!envoi) onAnnuler();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-0 shadow-2xl backdrop:bg-slate-900/50"
    >
      <div className="p-6">
        <div className="flex gap-4">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${danger ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-900">{titre}</h2>
            <div className="mt-2 text-sm text-slate-600">{message}</div>
            {demanderMotif && (
              <label className="mt-4 block text-sm">
                <span className="font-medium text-slate-700">Motif (obligatoire)</span>
                <textarea
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                  maxLength={500}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100"
                />
              </label>
            )}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 rounded-b-xl bg-slate-50 px-6 py-3">
        <button
          type="button"
          onClick={onAnnuler}
          disabled={envoi}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={confirmer}
          disabled={envoi || !motifValide}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-cdc-700 hover:bg-cdc-800'}`}
        >
          {envoi && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {libelleConfirmer}
        </button>
      </div>
    </dialog>
  );
}
