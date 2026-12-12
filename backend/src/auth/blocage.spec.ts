import { describe, expect, it } from 'vitest';
import { apresEchec, DUREE_BLOCAGE_MS, EchecsInconnus, MAX_TENTATIVES, MESSAGE_ECHEC, messageBlocage, messageEchec } from './blocage.js';

const T0 = new Date('2026-12-07T10:00:00Z');

describe('Messages de connexion', () => {
  it('prévient seulement pour les 2 derniers essais', () => {
    expect(messageEchec(1)).toBe(MESSAGE_ECHEC);
    expect(messageEchec(2)).toBe(MESSAGE_ECHEC);
    expect(messageEchec(3)).toContain('encore 2 essais avant le blocage');
    expect(messageEchec(4)).toContain('encore 1 essai avant le blocage');
  });

  it('donne le temps restant et la marche à suivre', () => {
    const m = messageBlocage(new Date(T0.getTime() + DUREE_BLOCAGE_MS), T0);
    expect(m).toContain('pendant encore 15 minutes');
    expect(m).toContain('contactez l’administrateur');
    expect(messageBlocage(new Date(T0.getTime() + 61_000), T0)).toContain('encore 2 minutes');
    expect(messageBlocage(new Date(T0.getTime() + 20_000), T0)).toContain('encore 1 minute.');
  });
});

describe('Compteur d’échecs', () => {
  it('bloque 15 minutes au 5e échec', () => {
    expect(apresEchec(3, T0).bloqueJusqua).toBeNull();
    const r = apresEchec(MAX_TENTATIVES - 1, T0);
    expect(r.tentatives).toBe(MAX_TENTATIVES);
    expect(r.bloqueJusqua?.getTime()).toBe(T0.getTime() + DUREE_BLOCAGE_MS);
  });

  it('identifiant inconnu : mêmes règles, sans tenir compte des majuscules', () => {
    const e = new EchecsInconnus();
    for (let i = 1; i < MAX_TENTATIVES; i++) expect(e.echec(i % 2 ? 'Inconnu.X' : 'inconnu.x', T0).bloqueJusqua).toBeNull();
    const r = e.echec('INCONNU.X', T0);
    expect(r.bloqueJusqua).not.toBeNull();
    expect(e.bloque('inconnu.x', T0)).toEqual(r.bloqueJusqua);
    // Un autre identifiant n'est pas touché
    expect(e.bloque('autre', T0)).toBeNull();
  });

  it('identifiant inconnu : le blocage se termine et le compteur repart de zéro', () => {
    const e = new EchecsInconnus();
    for (let i = 0; i < MAX_TENTATIVES; i++) e.echec('x', T0);
    const apres = new Date(T0.getTime() + DUREE_BLOCAGE_MS + 1);
    expect(e.bloque('x', apres)).toBeNull();
    expect(e.echec('x', apres).tentatives).toBe(1);
  });

  it('garde une mémoire bornée', () => {
    const e = new EchecsInconnus();
    for (let i = 0; i < 10_050; i++) e.echec(`id${i}`, T0);
    expect(e.taille).toBeLessThanOrEqual(10_000);
  });
});
