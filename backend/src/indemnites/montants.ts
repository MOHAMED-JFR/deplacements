/**
 * Montants en centimes entiers : jamais de nombres à virgule pour l'argent
 * (0,1 + 0,2 ≠ 0,3 en virgule flottante).
 */

/** "1234.5" → 123450 */
export function enCentimes(montant: string): number {
  const [entier, dec = ''] = montant.trim().split('.');
  return Number(entier) * 100 + Number(dec.padEnd(2, '0').slice(0, 2));
}

/** 123450 → "1234.50" */
export function enDirhams(centimes: number): string {
  return `${Math.trunc(centimes / 100)}.${String(centimes % 100).padStart(2, '0')}`;
}
