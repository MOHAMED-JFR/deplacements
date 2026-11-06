/**
 * Couleurs des graphiques de la situation. Palette vérifiée (daltonisme, contraste sur fond blanc) :
 * chaque couleur est toujours accompagnée d'une légende ou d'un libellé, jamais seule.
 */
export const COULEURS = {
  regle: '#137452', // vert de la Cour
  enCours: '#d97706', // ambre (même ton que la tuile « En cours »)
  enregistre: '#3b6fc4', // bleu
  vise: '#d97706',
  /** Deux parts d'un même total (séjour / frais, intérieur / étranger…) */
  partA: '#137452',
  partB: '#3b6fc4',
  /** Barres classées (une seule teinte) */
  classement: '#137452',
} as const;

/** Légende : pastille de la forme du tracé (carré pour les barres) + libellé en couleur de texte */
export function Legende({ elements }: { elements: { libelle: string; couleur: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {elements.map((e) => (
        <li key={e.libelle} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: e.couleur }} />
          {e.libelle}
        </li>
      ))}
    </ul>
  );
}
