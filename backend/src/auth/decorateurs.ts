import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { UtilisateurConnecte } from './utilisateur-connecte.js';

export const CLE_PUBLIC = 'route-publique';
export const CLE_PERMISSIONS = 'permissions-requises';
export const CLE_AVANT_CHANGEMENT = 'autorise-avant-changement-mot-de-passe';

/** Route accessible sans connexion (ex : la page de connexion). Par défaut tout est protégé. */
export const Public = () => SetMetadata(CLE_PUBLIC, true);

/** Exige toutes les permissions indiquées. Ex : @Permission('ordres.viser') */
export const Permission = (...codes: string[]) => SetMetadata(CLE_PERMISSIONS, codes);

/** Route utilisable même si l'utilisateur doit encore changer son mot de passe (moi, changement, déconnexion). */
export const AutoriseAvantChangement = () => SetMetadata(CLE_AVANT_CHANGEMENT, true);

/** Injecte l'utilisateur connecté dans une méthode de contrôleur. */
export const Utilisateur = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UtilisateurConnecte =>
    ctx.switchToHttp().getRequest<Request>().utilisateur!,
);
