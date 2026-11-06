import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EVENEMENTS } from './evenements.js';

/** Liste les fichiers .ts du dossier src (hors tests et code généré). */
function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === 'generated' ? [] : fichiers(chemin);
    return chemin.endsWith('.ts') && !chemin.endsWith('.spec.ts') ? [chemin] : [];
  });
}

describe('Libellés du journal d’audit', () => {
  it('chaque action journalisée dans le code a un libellé français', () => {
    const src = join(import.meta.dirname, '..');
    const actions = new Set<string>();
    for (const f of fichiers(src)) {
      const texte = readFileSync(f, 'utf8');
      // action: 'x.y'  ou  action: cond ? 'x.y' : 'x.z'
      for (const m of texte.matchAll(/action:\s*([^,\n]+)/g)) {
        for (const a of m[1].matchAll(/'([a-z_]+(?:\.[a-z_]+)?)'/g)) actions.add(a[1]);
      }
    }
    // Actions passées en paramètre (ex : changerStatut(..., 'om.viser', ...))
    for (const f of fichiers(src)) {
      for (const a of readFileSync(f, 'utf8').matchAll(/'(om\.[a-z_]+)'/g)) actions.add(a[1]);
    }

    const manquantes = [...actions].filter((a) => !(a in EVENEMENTS));
    expect(manquantes).toEqual([]);
    expect(actions.size).toBeGreaterThan(20);
  });
});
