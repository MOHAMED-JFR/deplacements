import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, Search, UserRound, X } from 'lucide-react';
import { useId, useState } from 'react';
import { api } from '../../api';
import { useDiffere } from '../../hooks';
import type { Fonctionnaire, Page } from '../../types';

export interface AgentChoisi {
  id: number;
  nom: string;
  prenom: string;
  ppr: string;
  gradeId: number;
  gradeLibelle: string;
  residence: string | null;
  juridictionCode: string;
}

export function versAgentChoisi(f: Fonctionnaire): AgentChoisi {
  return {
    id: f.id,
    nom: f.nom,
    prenom: f.prenom,
    ppr: f.ppr,
    gradeId: f.grade.id,
    gradeLibelle: f.grade.libelle,
    residence: f.residence,
    juridictionCode: f.juridiction.code,
  };
}

/** Recherche d'un fonctionnaire / magistrat par nom, PPR ou CIN. */
export default function ChoixFonctionnaire({
  valeur,
  onChoisir,
  desactive,
}: {
  valeur: AgentChoisi | null;
  onChoisir: (a: AgentChoisi | null) => void;
  desactive?: boolean;
}) {
  const [texte, setTexte] = useState('');
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(0);
  const idListe = useId();
  const q = useDiffere(texte.trim(), 250);

  const { data, isFetching } = useQuery({
    queryKey: ['fonctionnaires', 'choix', q],
    queryFn: () => api.get<Page<Fonctionnaire>>(`/fonctionnaires?taille=8&q=${encodeURIComponent(q)}`),
    enabled: ouvert && q.length >= 2,
  });
  const resultats = q.length >= 2 ? (data?.elements ?? []) : [];

  function choisir(f: Fonctionnaire) {
    onChoisir(versAgentChoisi(f));
    setTexte('');
    setOuvert(false);
  }

  if (valeur) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-cdc-100 bg-cdc-50 px-3 py-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-or-400/30 text-xs font-bold text-amber-900">
          {valeur.nom[0]}{valeur.prenom[0]}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{valeur.nom} {valeur.prenom}</p>
          <p className="truncate text-xs text-slate-600">
            PPR : <span className="font-mono">{valeur.ppr}</span> • {valeur.gradeLibelle} • {valeur.juridictionCode}
          </p>
        </div>
        {!desactive && (
          <button type="button" onClick={() => onChoisir(null)} className="rounded p-1 text-slate-500 hover:bg-white" aria-label="Changer d'agent">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        role="combobox"
        aria-expanded={ouvert && resultats.length > 0}
        aria-controls={idListe}
        aria-autocomplete="list"
        value={texte}
        disabled={desactive}
        onChange={(e) => {
          setTexte(e.target.value);
          setOuvert(true);
          setActif(0);
        }}
        onFocus={() => setOuvert(true)}
        onBlur={() => setTimeout(() => setOuvert(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActif((i) => Math.min(i + 1, resultats.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActif((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter' && resultats[actif]) { e.preventDefault(); choisir(resultats[actif]); }
          if (e.key === 'Escape') setOuvert(false);
        }}
        placeholder="Tapez un nom, un PPR ou une CIN (2 caractères min.)"
        className="w-full rounded-lg border border-slate-300 py-2.5 pr-9 pl-9 text-sm outline-none focus:border-cdc-600 focus:ring-2 focus:ring-cdc-100"
      />
      {isFetching && <LoaderCircle className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}

      {ouvert && q.length >= 2 && !isFetching && (
        <ul id={idListe} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {resultats.length === 0 ? (
            <li className="px-3 py-2 text-sm text-slate-500">Aucun agent trouvé.</li>
          ) : (
            resultats.map((f, i) => (
              <li
                key={f.id}
                role="option"
                aria-selected={i === actif}
                onMouseDown={(e) => { e.preventDefault(); choisir(f); }}
                onMouseEnter={() => setActif(i)}
                className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${i === actif ? 'bg-cdc-50' : ''}`}
              >
                <UserRound className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{f.nom} {f.prenom}</span>
                  <span className="block truncate text-xs text-slate-500">PPR {f.ppr} • {f.grade.libelle} • {f.juridiction.code}</span>
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
