/**
 * Blocage après des échecs de connexion.
 *
 * Les mêmes règles et les mêmes messages valent pour un identifiant qui existe et pour un identifiant inconnu :
 * la réponse ne révèle jamais si un compte existe.
 *  - les 2 derniers essais avant le blocage sont annoncés ;
 *  - au 5e échec, la connexion est bloquée 15 minutes et le message le dit tout de suite ;
 *  - un compte existant garde son compteur en base (visible et débloquable par l'administrateur) ;
 *    un identifiant inconnu a un compteur en mémoire (remis à zéro si le serveur redémarre).
 */

export const MAX_TENTATIVES = 5;
export const DUREE_BLOCAGE_MS = 15 * 60 * 1000;
/** À partir de combien d'essais restants on prévient la personne */
const AVERTIR_SOUS = 2;

export const MESSAGE_ECHEC = 'Identifiant ou mot de passe incorrect.';

/** Message après un échec qui ne bloque pas encore (tentatives = nombre d'échecs consécutifs, celui-ci compris) */
export function messageEchec(tentatives: number): string {
  const restants = MAX_TENTATIVES - tentatives;
  if (restants > AVERTIR_SOUS || restants < 1) return MESSAGE_ECHEC;
  return `${MESSAGE_ECHEC} Attention : encore ${restants} essai${restants > 1 ? 's' : ''} avant le blocage temporaire de la connexion.`;
}

/** Message quand la connexion est bloquée, avec le temps restant arrondi à la minute supérieure */
export function messageBlocage(bloqueJusqua: Date, maintenant = new Date()): string {
  const minutes = Math.max(1, Math.ceil((bloqueJusqua.getTime() - maintenant.getTime()) / 60_000));
  return (
    `Trop de tentatives échouées : connexion bloquée pendant encore ${minutes} minute${minutes > 1 ? 's' : ''}. ` +
    'Pour un déblocage immédiat, contactez l’administrateur.'
  );
}

/** Résultat d'un échec : nouveau compteur et, si le seuil est atteint, la fin du blocage */
export function apresEchec(tentativesAvant: number, maintenant = new Date()): { tentatives: number; bloqueJusqua: Date | null } {
  const tentatives = tentativesAvant + 1;
  return tentatives >= MAX_TENTATIVES
    ? { tentatives, bloqueJusqua: new Date(maintenant.getTime() + DUREE_BLOCAGE_MS) }
    : { tentatives, bloqueJusqua: null };
}

const MAX_SUIVIS = 10_000;

/** Échecs sur des identifiants qui n'existent pas, gardés en mémoire */
export class EchecsInconnus {
  private readonly suivis = new Map<string, { tentatives: number; bloqueJusqua: Date | null }>();

  private cle(identifiant: string) {
    return identifiant.trim().toLowerCase();
  }

  /** Fin du blocage en cours, ou null */
  bloque(identifiant: string, maintenant = new Date()): Date | null {
    const s = this.suivis.get(this.cle(identifiant));
    return s?.bloqueJusqua && s.bloqueJusqua > maintenant ? s.bloqueJusqua : null;
  }

  /** Enregistre un échec et renvoie le résultat (comme pour un compte existant) */
  echec(identifiant: string, maintenant = new Date()) {
    const cle = this.cle(identifiant);
    const s = this.suivis.get(cle);
    // Un blocage terminé repart de zéro
    const avant = s && !(s.bloqueJusqua && s.bloqueJusqua <= maintenant) ? s.tentatives : 0;
    const r = apresEchec(avant, maintenant);
    this.suivis.delete(cle); // réinsertion : la plus récente en dernier
    this.suivis.set(cle, { tentatives: r.bloqueJusqua ? 0 : r.tentatives, bloqueJusqua: r.bloqueJusqua });
    this.nettoyer(maintenant);
    return r;
  }

  /** Mémoire bornée : on retire les blocages terminés, puis les plus anciens suivis */
  private nettoyer(maintenant: Date) {
    if (this.suivis.size <= MAX_SUIVIS) return;
    for (const [cle, s] of this.suivis) {
      if (s.bloqueJusqua && s.bloqueJusqua <= maintenant) this.suivis.delete(cle);
    }
    for (const cle of this.suivis.keys()) {
      if (this.suivis.size <= MAX_SUIVIS) break;
      this.suivis.delete(cle);
    }
  }

  get taille() {
    return this.suivis.size;
  }
}
