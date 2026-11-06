import type { RoleCode } from '../generated/prisma/enums.js';

/** Ce que le serveur sait de l'utilisateur connecté (rechargé à chaque requête). */
export interface UtilisateurConnecte {
  id: number;
  identifiant: string;
  nomComplet: string;
  role: RoleCode;
  /** null = accès à toutes les juridictions */
  juridictionId: number | null;
  permissions: string[];
}

declare module 'express-session' {
  interface SessionData {
    utilisateurId?: number;
  }
}

declare module 'express' {
  interface Request {
    utilisateur?: UtilisateurConnecte;
  }
}
