/**
 * Règles des 3 taux journaliers (validées avec la Cour).
 *
 * Un taux est dû pour une journée si l'agent part AVANT "departAvant"
 * ET rentre À PARTIR DE "retourMin".
 *
 *   Taux 1 : départ avant 06h00 (à 06h00 pile le 1er taux est perdu), retour à partir de 06h00
 *   Taux 2 : départ avant 12h00, retour à partir de 12h00 (taux du milieu : 12h00 → 20h59)
 *   Taux 3 : départ avant 21h00, retour à partir de 21h00
 *
 * Exemples : 05h00→21h00 = 3 · 00h00→03h00 = 0 · 09h00→21h00 = 2 · 09h00→14h00 = 1
 *            13h00→21h00 = 1 · 22h00→23h00 = 0
 *
 * Les heures sont saisies au pas de 15 minutes.
 */
export const REGLES_TAUX = [
  { departAvant: '06:00', retourMin: '06:00' },
  { departAvant: '12:00', retourMin: '12:00' },
  { departAvant: '21:00', retourMin: '21:00' },
] as const;

export const PAS_MINUTES = 15;
