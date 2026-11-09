import { Columns3, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { COLONNES, COLONNES_PAR_DEFAUT, normaliserColonnes, type CleColonne } from './tableaux';

/** Liste des colonnes à cocher ; le choix vaut pour l'écran et pour le PDF. */
export default function ChoixColonnes({ valeur, onChange }: { valeur: CleColonne[]; onChange: (v: CleColonne[]) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const zone = useRef<HTMLDivElement>(null);

  // Fermeture au clic en dehors ou avec Échap
  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => {
      if (!zone.current?.contains(e.target as Node)) setOuvert(false);
    };
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false);
    document.addEventListener('mousedown', clic);
    document.addEventListener('keydown', touche);
    return () => {
      document.removeEventListener('mousedown', clic);
      document.removeEventListener('keydown', touche);
    };
  }, [ouvert]);

  const choisies = new Set(valeur);
  const basculer = (cle: CleColonne) =>
    onChange(normaliserColonnes(choisies.has(cle) ? valeur.filter((c) => c !== cle) : [...valeur, cle]));
  const parDefaut = valeur.length === COLONNES_PAR_DEFAUT.length && COLONNES_PAR_DEFAUT.every((c) => choisies.has(c));

  return (
    <div ref={zone} className="relative">
      <button type="button" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert} aria-haspopup="true"
        className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
        <Columns3 className="h-4 w-4 text-cdc-600" /> Colonnes <span className="text-slate-400">({valeur.length}/{COLONNES.length})</span>
      </button>

      {ouvert && (
        <div className="absolute right-0 z-20 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <p className="px-2 pt-1 pb-2 text-[11px] text-slate-500">Colonnes affichées à l’écran et dans le PDF.</p>
          <ul className="max-h-80 overflow-y-auto">
            {COLONNES.map((c) => (
              <li key={c.cle}>
                <label className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${c.obligatoire ? 'text-slate-400' : 'cursor-pointer text-slate-700 hover:bg-slate-50'}`}>
                  <input type="checkbox" className="h-4 w-4 accent-cdc-700" checked={choisies.has(c.cle)}
                    disabled={c.obligatoire} onChange={() => basculer(c.cle)} />
                  {c.libelle}
                  {c.obligatoire && <span className="ml-auto text-[11px]">toujours</span>}
                </label>
              </li>
            ))}
          </ul>
          <button type="button" disabled={parDefaut} onClick={() => onChange(COLONNES_PAR_DEFAUT)}
            className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg border-t border-slate-100 px-2 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40">
            <RotateCcw className="h-3.5 w-3.5" /> Colonnes par défaut
          </button>
        </div>
      )}
    </div>
  );
}
