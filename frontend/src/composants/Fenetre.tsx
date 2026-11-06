import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

/** Fenêtre modale simple (en-tête vert, fermeture par la croix ou Échap). À monter seulement quand elle est ouverte. */
export default function Fenetre({
  titre,
  onFermer,
  children,
  large = false,
}: {
  titre: string;
  onFermer: () => void;
  children: ReactNode;
  large?: boolean;
}) {
  const dialogue = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogue.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={dialogue}
      onCancel={(e) => {
        e.preventDefault();
        onFermer();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-hidden rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/50 ${large ? 'max-w-2xl' : 'max-w-md'}`}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <header className="flex items-center justify-between bg-cdc-800 px-5 py-3.5 text-white">
          <h2 className="font-semibold">{titre}</h2>
          <button type="button" onClick={onFermer} className="rounded p-1 hover:bg-cdc-700" aria-label="Fermer">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </dialog>
  );
}
