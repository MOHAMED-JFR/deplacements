import { ForbiddenException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const METHODES_SURES = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protection CSRF : toute requête qui modifie des données doit porter l'en-tête
 * "X-Requested-With: cdc". Un site tiers ne peut pas l'ajouter (pas de CORS autorisé),
 * en plus du cookie SameSite=Strict.
 */
export function antiCsrf(req: Request, _res: Response, next: NextFunction) {
  if (!METHODES_SURES.has(req.method) && req.get('x-requested-with') !== 'cdc') {
    return next(new ForbiddenException('Requête refusée.'));
  }
  next();
}
