/**
 * Tri des listes (clic sur l'en-tête d'une colonne).
 * Chaque liste déclare ses colonnes triables ; toute autre valeur est refusée par la validation.
 */
export type Sens = 'asc' | 'desc';
export const SENS = ['asc', 'desc'] as const;

/** Compare deux valeurs (textes avec chiffres, nombres, dates ISO) ; null toujours en dernier */
export function comparer(a: unknown, b: unknown, sens: Sens): number {
  if (a === b) return 0;
  if (a === null || a === undefined || a === '') return 1;
  if (b === null || b === undefined || b === '') return -1;
  const r =
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b), 'fr', { numeric: true, sensitivity: 'base' });
  return sens === 'asc' ? r : -r;
}
