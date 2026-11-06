import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

/**
 * Prépare la base de test SANS rien effacer :
 *  - applique les migrations manquantes (prisma migrate deploy, non destructif) ;
 *  - charge les données de départ (seed, qui met à jour sans dupliquer).
 * Chaque lancement des tests crée ensuite ses propres données avec des noms uniques.
 */
export default function preparerBase() {
  const url = process.env.DATABASE_URL ?? 'mysql://root@localhost:3306/indemnites_test';
  if (!url.includes('_test')) throw new Error('Sécurité : la base de test doit contenir "_test" dans son nom.');

  // Outils locaux du projet, appelés directement avec Node (sans npx)
  const require = createRequire(import.meta.url);
  const prisma = require.resolve('prisma/build/index.js');
  const tsx = require.resolve('tsx/cli');

  const options = {
    cwd: new URL('..', import.meta.url),
    stdio: 'pipe' as const,
    timeout: 120_000,
    env: {
      ...process.env,
      DATABASE_URL: url,
      ADMIN_INITIAL_PASSWORD: 'Admin-Test-2026',
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
  };

  execFileSync(process.execPath, [prisma, 'migrate', 'deploy'], options);
  execFileSync(process.execPath, [tsx, 'prisma/seed.ts'], options);
}
