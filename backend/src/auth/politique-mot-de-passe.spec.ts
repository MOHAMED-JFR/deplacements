import { verifierPolitique } from './politique-mot-de-passe.js';

describe('verifierPolitique', () => {
  it.each([
    ['court1', 'au moins 12'],
    ['sansaucunchiffre', 'une lettre et un chiffre'],
    ['123456789012345', 'une lettre et un chiffre'],
    ['xx-r.tazi-2026-xx', 'identifiant'],
    ['R.TAZI2026abcdef', 'identifiant'],
  ])('refuse « %s »', (mdp, message) => {
    expect(verifierPolitique(mdp, 'r.tazi')).toContain(message);
  });

  it.each(['Cour-des-comptes-2026', 'Rabat 2026 mission', 'مجلس-الحسابات-2026'])('accepte « %s »', (mdp) => {
    expect(verifierPolitique(mdp, 'r.tazi')).toBeNull();
  });
});
