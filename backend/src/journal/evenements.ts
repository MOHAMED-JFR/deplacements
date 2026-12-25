/**
 * Libellés et catégories des événements du journal d'audit.
 * Toute nouvelle action journalisée doit être ajoutée ici (sinon elle s'affiche avec son code technique).
 */

export const CATEGORIES = ['missions', 'personnel', 'sessions', 'securite'] as const;
export type Categorie = (typeof CATEGORIES)[number];

export const EVENEMENTS: Record<string, { libelle: string; categorie: Categorie }> = {
  // Ordres de mission, barème, situation
  'om.creer_brouillon': { libelle: 'Création d’un brouillon d’ordre de mission', categorie: 'missions' },
  'om.creer_et_enregistrer': { libelle: 'Création et enregistrement d’un ordre de mission', categorie: 'missions' },
  'om.modifier_brouillon': { libelle: 'Modification d’un brouillon', categorie: 'missions' },
  'om.modifier_et_enregistrer': { libelle: 'Modification et enregistrement d’un ordre', categorie: 'missions' },
  'om.enregistrer': { libelle: 'Enregistrement (verrouillage) d’un ordre', categorie: 'missions' },
  'om.viser': { libelle: 'Visa d’un ordre de mission', categorie: 'missions' },
  'om.regler': { libelle: 'Validation du règlement', categorie: 'missions' },
  'om.supprimer': { libelle: 'Suppression d’un ordre (avec motif)', categorie: 'missions' },
  'om.supprimer_regle': { libelle: 'Suppression d’un ordre réglé (mot de passe vérifié)', categorie: 'missions' },
  'om.suppression_refusee': { libelle: 'Suppression d’un ordre réglé refusée (mot de passe incorrect)', categorie: 'securite' },
  'om.imprimer': { libelle: 'Impression d’un document officiel', categorie: 'missions' },
  'situation.exporter': { libelle: 'Export Excel de la situation', categorie: 'missions' },
  'situation.imprimer': { libelle: 'PDF de la situation', categorie: 'missions' },
  'bareme.modifier': { libelle: 'Modification du barème', categorie: 'missions' },
  'exercice.ouvrir': { libelle: 'Ouverture d’un exercice (crédits annuels)', categorie: 'missions' },
  'credit.modifier': { libelle: 'Augmentation ou diminution d’un crédit', categorie: 'missions' },
  'exercice.renommer': { libelle: 'Changement de nom d’un exercice', categorie: 'missions' },
  'credit.refuse': { libelle: 'Opération sur les crédits refusée (mot de passe incorrect)', categorie: 'securite' },
  'exercice.cloturer': { libelle: 'Clôture d’un exercice', categorie: 'missions' },
  'exercice.rouvrir': { libelle: 'Réouverture d’un exercice', categorie: 'missions' },

  // Personnel
  'fonctionnaire.creer': { libelle: 'Ajout d’un fonctionnaire / magistrat', categorie: 'personnel' },
  'fonctionnaire.modifier': { libelle: 'Modification d’un agent', categorie: 'personnel' },
  'fonctionnaire.modifier_grade': { libelle: 'Changement de grade d’un agent', categorie: 'personnel' },
  'fonctionnaire.supprimer': { libelle: 'Suppression d’un agent', categorie: 'personnel' },

  // Sessions
  'connexion.reussie': { libelle: 'Connexion réussie', categorie: 'sessions' },
  deconnexion: { libelle: 'Déconnexion', categorie: 'sessions' },

  // Sécurité
  'connexion.echec': { libelle: 'Échec de connexion', categorie: 'securite' },
  'connexion.bloquee': { libelle: 'Connexion refusée (compte bloqué)', categorie: 'securite' },
  'mot_de_passe.changer': { libelle: 'Changement de mot de passe', categorie: 'securite' },
  'mot_de_passe.echec': { libelle: 'Échec de changement de mot de passe', categorie: 'securite' },
  'compte.creer': { libelle: 'Création d’un compte utilisateur', categorie: 'securite' },
  'compte.modifier': { libelle: 'Modification d’un compte (rôle, droits)', categorie: 'securite' },
  'compte.reinitialiser_mot_de_passe': { libelle: 'Réinitialisation d’un mot de passe', categorie: 'securite' },
  'compte.activer': { libelle: 'Réactivation d’un compte', categorie: 'securite' },
  'compte.debloquer': { libelle: 'Déblocage d’un compte (échecs de connexion)', categorie: 'securite' },
  'compte.desactiver': { libelle: 'Désactivation d’un compte', categorie: 'securite' },
  'journal.exporter': { libelle: 'Export du journal d’audit', categorie: 'securite' },
  'journal.imprimer': { libelle: 'PDF du journal d’audit', categorie: 'securite' },
};

export function decrire(action: string) {
  return EVENEMENTS[action] ?? { libelle: action, categorie: 'securite' as Categorie };
}

export function actionsDe(categorie: Categorie): string[] {
  return Object.entries(EVENEMENTS)
    .filter(([, e]) => e.categorie === categorie)
    .map(([a]) => a);
}
