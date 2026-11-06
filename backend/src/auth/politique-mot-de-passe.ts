/**
 * Règles des mots de passe (les mêmes sont affichées dans les écrans).
 * Retourne un message d'erreur, ou null si le mot de passe est accepté.
 */
export const LONGUEUR_MIN = 12;

export function verifierPolitique(motDePasse: string, identifiant: string): string | null {
  if (motDePasse.length < LONGUEUR_MIN) return `Le mot de passe doit contenir au moins ${LONGUEUR_MIN} caractères.`;
  if (motDePasse.length > 200) return 'Le mot de passe est trop long (200 caractères maximum).';
  if (!/\p{L}/u.test(motDePasse) || !/\d/.test(motDePasse)) {
    return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  }
  if (identifiant && motDePasse.toLowerCase().includes(identifiant.toLowerCase())) {
    return 'Le mot de passe ne doit pas contenir l’identifiant.';
  }
  if (/^(.)\1+$/.test(motDePasse)) return 'Le mot de passe est trop simple.';
  return null;
}
