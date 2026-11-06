import { defineConfig } from 'vitest/config';

/**
 * Tests de l'API complète (connexion, droits, ordres de mission) sur une base dédiée
 * "indemnites_test", recréée à chaque lancement. La base de développement n'est jamais touchée.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/preparer-base.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      TZ: 'UTC',
      DATABASE_URL: 'mysql://root@localhost:3306/indemnites_test',
      SESSION_SECRET: 'secret-de-test-uniquement-0123456789abcdef',
      ADMIN_INITIAL_PASSWORD: 'Admin-Test-2026',
    },
  },
});
