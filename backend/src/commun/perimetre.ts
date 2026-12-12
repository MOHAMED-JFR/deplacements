import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * Périmètre d'un compte, appliqué par le serveur à toutes les lectures et écritures.
 *  - juridictionId null : toutes les juridictions ;
 *  - servicesNoms null : pas de limite par chambre / section ; sinon seulement les chambres / sections
 *    portant ces noms, dans chaque juridiction du périmètre (« Première Chambre » = toutes les Premières Chambres).
 * La comparaison des noms suit la base (majuscules et accents ignorés).
 * Un agent sans chambre / section n'est visible que d'un compte sans limite par chambre.
 */

const filtreServices = (u: UtilisateurConnecte) => (u.servicesNoms ? { service: { nom: { in: u.servicesNoms } } } : {});

/** Agents visibles par le compte */
export function perimetreAgents(u: UtilisateurConnecte): Prisma.FonctionnaireWhereInput {
  return { deletedAt: null, ...(u.juridictionId ? { juridictionId: u.juridictionId } : {}), ...filtreServices(u) };
}

/** Ordres de mission visibles par le compte (d'après la chambre / section de l'agent au moment de la mission) */
export function perimetreOrdres(u: UtilisateurConnecte): Prisma.OrdreMissionWhereInput {
  return { deletedAt: null, ...(u.juridictionId ? { juridictionId: u.juridictionId } : {}), ...filtreServices(u) };
}

/** Deux noms de chambre / section identiques, sans tenir compte des majuscules ni des accents */
export const memeNom = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'base' }) === 0;

/** Vrai si le compte peut gérer un agent de cette juridiction et de cette chambre / section */
export function dansPerimetre(u: UtilisateurConnecte, juridictionId: number, nomService: string | null): boolean {
  if (u.juridictionId && u.juridictionId !== juridictionId) return false;
  if (u.servicesNoms && (!nomService || !u.servicesNoms.some((n) => memeNom(n, nomService)))) return false;
  return true;
}
