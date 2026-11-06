/**
 * Vérifie les variables d'environnement au démarrage :
 * le serveur refuse de démarrer si une valeur obligatoire manque ou est dangereuse.
 */
export function validerEnv(env: Record<string, unknown>) {
  const erreurs: string[] = [];
  const production = env.NODE_ENV === 'production';

  if (!env.DATABASE_URL) erreurs.push('DATABASE_URL est obligatoire.');

  const secret = String(env.SESSION_SECRET ?? '');
  if (secret.length < 32) erreurs.push('SESSION_SECRET doit contenir au moins 32 caractères.');

  if (production && String(env.DATABASE_URL ?? '').startsWith('mysql://root')) {
    erreurs.push('En production, utilisez un compte MySQL dédié (pas root).');
  }

  if (erreurs.length) {
    throw new Error(`Configuration invalide :\n - ${erreurs.join('\n - ')}`);
  }

  return env;
}
