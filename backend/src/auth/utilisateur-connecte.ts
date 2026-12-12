import type { RoleCode } from '../generated/prisma/enums.js';

/** Ce que le serveur sait de l'utilisateur connecté (rechargé à chaque requête). */
export interface UtilisateurConnecte {
  id: number;
  identifiant: string;
  nomComplet: string;
  role: RoleCode;
  /** null = accès à toutes les juridictions */
  juridictionId: number | null;
  /** null = pas de limite par chambre / section ; sinon les chambres / sections portant ces noms, dans chaque juridiction du périmètre */
  servicesNoms: string[] | null;
  permissions: string[];
  /** Compte nouveau ou réinitialisé : seul le changement de mot de passe est autorisé */
  doitChangerMotDePasse: boolean;
}

declare module 'express-session' {
  interface SessionData {
    utilisateurId?: number;
    /** Version du compte au moment de la connexion (voir Utilisateur.versionSession) */
    versionSession?: number;
  }
}

declare module 'express' {
  interface Request {
    utilisateur?: UtilisateurConnecte;
  }
}
